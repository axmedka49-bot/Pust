import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { overlaps, dayLabel } from './timetable.util';

export interface ConflictDraft {
  type: 'ROOM' | 'LECTURER' | 'STUDENT';
  message: string;
  slotA: string;
  slotB: string;
}

interface SlotEnriched {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  courseId: string | null;
  lecturerId: string | null;
  roomId: string | null;
}

/**
 * Shared conflict-detection engine.
 * Room conflicts, lecturer conflicts, and student (cohort) conflicts.
 */
@Injectable()
export class ConflictsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Validate a single prospective slot against existing slots. */
  async validateProposal(
    propose: { dayOfWeek: number; startTime: string; endTime: string; roomId?: string | null; lecturerId?: string | null; courseId?: string | null },
    excludeId?: string,
  ): Promise<{ conflicts: ConflictDraft[]; ok: boolean }> {
    const existing = await this.prisma.timetableSlot.findMany({
      where: { dayOfWeek: propose.dayOfWeek },
    });
    const conflicts: ConflictDraft[] = [];
    for (const slot of existing) {
      if (excludeId && slot.id === excludeId) continue;
      if (!overlaps(propose.startTime, propose.endTime, slot.startTime, slot.endTime)) continue;
      if (propose.roomId && slot.roomId && propose.roomId === slot.roomId) {
        conflicts.push({
          type: 'ROOM',
          slotA: this.proposeLabel(propose),
          slotB: slot.id,
          message: `${dayLabel(slot.dayOfWeek)}: room is already booked ${slot.startTime}–${slot.endTime}`,
        });
      }
      if (propose.lecturerId && slot.lecturerId && propose.lecturerId === slot.lecturerId) {
        conflicts.push({
          type: 'LECTURER',
          slotA: this.proposeLabel(propose),
          slotB: slot.id,
          message: `${dayLabel(slot.dayOfWeek)}: this lecturer already has a session ${slot.startTime}–${slot.endTime}`,
        });
      }
      if (propose.courseId && slot.courseId && propose.courseId !== slot.courseId) {
        const cohortOverlap = await this.cohortOverlaps(propose.courseId, slot.courseId);
        if (cohortOverlap) {
          conflicts.push({
            type: 'STUDENT',
            slotA: this.proposeLabel(propose),
            slotB: slot.id,
            message: `${dayLabel(slot.dayOfWeek)}: shared students already have another session ${slot.startTime}–${slot.endTime}`,
          });
        }
      }
    }
    return { conflicts, ok: conflicts.length === 0 };
  }

  /** Full conflict report for a semester (or all slots if no semester). */
  async detectForSemester(semesterId?: string): Promise<{ count: number; conflicts: ConflictDraft[] }> {
    const where = semesterId ? { semesterId } : {};
    const slots = await this.prisma.timetableSlot.findMany({ where });
    const conflicts: ConflictDraft[] = [];
    const seen = new Set<string>();

    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i];
        const b = slots[j];
        if (a.dayOfWeek !== b.dayOfWeek) continue;
        if (!overlaps(a.startTime, a.endTime, b.startTime, b.endTime)) continue;

        if (a.roomId && b.roomId && a.roomId === b.roomId) this.push(conflicts, seen, 'ROOM', a, b);
        if (a.lecturerId && b.lecturerId && a.lecturerId === b.lecturerId) this.push(conflicts, seen, 'LECTURER', a, b);
        if (a.courseId && b.courseId && a.courseId !== b.courseId) {
          if (await this.cohortOverlaps(a.courseId, b.courseId)) this.push(conflicts, seen, 'STUDENT', a, b);
        }
      }
    }
    return { count: conflicts.length, conflicts };
  }

  /** True if two courses share at least one enrolled student. */
  async cohortOverlaps(courseA: string, courseB: string): Promise<boolean> {
    if (courseA === courseB) return true;
    const enrollments = await this.prisma.studentEnrollment.findMany({
      where: { courseId: courseA, status: 'REGISTERED' },
      select: { studentProfileId: true },
    });
    if (enrollments.length === 0) return false;
    const ids = enrollments.map((e) => e.studentProfileId);
    const matches = await this.prisma.studentEnrollment.count({
      where: { courseId: courseB, status: 'REGISTERED', studentProfileId: { in: ids } },
    });
    return matches > 0;
  }

  /** Check whether a lecturer is available on a given day/time. */
  async lecturerAvailable(lecturerId: string, dayOfWeek: number, startTime: string, endTime: string): Promise<boolean> {
    const rows = await this.prisma.lecturerAvailability.findMany({
      where: { lecturerId, dayOfWeek, active: true },
    });
    if (rows.length === 0) return true; // no constraints configured -> assume free
    return rows.some((r) => toMinutes(startTime) >= toMinutes(r.startTime) && toMinutes(endTime) <= toMinutes(r.endTime));
  }

  private proposeLabel(propose: { startTime: string; endTime: string }) {
    return `new ${propose.startTime}–${propose.endTime}`;
  }

  private push(conflicts: ConflictDraft[], seen: Set<string>, type: ConflictDraft['type'], a: SlotEnriched, b: SlotEnriched) {
    const key = [type, a.id, b.id].sort().join('|');
    if (seen.has(key)) return;
    seen.add(key);
    conflicts.push({
      type,
      slotA: a.id,
      slotB: b.id,
      message: `${dayLabel(a.dayOfWeek)} ${a.startTime}–${a.endTime} conflicts with ${dayLabel(b.dayOfWeek)} ${b.startTime}–${b.endTime}`,
    });
  }
}

function toMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}