import { BadRequestException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MovementsService } from '../academics/movements.service';
import { openClass, OPEN_SEMESTER } from '../academics/class.util';
import { DEFAULT_STUDENT_PASSWORD } from '../common/constants/student-password';
import { createStudentAccount } from './student-accounts';
import { ImportRow, readStudentRows } from './student-import.rows';

const PASSWORD_ROUNDS = 12;

type Upload = { buffer: Buffer } | undefined;

@Injectable()
export class StudentImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly movements: MovementsService,
  ) {}

  /** Batches that accept students, each with its classes of unfinished semesters. */
  async options() {
    const batches = await this.prisma.batch.findMany({
      where: { status: { not: 'CLOSED' } },
      orderBy: { code: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        capacity: true,
        program: { select: { name: true } },
        _count: { select: { students: true } },
        sections: {
          where: { active: true, semester: OPEN_SEMESTER },
          orderBy: [{ semester: { startDate: 'desc' } }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            capacity: true,
            semester: { select: { name: true } },
            _count: { select: { members: true } },
          },
        },
      },
    });
    return batches.map(({ sections, _count, program, ...batch }) => ({
      ...batch,
      program: program.name,
      free: batch.capacity ? Math.max(batch.capacity - _count.students, 0) : null,
      classes: sections.map((s) => ({
        id: s.id,
        name: s.name,
        semester: s.semester!.name,
        free: s.capacity ? Math.max(s.capacity - s._count.members, 0) : null,
      })),
    }));
  }

  /** Checks a file against the batch and class without changing anything. */
  async preview(file: Upload, batchId: string, sectionId?: string) {
    const { rows, blockers } = await this.check(file, batchId, sectionId);
    return { rows, blockers, valid: rows.filter((r) => !r.errors.length).length };
  }

  /** Creates an account for every row without errors and places them in the batch and class. */
  async run(file: Upload, batchId: string, sectionId: string | undefined, actorId: string) {
    const { rows, blockers, batch } = await this.check(file, batchId, sectionId);
    if (blockers.length) throw new BadRequestException(blockers.join('. '));
    const good = rows.filter((r) => !r.errors.length);
    if (!good.length) throw new BadRequestException('No row can be imported. Correct the file and try again');

    // Everyone starts with the same password, so it is hashed once.
    const passwordHash = await bcrypt.hash(DEFAULT_STUDENT_PASSWORD, PASSWORD_ROUNDS);
    const created: { id: string; studentId: string; name: string; email: string }[] = [];
    const skipped = rows.filter((r) => r.errors.length).map(({ row, email, errors }) => ({ row, email, errors }));

    for (const row of good) {
      try {
        const profile = await createStudentAccount(
          this.prisma,
          { email: row.email, passwordHash, firstName: row.firstName, lastName: row.lastName },
          {
            programId: batch.programId,
            program: batch.program.name,
            department: batch.program.department.name,
            intakeYear: batch.admissionYear?.name,
            dateOfBirth: row.dateOfBirth ? new Date(row.dateOfBirth) : undefined,
            gender: row.gender,
            nationalId: row.nationalId || null,
            phone: row.phone || null,
            address: row.address || null,
            status: 'ACTIVE',
            enrollmentDate: new Date(),
          },
        );
        created.push({
          id: profile.id,
          studentId: profile.studentId,
          name: `${row.firstName} ${row.lastName}`,
          email: row.email,
        });
      } catch (e) {
        const reason = e instanceof BadRequestException ? e.message : 'Could not be created';
        skipped.push({ row: row.row, email: row.email, errors: [reason] });
      }
    }

    // The accounts exist now; a placing problem is reported rather than hidden.
    let placementError: string | undefined;
    if (created.length) {
      try {
        await this.movements.assignBatch(
          { studentProfileIds: created.map((s) => s.id), batchId, sectionId, reason: 'Bulk import' },
          actorId,
        );
      } catch (e) {
        placementError = (e as Error).message;
      }
    }

    await this.audit.record({
      userId: actorId,
      action: 'registrar.student.import',
      entityType: 'Batch',
      entityId: batchId,
      meta: { imported: created.length, skipped: skipped.length, sectionId, placementError },
    });

    return {
      students: created,
      skipped: skipped.sort((a, b) => a.row - b.row),
      placementError,
      password: DEFAULT_STUDENT_PASSWORD,
    };
  }

  private async check(file: Upload, batchId: string, sectionId?: string) {
    if (!file) throw new BadRequestException('Choose a file to import');
    const batch = await this.prisma.batch.findUnique({
      where: { id: batchId },
      include: {
        program: { include: { department: true } },
        admissionYear: true,
        _count: { select: { students: true } },
      },
    });
    if (!batch) throw new BadRequestException('Batch not found');
    if (batch.status === 'CLOSED') throw new BadRequestException('This batch is closed');

    let section: Awaited<ReturnType<typeof openClass>> | null = null;
    if (sectionId) {
      section = await openClass(this.prisma, sectionId);
      if (section.batchId !== batch.id) throw new BadRequestException('That class does not belong to the batch');
    }

    const rows = await readStudentRows(file.buffer);
    await this.checkEmails(rows);

    const adding = rows.filter((r) => !r.errors.length).length;
    const blockers: string[] = [];
    const room = (what: string, capacity: number | null, taken: number) => {
      if (capacity && taken + adding > capacity) {
        blockers.push(`${what} has ${Math.max(capacity - taken, 0)} free places but ${adding} students would be added`);
      }
    };
    room(batch.name, batch.capacity, batch._count.students);
    if (section) {
      const taken = await this.prisma.classMembership.count({ where: { sectionId: section.id } });
      room(section.name, section.capacity, taken);
    }
    return { rows, blockers, batch };
  }

  /** Marks rows whose email already has an account or an application waiting for a decision. */
  private async checkEmails(rows: ImportRow[]) {
    const emails = rows.map((r) => r.email).filter(Boolean);
    const [users, applications] = await Promise.all([
      this.prisma.user.findMany({
        where: { email: { in: emails, mode: 'insensitive' } },
        select: { email: true },
      }),
      this.prisma.admissionApplication.findMany({
        where: { email: { in: emails, mode: 'insensitive' }, status: { notIn: ['ENROLLED', 'REJECTED'] } },
        select: { email: true, reference: true },
      }),
    ]);
    const taken = new Set(users.map((u) => u.email.toLowerCase()));
    const waiting = new Map(applications.map((a) => [a.email.toLowerCase(), a.reference]));
    for (const row of rows) {
      if (taken.has(row.email)) row.errors.push('An account with this email already exists');
      else if (waiting.has(row.email)) {
        row.errors.push(`Application ${waiting.get(row.email)} is waiting in Admissions for this email`);
      }
    }
  }
}
