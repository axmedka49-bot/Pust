import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import PDFDocument from 'pdfkit';
import {
  DiscountType,
  ExpenseStatus,
  FeeType,
  InvoiceStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  BulkBillDto,
  CreateAwardDto,
  CreateDiscountDto,
  CreateEmployeeDto,
  CreateExpenseDto,
  CreateFeeStructureDto,
  CreateInvoiceDto,
  CreatePayrollRunDto,
  CreateScholarshipDto,
  CreateTuitionDto,
  PayrollItemDto,
  RecordPaymentDto,
  UpdateDiscountDto,
  UpdateEmployeeDto,
  UpdateExpenseDto,
  UpdateFeeStructureDto,
  UpdateInvoiceDto,
  UpdatePayrollRunDto,
  UpdateScholarshipDto,
} from './dto/finance.dto';

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------- Invoices

  async listInvoices(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    studentProfileId?: string;
    feeType?: string;
  }) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 500);
    const where: Prisma.InvoiceWhereInput = {};

    if (params.status) where.status = params.status as never;
    if (params.studentProfileId) where.studentProfileId = params.studentProfileId;
    if (params.feeType) where.feeType = params.feeType as never;
    if (params.search) {
      where.OR = [
        { item: { contains: params.search, mode: 'insensitive' } },
        { studentProfile: { studentId: { contains: params.search, mode: 'insensitive' } } },
        { studentProfile: { user: { firstName: { contains: params.search, mode: 'insensitive' } } } },
        { studentProfile: { user: { lastName: { contains: params.search, mode: 'insensitive' } } } },
      ];
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.invoice.count({ where }),
      this.prisma.invoice.findMany({
        where,
        include: {
          studentProfile: { include: { user: true } },
          payments: { orderBy: { paidAt: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getInvoice(id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        studentProfile: { include: { user: true, campus: true } },
        payments: { orderBy: { paidAt: 'desc' } },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  async createInvoice(dto: CreateInvoiceDto, actorId?: string) {
    const student = await this.prisma.studentProfile.findUnique({
      where: { id: dto.studentProfileId },
      include: { user: true },
    });
    if (!student) throw new BadRequestException('Student not found');

    const dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    const invoice = await this.prisma.invoice.create({
      data: {
        studentProfileId: dto.studentProfileId,
        item: dto.item,
        description: dto.description,
        feeType: dto.feeType,
        amount: dto.amount,
        dueDate,
        status: this.computeStatus(dto.amount, 0, dueDate),
      },
      include: { studentProfile: { include: { user: true } } },
    });

    await this.notifyStudent(dto.studentProfileId, 'FEES', `New invoice: ${dto.item}`, `An invoice of ${dto.amount.toFixed(2)} has been issued to your account.`, '/student/fees');
    await this.audit.record({
      userId: actorId,
      action: 'finance.invoice.create',
      entityType: 'Invoice',
      entityId: invoice.id,
      meta: { studentId: student.studentId, amount: dto.amount },
    });

    return invoice;
  }

  async updateInvoice(id: string, dto: UpdateInvoiceDto, actorId?: string) {
    const invoice = await this.getInvoice(id);
    if (invoice.status === 'PAID' || invoice.status === 'CANCELLED') {
      throw new BadRequestException(`Cannot edit a ${invoice.status.toLowerCase()} invoice`);
    }

    const amount = dto.amount ?? invoice.amount;
    const dueDate = dto.dueDate ? new Date(dto.dueDate) : invoice.dueDate;

    const updated = await this.prisma.invoice.update({
      where: { id },
      data: {
        item: dto.item,
        description: dto.description,
        amount: dto.amount,
        feeType: dto.feeType,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
        status: dto.status ?? this.computeStatus(amount, invoice.paidAmount, dueDate),
      },
      include: { studentProfile: { include: { user: true } }, payments: true },
    });

    await this.syncTuitionForInvoice(id);
    await this.audit.record({
      userId: actorId,
      action: 'finance.invoice.update',
      entityType: 'Invoice',
      entityId: id,
    });
    return updated;
  }

  async cancelInvoice(id: string, actorId?: string) {
    const invoice = await this.getInvoice(id);
    if (invoice.status === 'PAID') throw new BadRequestException('Cannot cancel a paid invoice');

    const updated = await this.prisma.invoice.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });
    await this.syncTuitionForInvoice(id);
    await this.audit.record({
      userId: actorId,
      action: 'finance.invoice.cancel',
      entityType: 'Invoice',
      entityId: id,
    });
    return updated;
  }

  // -------------------------------------------------------------- Payments

  async listPayments(params: {
    page?: number;
    limit?: number;
    method?: string;
    search?: string;
  } = {}) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 500);
    const where: Prisma.PaymentWhereInput = {};
    if (params.method) where.method = params.method as never;
    if (params.search) {
      where.OR = [
        { ref: { contains: params.search, mode: 'insensitive' } },
        { invoice: { item: { contains: params.search, mode: 'insensitive' } } },
        { invoice: { studentProfile: { studentId: { contains: params.search, mode: 'insensitive' } } } },
        { invoice: { studentProfile: { user: { firstName: { contains: params.search, mode: 'insensitive' } } } } },
        { invoice: { studentProfile: { user: { lastName: { contains: params.search, mode: 'insensitive' } } } } },
      ];
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        include: { invoice: { include: { studentProfile: { include: { user: true } } } } },
        orderBy: { paidAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async recordPayment(id: string, dto: RecordPaymentDto, actorId?: string) {
    const invoice = await this.getInvoice(id);
    if (invoice.status === 'CANCELLED') throw new BadRequestException('Cannot pay a cancelled invoice');
    if (invoice.status === 'PAID') throw new BadRequestException('Invoice is already fully paid');

    const outstanding = invoice.amount - invoice.paidAmount;
    if (dto.amount > outstanding + 0.001) {
      throw new BadRequestException(`Payment exceeds outstanding balance of ${outstanding.toFixed(2)}`);
    }

    const paidAmount = invoice.paidAmount + dto.amount;
    await this.prisma.$transaction([
      this.prisma.payment.create({
        data: {
          invoiceId: id,
          amount: dto.amount,
          method: dto.method ?? 'CARD',
          ref: dto.ref,
        },
      }),
      this.prisma.invoice.update({
        where: { id },
        data: {
          paidAmount,
          status: this.computeStatus(invoice.amount, paidAmount, invoice.dueDate),
        },
      }),
    ]);

    await this.syncTuitionForInvoice(id);
    await this.notifyStudent(invoice.studentProfileId, 'FEES', `Payment received: ${invoice.item}`, `A payment of ${dto.amount.toFixed(2)} was recorded against your invoice.`, '/student/fees');
    await this.audit.record({
      userId: actorId,
      action: 'finance.payment.record',
      entityType: 'Invoice',
      entityId: id,
      meta: { amount: dto.amount, method: dto.method ?? 'CARD' },
    });

    return this.getInvoice(id);
  }

  async getPaymentWithInvoice(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        invoice: {
          include: {
            studentProfile: { include: { user: true, campus: true } },
            semester: true,
          },
        },
      },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    return payment;
  }

  async generateReceiptBuffer(paymentId: string): Promise<Buffer> {
    const payment = await this.getPaymentWithInvoice(paymentId);
    const inv = payment.invoice;
    const student = inv.studentProfile;
    const receiptNo = `RCP-${payment.paidAt.toISOString().slice(0, 10).replace(/-/g, '')}-${payment.id.slice(-6).toUpperCase()}`;

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header
      doc.fontSize(18).fillColor('#111827').text('PUST University ERP', { align: 'center' });
      doc.moveDown(0.2);
      doc.fontSize(14).fillColor('#4f46e5').text('PAYMENT RECEIPT', { align: 'center' });
      doc.moveDown(0.4);

      // Receipt number and date
      doc.fontSize(10).fillColor('#374151').font('Helvetica-Bold');
      doc.text(`Receipt No: ${receiptNo}`);
      doc.text(`Date: ${payment.paidAt.toLocaleString()}`);
      doc.moveDown(0.8);

      // Student info
      doc.fontSize(11).fillColor('#1f2937').font('Helvetica-Bold').text('Student Information');
      doc.moveDown(0.2);
      doc.font('Helvetica').fontSize(10).fillColor('#4b5563');
      doc.text(`Name: ${student.user.firstName} ${student.user.lastName}`);
      doc.text(`Student ID: ${student.studentId}`);
      doc.text(`Email: ${student.user.email}`);
      if (student.campus?.name) doc.text(`Campus: ${student.campus.name}`);
      doc.moveDown(0.8);

      // Invoice info
      doc.fontSize(11).fillColor('#1f2937').font('Helvetica-Bold').text('Invoice Details');
      doc.moveDown(0.2);
      doc.font('Helvetica').fontSize(10).fillColor('#4b5563');
      doc.text(`Item: ${inv.item}`);
      if (inv.description) doc.text(`Description: ${inv.description}`);
      doc.text(`Fee type: ${inv.feeType ?? 'N/A'}`);
      if (inv.semester?.name) doc.text(`Semester: ${inv.semester.name}`);
      doc.moveDown(0.8);

      // Payment table
      doc.fontSize(11).fillColor('#1f2937').font('Helvetica-Bold').text('Payment Breakdown');
      doc.moveDown(0.2);

      const left = 40;
      const right = 520;
      const rowY = doc.y;
      const line = (label: string, value: string) => {
        doc.font('Helvetica').fontSize(10).fillColor('#4b5563').text(label, left, doc.y, { width: 200 });
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text(value, right - 120, doc.y - 14, { width: 120, align: 'right' });
        doc.moveDown(0.4);
      };

      line('Total invoice amount', `${inv.amount.toFixed(2)}`);
      line('Amount paid (this payment)', `${payment.amount.toFixed(2)}`);
      line('Payment method', `${payment.method}`);
      if (payment.ref) line('Reference', `${payment.ref}`);
      line('Invoice paid so far', `${inv.paidAmount.toFixed(2)}`);
      line('Outstanding balance', `${(inv.amount - inv.paidAmount).toFixed(2)}`);
      doc.moveDown(0.4);
      doc.moveTo(left, doc.y).lineTo(right, doc.y).stroke('#e5e7eb');
      doc.moveDown(0.4);
      doc.font('Helvetica-Bold').fontSize(12).fillColor('#111827')
        .text('This payment:', left, doc.y);
      doc.text(`${payment.amount.toFixed(2)}`, right - 120, doc.y - 14, { width: 120, align: 'right' });
      doc.moveDown(1.5);

      // Footer
      doc.font('Helvetica').fontSize(9).fillColor('#9ca3af').text('This receipt was generated by the PUST University ERP system.', { align: 'center' });
      doc.text('For queries, contact the finance office.', { align: 'center' });

      doc.end();
    });
  }

  // ----------------------------------------------------------- Fee structure

  async listFeeStructures(params: { type?: string; active?: string; search?: string } = {}) {
    const where: Prisma.FeeStructureWhereInput = {};
    if (params.type) where.type = params.type as never;
    if (params.active !== undefined) where.active = params.active === 'true';
    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { code: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.feeStructure.findMany({
      where,
      include: {
        program: true,
        faculty: true,
        department: true,
        campus: true,
        _count: { select: { tuitions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createFeeStructure(dto: CreateFeeStructureDto, actorId?: string) {
    const fee = await this.prisma.feeStructure.create({ data: dto as Prisma.FeeStructureCreateInput });
    await this.audit.record({
      userId: actorId,
      action: 'finance.fee-structure.create',
      entityType: 'FeeStructure',
      entityId: fee.id,
      meta: { code: dto.code, amount: dto.amount },
    });
    return fee;
  }

  async updateFeeStructure(id: string, dto: UpdateFeeStructureDto, actorId?: string) {
    const fee = await this.prisma.feeStructure.update({ where: { id }, data: dto });
    await this.audit.record({
      userId: actorId,
      action: 'finance.fee-structure.update',
      entityType: 'FeeStructure',
      entityId: id,
    });
    return fee;
  }

  // ----------------------------------------------------------------- Tuition

  async listTuitions(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    semesterId?: string;
  } = {}) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 20, 1), 500);
    const where: Prisma.TuitionWhereInput = {};
    if (params.status) where.status = params.status as never;
    if (params.semesterId) where.semesterId = params.semesterId;
    if (params.search) {
      where.OR = [
        { item: { contains: params.search, mode: 'insensitive' } },
        { studentProfile: { studentId: { contains: params.search, mode: 'insensitive' } } },
        { studentProfile: { user: { firstName: { contains: params.search, mode: 'insensitive' } } } },
        { studentProfile: { user: { lastName: { contains: params.search, mode: 'insensitive' } } } },
      ];
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.tuition.count({ where }),
      this.prisma.tuition.findMany({
        where,
        include: {
          studentProfile: { include: { user: true } },
          semester: true,
          feeStructure: true,
          invoice: { include: { payments: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async createTuition(dto: CreateTuitionDto, actorId?: string) {
    const student = await this.prisma.studentProfile.findUnique({
      where: { id: dto.studentProfileId },
      include: { user: true },
    });
    if (!student) throw new BadRequestException('Student not found');

    let discountAmount = 0;
    if (dto.discountId) {
      const discount = await this.prisma.discount.findUnique({ where: { id: dto.discountId } });
      if (!discount || !discount.active) throw new BadRequestException('Discount is not active');
      discountAmount =
        discount.type === DiscountType.PERCENTAGE
          ? Math.min(dto.amount, (dto.amount * discount.value) / 100)
          : Math.min(dto.amount, discount.value);
    }

    let scholarshipAmount = 0;
    if (dto.scholarshipId) {
      const award = await this.prisma.studentAward.findUnique({
        where: { id: dto.scholarshipId },
        include: { scholarship: true },
      });
      if (!award || award.scholarship.status !== 'ACTIVE' || award.status !== 'ACTIVE') {
        throw new BadRequestException('Scholarship award is not active');
      }
      scholarshipAmount = Math.min(dto.amount - discountAmount, award.amount);
    }

    const netAmount = Math.max(0, dto.amount - discountAmount - scholarshipAmount);
    const dueDate = dto.dueDate ? new Date(dto.dueDate) : null;

    const tuition = await this.prisma.tuition.create({
      data: {
        studentProfileId: dto.studentProfileId,
        semesterId: dto.semesterId,
        feeStructureId: dto.feeStructureId,
        item: dto.item,
        description: dto.description,
        amount: dto.amount,
        discountAmount,
        scholarshipAmount,
        netAmount,
        dueDate,
        status: this.computeStatus(netAmount, 0, dueDate),
      },
    });

    let invoice: { id: string } | null = null;
    if (dto.generateInvoice !== false) {
      invoice = await this.prisma.invoice.create({
        data: {
          studentProfileId: dto.studentProfileId,
          semesterId: dto.semesterId,
          feeType: dto.feeStructureId ? undefined : FeeType.TUITION,
          item: dto.item,
          description: dto.description,
          amount: netAmount,
          dueDate,
          status: this.computeStatus(netAmount, 0, dueDate),
        },
      });
      await this.prisma.tuition.update({
        where: { id: tuition.id },
        data: { invoiceId: invoice.id },
      });
    }

    await this.notifyStudent(dto.studentProfileId, 'FEES', `Tuition billed: ${dto.item}`, `A tuition charge of ${netAmount.toFixed(2)} has been applied to your account.`, '/student/fees');
    await this.audit.record({
      userId: actorId,
      action: 'finance.tuition.create',
      entityType: 'Tuition',
      entityId: tuition.id,
      meta: { studentId: student.studentId, amount: dto.amount, net: netAmount },
    });

    return this.prisma.tuition.findUniqueOrThrow({
      where: { id: tuition.id },
      include: { studentProfile: { include: { user: true } }, invoice: true, semester: true },
    });
  }

  async bulkBillSemester(dto: BulkBillDto, actorId?: string) {
    const feeStructures = await this.prisma.feeStructure.findMany({ where: { active: true } });
    if (feeStructures.length === 0) throw new BadRequestException('No active fee structures configured');

    const where: Prisma.StudentEnrollmentWhereInput = {
      status: 'REGISTERED',
      semesterId: dto.semesterId,
    };
    if (dto.programId) {
      where.studentProfile = { programId: dto.programId };
    }

    const enrollments = await this.prisma.studentEnrollment.findMany({
      where,
      include: {
        studentProfile: {
          include: {
            user: true,
            academicProgram: { include: { department: true } },
            campus: true,
            awards: { where: { status: 'ACTIVE' }, include: { scholarship: true } },
          },
        },
      },
    });

    // Group by student to avoid duplicate billing
    const studentMap = new Map<string, typeof enrollments[0]['studentProfile']>();
    for (const e of enrollments) {
      if (!studentMap.has(e.studentProfileId)) {
        studentMap.set(e.studentProfileId, e.studentProfile);
      }
    }

    // Check which students already have tuition for this semester
    const existingTuitions = await this.prisma.tuition.findMany({
      where: { semesterId: dto.semesterId },
      select: { studentProfileId: true },
    });
    const alreadyBilled = new Set(existingTuitions.map((t) => t.studentProfileId));

    let billed = 0;
    let skipped = 0;
    const dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
    const discounts = await this.prisma.discount.findMany({ where: { active: true } });

    for (const [studentProfileId, student] of studentMap) {
      if (alreadyBilled.has(studentProfileId)) { skipped++; continue; }

      const studentFacultyId = student.academicProgram?.department?.facultyId;

      // Find applicable fee structures for this student
      const applicable = feeStructures.filter((fs) => {
        if (fs.applyTo === 'ALL') return true;
        if (fs.applyTo === 'PROGRAM' && fs.programId === student.programId) return true;
        if (fs.applyTo === 'FACULTY' && studentFacultyId && fs.facultyId === studentFacultyId) return true;
        if (fs.applyTo === 'DEPARTMENT' && student.academicProgram?.departmentId && fs.departmentId === student.academicProgram.departmentId) return true;
        if (fs.applyTo === 'CAMPUS' && fs.campusId === student.campusId) return true;
        if (fs.applyTo === 'YEAR_OF_STUDY' && fs.yearOfStudy === student.yearOfStudy) return true;
        return false;
      });

      if (applicable.length === 0) { skipped++; continue; }

      // FIXED-value discounts (e.g. a flat $200 off) and scholarship awards must only
      // be redeemed once per student per billing run, not re-applied in full against
      // every single fee line (that previously let a couple of flat discounts/awards
      // wipe out small fees entirely).
      const fixedDiscountRemaining = new Map<string, number>();
      for (const d of discounts) {
        if (d.type === 'FIXED') fixedDiscountRemaining.set(d.id, d.value);
      }
      const scholarshipRemaining = new Map<string, number>();
      for (const award of student.awards ?? []) {
        if (award.scholarship.status === 'ACTIVE') {
          scholarshipRemaining.set(award.id, award.amount);
        }
      }

      for (const fs of applicable) {
        const amount = fs.amount;

        // Apply applicable discounts
        let discountAmount = 0;
        for (const d of discounts) {
          let applies = d.applyTo === 'ALL';
          if (d.applyTo === 'PROGRAM' && d.programId === student.programId) applies = true;
          if (d.applyTo === 'FACULTY' && studentFacultyId && d.facultyId === studentFacultyId) applies = true;
          if (d.applyTo === 'DEPARTMENT' && student.academicProgram?.departmentId && d.departmentId === student.academicProgram.departmentId) applies = true;
          if (d.applyTo === 'CAMPUS' && d.campusId === student.campusId) applies = true;
          if (!applies) continue;
          if (d.type === 'PERCENTAGE') {
            discountAmount += (amount * d.value) / 100;
          } else {
            const remaining = fixedDiscountRemaining.get(d.id) ?? 0;
            const usable = Math.max(0, Math.min(remaining, amount - discountAmount));
            discountAmount += usable;
            fixedDiscountRemaining.set(d.id, remaining - usable);
          }
        }
        discountAmount = Math.min(discountAmount, amount);

        // Apply scholarships
        let scholarshipAmount = 0;
        for (const award of student.awards ?? []) {
          if (award.scholarship.status !== 'ACTIVE') continue;
          const remaining = scholarshipRemaining.get(award.id) ?? 0;
          const usable = Math.max(0, Math.min(remaining, amount - discountAmount - scholarshipAmount));
          scholarshipAmount += usable;
          scholarshipRemaining.set(award.id, remaining - usable);
        }
        scholarshipAmount = Math.min(scholarshipAmount, amount - discountAmount);

        const netAmount = Math.max(0, amount - discountAmount - scholarshipAmount);

        const tuition = await this.prisma.tuition.create({
          data: {
            studentProfileId,
            semesterId: dto.semesterId,
            feeStructureId: fs.id,
            item: fs.name,
            description: fs.description,
            amount,
            discountAmount,
            scholarshipAmount,
            netAmount,
            dueDate,
            status: this.computeStatus(netAmount, 0, dueDate),
          },
        });

        // Auto-create invoice
        const invoice = await this.prisma.invoice.create({
          data: {
            studentProfileId,
            semesterId: dto.semesterId,
            feeType: fs.type as FeeType,
            item: fs.name,
            description: fs.description,
            amount: netAmount,
            dueDate,
            status: this.computeStatus(netAmount, 0, dueDate),
          },
        });
        await this.prisma.tuition.update({ where: { id: tuition.id }, data: { invoiceId: invoice.id } });

        billed++;
      }

      await this.notifyStudent(studentProfileId, 'FEES', 'Semester fees billed', 'Your tuition fees for this semester have been generated.', '/student/fees');
    }

    await this.audit.record({
      userId: actorId,
      action: 'finance.tuition.bulk-bill',
      entityType: 'Tuition',
      entityId: dto.semesterId,
      meta: { billed, skipped },
    });

    return { ok: true, billed, skipped, total: studentMap.size };
  }

  private async syncTuitionForInvoice(invoiceId: string) {
    const tuition = await this.prisma.tuition.findUnique({ where: { invoiceId } });
    if (!tuition) return;
    const invoice = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) return;
    await this.prisma.tuition.update({
      where: { id: tuition.id },
      data: { paidAmount: invoice.paidAmount, status: this.computeStatus(tuition.netAmount, invoice.paidAmount, tuition.dueDate) },
    });
  }

  // ------------------------------------------------------------- Scholarships

  async listScholarships(params: { type?: string; status?: string; search?: string } = {}) {
    const where: Prisma.ScholarshipWhereInput = {};
    if (params.type) where.type = params.type as never;
    if (params.status) where.status = params.status as never;
    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { code: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.scholarship.findMany({
      where,
      include: { _count: { select: { awards: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createScholarship(dto: CreateScholarshipDto, actorId?: string) {
    const s = await this.prisma.scholarship.create({
      data: {
        code: dto.code,
        name: dto.name,
        type: dto.type,
        description: dto.description,
        amount: dto.amount,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.scholarship.create',
      entityType: 'Scholarship',
      entityId: s.id,
      meta: { code: dto.code },
    });
    return s;
  }

  async updateScholarship(id: string, dto: UpdateScholarshipDto, actorId?: string) {
    const s = await this.prisma.scholarship.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        amount: dto.amount,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
        status: dto.status ? (dto.status as never) : undefined,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.scholarship.update',
      entityType: 'Scholarship',
      entityId: id,
    });
    return s;
  }

  async listAwards(params: { scholarshipId?: string; studentProfileId?: string } = {}) {
    return this.prisma.studentAward.findMany({
      where: {
        scholarshipId: params.scholarshipId,
        studentProfileId: params.studentProfileId,
      },
      include: {
        studentProfile: { include: { user: true } },
        scholarship: true,
      },
      orderBy: { awardedAt: 'desc' },
    });
  }

  async createAward(scholarshipId: string, dto: CreateAwardDto, actorId?: string) {
    const scholarship = await this.prisma.scholarship.findUnique({ where: { id: scholarshipId } });
    if (!scholarship) throw new NotFoundException('Scholarship not found');
    if (scholarship.status !== 'ACTIVE') throw new BadRequestException('Scholarship is not active');

    const student = await this.prisma.studentProfile.findUnique({ where: { id: dto.studentProfileId } });
    if (!student) throw new BadRequestException('Student not found');

    const amount = dto.amount ?? scholarship.amount;
    const award = await this.prisma.studentAward.upsert({
      where: {
        studentProfileId_scholarshipId: { studentProfileId: dto.studentProfileId, scholarshipId },
      },
      update: { amount, status: 'ACTIVE', expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined },
      create: {
        studentProfileId: dto.studentProfileId,
        scholarshipId,
        amount,
        status: 'ACTIVE',
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.award.create',
      entityType: 'StudentAward',
      entityId: award.id,
      meta: { studentId: student.studentId, scholarshipId, amount },
    });
    return award;
  }

  // --------------------------------------------------------------- Discounts

  async listDiscounts(params: { type?: string; active?: string; search?: string } = {}) {
    const where: Prisma.DiscountWhereInput = {};
    if (params.type) where.type = params.type as never;
    if (params.active !== undefined) where.active = params.active === 'true';
    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { code: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.discount.findMany({
      where,
      include: { program: true, faculty: true, department: true, campus: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createDiscount(dto: CreateDiscountDto, actorId?: string) {
    const d = await this.prisma.discount.create({ data: dto as Prisma.DiscountCreateInput });
    await this.audit.record({
      userId: actorId,
      action: 'finance.discount.create',
      entityType: 'Discount',
      entityId: d.id,
      meta: { code: dto.code, type: dto.type, value: dto.value },
    });
    return d;
  }

  async updateDiscount(id: string, dto: UpdateDiscountDto, actorId?: string) {
    const d = await this.prisma.discount.update({ where: { id }, data: dto });
    await this.audit.record({
      userId: actorId,
      action: 'finance.discount.update',
      entityType: 'Discount',
      entityId: id,
    });
    return d;
  }

  // ---------------------------------------------------------------- Expenses

  async listExpenses(params: { category?: string; status?: string; page?: number; limit?: number } = {}) {
    const page = Math.max(params.page ?? 1, 1);
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 500);
    const where: Prisma.ExpenseWhereInput = {};
    if (params.category) where.category = params.category as never;
    if (params.status) where.status = params.status as never;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.expense.count({ where }),
      this.prisma.expense.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async createExpense(dto: CreateExpenseDto, actorId?: string) {
    const e = await this.prisma.expense.create({
      data: {
        category: dto.category,
        description: dto.description,
        amount: dto.amount,
        vendor: dto.vendor,
        reference: dto.reference,
        paidAt: dto.paidAt ? new Date(dto.paidAt) : undefined,
        recordedBy: actorId,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.expense.create',
      entityType: 'Expense',
      entityId: e.id,
      meta: { category: dto.category, amount: dto.amount },
    });
    return e;
  }

  async updateExpense(id: string, dto: UpdateExpenseDto, actorId?: string) {
    const existing = await this.prisma.expense.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Expense not found');

    const status = dto.status ?? existing.status;
    const data: Prisma.ExpenseUpdateInput = {
      category: dto.category,
      description: dto.description,
      amount: dto.amount,
      vendor: dto.vendor,
      reference: dto.reference,
      paidAt: dto.paidAt ? new Date(dto.paidAt) : undefined,
      status,
      approvedBy: status === ExpenseStatus.APPROVED || status === ExpenseStatus.PAID ? actorId : existing.approvedBy,
      approvedAt: status === ExpenseStatus.APPROVED || status === ExpenseStatus.PAID ? new Date() : existing.approvedAt,
    };

    const e = await this.prisma.expense.update({ where: { id }, data });
    await this.audit.record({
      userId: actorId,
      action: 'finance.expense.update',
      entityType: 'Expense',
      entityId: id,
      meta: { status },
    });
    return e;
  }

  // ----------------------------------------------------------------- Payroll

  async listEmployees(params: { search?: string; active?: string } = {}) {
    const where: Prisma.EmployeeWhereInput = {};
    if (params.active !== undefined) where.active = params.active === 'true';
    if (params.search) {
      where.OR = [
        { firstName: { contains: params.search, mode: 'insensitive' } },
        { lastName: { contains: params.search, mode: 'insensitive' } },
        { employeeId: { contains: params.search, mode: 'insensitive' } },
        { designation: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    return this.prisma.employee.findMany({ where, include: { campus: true }, orderBy: { createdAt: 'desc' } });
  }

  async createEmployee(dto: CreateEmployeeDto, actorId?: string) {
    const e = await this.prisma.employee.create({ data: dto as Prisma.EmployeeCreateInput });
    await this.audit.record({
      userId: actorId,
      action: 'finance.employee.create',
      entityType: 'Employee',
      entityId: e.id,
      meta: { employeeId: dto.employeeId },
    });
    return e;
  }

  async updateEmployee(id: string, dto: UpdateEmployeeDto, actorId?: string) {
    const e = await this.prisma.employee.update({ where: { id }, data: dto });
    await this.audit.record({
      userId: actorId,
      action: 'finance.employee.update',
      entityType: 'Employee',
      entityId: id,
    });
    return e;
  }

  async listPayrollRuns() {
    return this.prisma.payrollRun.findMany({
      include: { _count: { select: { items: true } } },
      orderBy: { period: 'desc' },
    });
  }

  async getPayrollRun(id: string) {
    const run = await this.prisma.payrollRun.findUnique({
      where: { id },
      include: { items: { include: { employee: { include: { campus: true } } }, orderBy: { employee: { lastName: 'asc' } } } },
    });
    if (!run) throw new NotFoundException('Payroll run not found');
    return run;
  }

  async createPayrollRun(dto: CreatePayrollRunDto, actorId?: string) {
    const employees = await this.prisma.employee.findMany({ where: { active: true } });
    if (employees.length === 0) throw new BadRequestException('No active employees configured');

    const run = await this.prisma.payrollRun.create({
      data: {
        title: dto.title,
        period: dto.period,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        status: 'DRAFT',
        processedBy: actorId,
        items: {
          create: employees.map((emp) => ({
            employeeId: emp.id,
            basicPay: emp.baseSalary,
            allowances: 0,
            deductions: 0,
            netPay: emp.baseSalary,
          })),
        },
      },
      include: { _count: { select: { items: true } } },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.payroll.create',
      entityType: 'PayrollRun',
      entityId: run.id,
      meta: { period: dto.period },
    });
    return run;
  }

  async updatePayrollRun(id: string, dto: UpdatePayrollRunDto, actorId?: string) {
    const run = await this.prisma.payrollRun.update({
      where: { id },
      data: {
        title: dto.title,
        period: dto.period,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
        status: dto.status,
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.payroll.update',
      entityType: 'PayrollRun',
      entityId: id,
      meta: dto.status ? { status: dto.status } : undefined,
    });
    return run;
  }

  async processPayrollRun(id: string, actorId?: string) {
    const run = await this.getPayrollRun(id);
    if (run.status !== 'DRAFT') throw new BadRequestException('Only draft runs can be processed');

    const totals = run.items.reduce(
      (acc, it) => ({
        gross: acc.gross + it.basicPay + it.allowances,
        deductions: acc.deductions + it.deductions,
        net: acc.net + it.netPay,
      }),
      { gross: 0, deductions: 0, net: 0 },
    );

    const processed = await this.prisma.payrollRun.update({
      where: { id },
      data: {
        status: 'PROCESSED',
        totalGross: totals.gross,
        totalDeductions: totals.deductions,
        totalNet: totals.net,
        processedBy: actorId,
        processedAt: new Date(),
      },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.payroll.process',
      entityType: 'PayrollRun',
      entityId: id,
      meta: totals,
    });
    return processed;
  }

  async payPayrollRun(id: string, actorId?: string) {
    const run = await this.getPayrollRun(id);
    if (run.status !== 'PROCESSED') throw new BadRequestException('Run must be processed before payment');

    await this.prisma.$transaction([
      this.prisma.payrollItem.updateMany({
        where: { payrollRunId: id },
        data: { status: 'PAID', paidAt: new Date() },
      }),
      this.prisma.payrollRun.update({
        where: { id },
        data: { status: 'PAID', paidAt: new Date() },
      }),
    ]);
    await this.audit.record({
      userId: actorId,
      action: 'finance.payroll.pay',
      entityType: 'PayrollRun',
      entityId: id,
      meta: { totalNet: run.totalNet },
    });
    return this.getPayrollRun(id);
  }

  async cancelPayrollRun(id: string, actorId?: string) {
    const run = await this.getPayrollRun(id);
    if (run.status === 'PAID') throw new BadRequestException('Cannot cancel a paid run');
    const cancelled = await this.prisma.payrollRun.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });
    await this.audit.record({
      userId: actorId,
      action: 'finance.payroll.cancel',
      entityType: 'PayrollRun',
      entityId: id,
    });
    return cancelled;
  }

  async updatePayrollItem(runId: string, itemId: string, dto: PayrollItemDto) {
    const run = await this.getPayrollRun(runId);
    if (run.status !== 'DRAFT' && run.status !== 'PROCESSED') {
      throw new BadRequestException('Item editing is only allowed for draft or processed runs');
    }
    const item = run.items.find((i) => i.id === itemId);
    if (!item) throw new NotFoundException('Payroll item not found');

    const basicPay = dto.basicPay ?? item.basicPay;
    const allowances = dto.allowances ?? item.allowances;
    const deductions = dto.deductions ?? item.deductions;

    const updatedItem = await this.prisma.payrollItem.update({
      where: { id: itemId },
      data: { basicPay, allowances, deductions, netPay: basicPay + allowances - deductions },
    });

    const totals = await this.recomputeRunTotals(runId);
    if (run.status === 'PROCESSED') {
      await this.prisma.payrollRun.update({
        where: { id: runId },
        data: { totalGross: totals.gross, totalDeductions: totals.deductions, totalNet: totals.net },
      });
    }
    return updatedItem;
  }

  private async recomputeRunTotals(runId: string) {
    const items = await this.prisma.payrollItem.findMany({ where: { payrollRunId: runId } });
    return items.reduce(
      (acc, it) => ({
        gross: acc.gross + it.basicPay + it.allowances,
        deductions: acc.deductions + it.deductions,
        net: acc.net + it.netPay,
      }),
      { gross: 0, deductions: 0, net: 0 },
    );
  }

  // ----------------------------------------------------------------- Summary

  async summary() {
    const active: Prisma.InvoiceWhereInput = { status: { not: 'CANCELLED' } };
    const [billedAgg, collectedAgg, totalInvoices, overdueCount, paidCount, pendingCount, partialCount, recentPayments] =
      await this.prisma.$transaction([
        this.prisma.invoice.aggregate({ where: active, _sum: { amount: true } }),
        this.prisma.invoice.aggregate({ where: active, _sum: { paidAmount: true } }),
        this.prisma.invoice.count({ where: active }),
        this.prisma.invoice.count({ where: { status: 'OVERDUE' } }),
        this.prisma.invoice.count({ where: { status: 'PAID' } }),
        this.prisma.invoice.count({ where: { status: 'PENDING' } }),
        this.prisma.invoice.count({ where: { status: 'PARTIALLY_PAID' } }),
        this.prisma.payment.findMany({
          take: 10,
          orderBy: { paidAt: 'desc' },
          include: { invoice: { include: { studentProfile: { include: { user: true } } } } },
        }),
      ]);

    const totalBilled = billedAgg._sum.amount ?? 0;
    const totalCollected = collectedAgg._sum.paidAmount ?? 0;

    return {
      totalBilled,
      totalCollected,
      totalOutstanding: totalBilled - totalCollected,
      totalInvoices,
      overdueCount,
      paidCount,
      pendingCount,
      partialCount,
      recentPayments,
    };
  }

  // ------------------------------------------------------------------ Reports

  async revenueByFeeType() {
    const invoices = await this.prisma.invoice.findMany({
      where: { status: { not: 'CANCELLED' } },
      select: { feeType: true, amount: true, paidAmount: true },
    });
    const byType = new Map<FeeType, { billed: number; collected: number }>();
    for (const inv of invoices) {
      const key = inv.feeType ?? FeeType.TUITION;
      const row = byType.get(key) ?? { billed: 0, collected: 0 };
      row.billed += inv.amount;
      row.collected += inv.paidAmount;
      byType.set(key, row);
    }
    const rows = [...byType.entries()].map(([type, v]) => ({
      feeType: type,
      billed: Number(v.billed.toFixed(2)),
      collected: Number(v.collected.toFixed(2)),
      outstanding: Number((v.billed - v.collected).toFixed(2)),
    }));
    return { totalBilled: rows.reduce((a, r) => a + r.billed, 0), rows };
  }

  async expenseByCategory() {
    const expenses = await this.prisma.expense.findMany({ select: { category: true, amount: true, status: true } });
    const byCat = new Map<string, { budgeted: number; paid: number }>();
    for (const e of expenses) {
      const row = byCat.get(e.category) ?? { budgeted: 0, paid: 0 };
      row.budgeted += e.amount;
      if (e.status === ExpenseStatus.PAID) row.paid += e.amount;
      byCat.set(e.category, row);
    }
    const rows = [...byCat.entries()].map(([category, v]) => ({
      category,
      budgeted: Number(v.budgeted.toFixed(2)),
      paid: Number(v.paid.toFixed(2)),
      pending: Number((v.budgeted - v.paid).toFixed(2)),
    }));
    const totals = rows.reduce(
      (acc, r) => ({ budgeted: acc.budgeted + r.budgeted, paid: acc.paid + r.paid }),
      { budgeted: 0, paid: 0 },
    );
    return { ...totals, rows };
  }

  async payrollSummary() {
    const runs = await this.prisma.payrollRun.findMany({
      select: { totalGross: true, totalDeductions: true, totalNet: true, status: true },
    });
    const paidRuns = runs.filter((r) => r.status === 'PAID');
    return {
      totalRuns: runs.length,
      paidRuns: paidRuns.length,
      totalGross: runs.reduce((a, r) => a + r.totalGross, 0),
      totalDeductions: runs.reduce((a, r) => a + r.totalDeductions, 0),
      totalNet: runs.reduce((a, r) => a + r.totalNet, 0),
      paidNet: paidRuns.reduce((a, r) => a + r.totalNet, 0),
    };
  }

  async financialReports() {
    const [summary, revenue, expenses, payroll, tuitionStats, discounts, scholarships] = await Promise.all([
      this.summary(),
      this.revenueByFeeType(),
      this.expenseByCategory(),
      this.payrollSummary(),
      this.prisma.tuition.aggregate({
        where: { status: { not: 'CANCELLED' } },
        _sum: { amount: true, discountAmount: true, scholarshipAmount: true, netAmount: true, paidAmount: true },
      }),
      this.prisma.discount.count({ where: { active: true } }),
      this.prisma.scholarship.count({ where: { status: 'ACTIVE' } }),
    ]);

    return {
      summary,
      revenue,
      expenses,
      payroll,
      tuition: {
        billed: tuitionStats._sum.amount ?? 0,
        discounts: tuitionStats._sum.discountAmount ?? 0,
        scholarships: tuitionStats._sum.scholarshipAmount ?? 0,
        net: tuitionStats._sum.netAmount ?? 0,
        collected: tuitionStats._sum.paidAmount ?? 0,
      },
      activeDiscounts: discounts,
      activeScholarships: scholarships,
      netIncome: Number(((summary.totalCollected ?? 0) - (expenses as { paid: number }).paid).toFixed(2)),
    };
  }

  // ----------------------------------------------------------------- Helpers

  private async notifyStudent(
    studentProfileId: string,
    type: 'FEES' | 'GENERAL' | 'ACADEMIC' | 'SCHEDULE' | 'RESULT',
    title: string,
    message: string,
    link: string,
  ) {
    try {
      await this.prisma.studentNotification.create({
        data: { studentProfileId, type: type as never, title, message, link },
      });
    } catch {
      /* notification is best-effort */
    }
  }

  private computeStatus(amount: number, paid: number, dueDate: Date | null): InvoiceStatus {
    if (paid >= amount) return 'PAID';
    if (paid > 0) return 'PARTIALLY_PAID';
    if (dueDate && dueDate < new Date()) return 'OVERDUE';
    return 'PENDING';
  }
}