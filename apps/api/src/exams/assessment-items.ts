import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { components, ensureExam, recompute } from './mark-components';

type Db = Prisma.TransactionClient;

export interface ItemScoreInput {
  itemId: string;
  studentProfileId: string;
  // null clears the points.
  score: number | null;
}

export function listItems(db: Db, courseId: string, semesterId: string) {
  return db.assessmentItem.findMany({
    where: { courseId, semesterId },
    include: { scores: true },
    orderBy: { createdAt: 'asc' },
  });
}

/** Students of the subject that semester whose result is submitted, approved or published. */
async function lockedStudents(db: Db, courseId: string, semesterId: string) {
  const grades = await db.assessmentGrade.findMany({
    where: { courseId, semesterId, status: { not: 'DRAFT' } },
    select: { studentProfileId: true },
  });
  return new Set(grades.map((g) => g.studentProfileId));
}

/**
 * Totals each student's points into the assessment mark. The mark exists only when every item
 * has points and the items add up to the whole assessment part, so a half-filled one never counts.
 */
export async function syncAssessment(
  db: Db,
  courseId: string,
  semesterId: string,
  studentIds: string[],
  actorId: string,
) {
  const items = await listItems(db, courseId, semesterId);
  if (!items.length) return;
  const part = (await components(db)).find((c) => c.key === 'assessment')!;
  const exam = await ensureExam(db, courseId, semesterId, part, actorId);
  const outOfTotal = items.reduce((sum, i) => sum + i.maxMarks, 0);
  const locked = await lockedStudents(db, courseId, semesterId);
  const open = studentIds.filter((id) => !locked.has(id));

  for (const studentProfileId of open) {
    const points = items.map((i) => i.scores.find((s) => s.studentProfileId === studentProfileId)?.score);
    const key = { examId: exam.id, studentProfileId };
    if (Math.abs(outOfTotal - part.weight) > 0.001 || points.some((p) => p === undefined)) {
      await db.examMark.deleteMany({ where: key });
      continue;
    }
    const score = ((points as number[]).reduce((a, b) => a + b, 0) / outOfTotal) * exam.maxMarks;
    await db.examMark.upsert({
      where: { examId_studentProfileId: key },
      update: { score, enteredBy: actorId },
      create: { ...key, score, enteredBy: actorId },
    });
  }
  await db.exam.update({
    where: { id: exam.id },
    data: { weightPct: part.weight, status: 'COMPLETED', released: true },
  });
  await recompute(db, courseId, semesterId, open);
}

/** Records points against items. They need no approval; students see them straight away. */
export async function saveItemScores(
  db: Db,
  courseId: string,
  semesterId: string,
  scores: ItemScoreInput[],
  actorId: string,
) {
  const items = await listItems(db, courseId, semesterId);
  const ids = [...new Set(scores.map((s) => s.studentProfileId))];
  const registered = await db.studentEnrollment.findMany({
    where: { courseId, semesterId, studentProfileId: { in: ids }, status: { in: ['REGISTERED', 'COMPLETED'] } },
    select: { studentProfileId: true },
  });
  if (new Set(registered.map((r) => r.studentProfileId)).size !== ids.length) {
    throw new BadRequestException('A student is not registered for this subject in this semester');
  }
  const locked = await lockedStudents(db, courseId, semesterId);
  if (ids.some((id) => locked.has(id))) {
    throw new BadRequestException('Results have been submitted, so these marks can no longer change');
  }
  for (const { itemId, studentProfileId, score } of scores) {
    const item = items.find((i) => i.id === itemId);
    if (!item) throw new BadRequestException('Assessment item not found for this subject');
    if (score !== null && score > item.maxMarks) {
      throw new BadRequestException(`${item.name} is marked out of ${item.maxMarks}`);
    }
    if (score === null) {
      await db.assessmentItemScore.deleteMany({ where: { itemId, studentProfileId } });
    } else {
      await db.assessmentItemScore.upsert({
        where: { itemId_studentProfileId: { itemId, studentProfileId } },
        update: { score, enteredBy: actorId },
        create: { itemId, studentProfileId, score, enteredBy: actorId },
      });
    }
  }
  await syncAssessment(db, courseId, semesterId, ids, actorId);
}

/** Adds, changes or removes (input null) one item, then re-totals everyone. */
export async function changeItem(
  db: Db,
  courseId: string,
  semesterId: string,
  itemId: string | null,
  input: { name: string; maxMarks: number } | null,
  actorId: string,
) {
  if ((await lockedStudents(db, courseId, semesterId)).size) {
    throw new BadRequestException('Items cannot change once results are submitted. Return them first');
  }
  const items = await listItems(db, courseId, semesterId);
  const current = itemId ? items.find((i) => i.id === itemId) : undefined;
  if (itemId && !current) throw new BadRequestException('Assessment item not found for this subject');
  const part = (await components(db)).find((c) => c.key === 'assessment')!;

  if (!items.length) {
    // Totals typed in by hand would be wiped by the first item, so they must be cleared on purpose.
    const typed = await db.examMark.count({ where: { exam: { courseId, semesterId, type: part.type } } });
    if (typed) {
      throw new BadRequestException('Assessment marks are already entered for this subject. Clear them first');
    }
  }

  const data = input && { name: input.name.trim(), maxMarks: input.maxMarks };
  if (data) {
    const others = items.filter((i) => i.id !== itemId);
    if (!data.name) throw new BadRequestException('The item needs a name');
    if (others.some((i) => i.name.toLowerCase() === data.name.toLowerCase())) {
      throw new BadRequestException('There is already an item with this name');
    }
    const total = others.reduce((sum, i) => sum + i.maxMarks, data.maxMarks);
    if (total > part.weight + 0.001) {
      throw new BadRequestException(`The items cannot add up to more than ${part.weight}`);
    }
    if (current?.scores.some((s) => s.score > data.maxMarks)) {
      throw new BadRequestException('Some students already have more points than this');
    }
  }

  if (!data) await db.assessmentItem.delete({ where: { id: itemId! } });
  else if (itemId) await db.assessmentItem.update({ where: { id: itemId }, data });
  else await db.assessmentItem.create({ data: { courseId, semesterId, ...data } });

  const students = await db.studentEnrollment.findMany({
    where: { courseId, semesterId },
    select: { studentProfileId: true },
  });
  await syncAssessment(db, courseId, semesterId, [...new Set(students.map((s) => s.studentProfileId))], actorId);
}
