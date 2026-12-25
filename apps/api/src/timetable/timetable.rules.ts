import { dayLabel, overlaps } from './timetable.util';

/** One scheduled class, as far as clash checking is concerned. */
export interface Session {
  id?: string;
  semesterId: string | null;
  semester?: { startDate: Date; endDate: Date } | null;
  courseId: string | null;
  course?: { code: string } | null;
  sectionId: string | null;
  roomId: string | null;
  room?: { code: string; capacity: number } | null;
  lecturerId: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  date: Date | null;
  title?: string | null;
}

export type ConflictType = 'ROOM' | 'LECTURER' | 'STUDENT' | 'CAPACITY' | 'AVAILABILITY';

export interface ConflictDraft {
  type: ConflictType;
  message: string;
  slotA: string;
  slotB: string;
}

export interface Registration {
  studentProfileId: string;
  courseId: string;
  semesterId: string | null;
  /** The student's classes in that semester. */
  sectionIds: string[];
}

export interface Window {
  lecturerId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface Context {
  registrations: Registration[];
  /** Active availability windows; a lecturer with none is always available. */
  windows: Window[];
  enforceRoomCapacity: boolean;
  enforceLecturerAvailability: boolean;
}

const day = (d: Date) => Math.floor(d.getTime() / 86_400_000);

/** The days a class is held between: its date, its semester, or indefinitely. */
function period(s: Session): [number, number] {
  if (s.date) return [day(s.date), day(s.date)];
  if (s.semester) return [day(s.semester.startDate), day(s.semester.endDate)];
  return [-Infinity, Infinity];
}

/** True when both classes would be running at the same moment. */
export function meets(a: Session, b: Session) {
  if (a.dayOfWeek !== b.dayOfWeek || !overlaps(a.startTime, a.endTime, b.startTime, b.endTime)) return false;
  const [aFrom, aTo] = period(a);
  const [bFrom, bTo] = period(b);
  return aFrom <= bTo && bFrom <= aTo;
}

/** The registered students expected in a class. */
export function audience(s: Session, registrations: Registration[]) {
  return new Set(
    registrations
      .filter(
        (r) =>
          r.courseId === s.courseId &&
          (!s.semesterId || !r.semesterId || r.semesterId === s.semesterId) &&
          (!s.sectionId || r.sectionIds.includes(s.sectionId)),
      )
      .map((r) => r.studentProfileId),
  );
}

const name = (s: Session) => s.course?.code ?? s.title ?? 'a session';
const when = (s: Session) => `${dayLabel(s.dayOfWeek)} ${s.startTime}–${s.endTime}`;

/** Why two classes cannot both be held. */
export function clashes(a: Session, b: Session, context: Context): ConflictDraft[] {
  if (!meets(a, b)) return [];
  const found: ConflictDraft[] = [];
  const add = (type: ConflictType, message: string) =>
    found.push({ type, message, slotA: a.id ?? '', slotB: b.id ?? '' });

  if (a.roomId && a.roomId === b.roomId) {
    add('ROOM', `Room ${b.room?.code ?? ''} is already booked for ${name(b)}, ${when(b)}`);
  }
  if (a.lecturerId && a.lecturerId === b.lecturerId) {
    add('LECTURER', `The lecturer is already teaching ${name(b)}, ${when(b)}`);
  }
  if (a.sectionId && a.sectionId === b.sectionId) {
    add('STUDENT', `The class already has ${name(b)}, ${when(b)}`);
  } else {
    const first = audience(a, context.registrations);
    const shared = [...audience(b, context.registrations)].filter((id) => first.has(id)).length;
    if (shared) add('STUDENT', `${shared} student(s) are also in ${name(b)}, ${when(b)}`);
  }
  return found;
}

/** Problems a class has on its own: too small a room, or an unavailable lecturer. */
export function limits(s: Session, context: Context): ConflictDraft[] {
  const found: ConflictDraft[] = [];
  const add = (type: ConflictType, message: string) =>
    found.push({ type, message, slotA: s.id ?? '', slotB: '' });

  if (context.enforceRoomCapacity && s.room && s.courseId) {
    const size = audience(s, context.registrations).size;
    if (size > s.room.capacity) {
      add('CAPACITY', `Room ${s.room.code} seats ${s.room.capacity} but ${size} students attend ${name(s)}, ${when(s)}`);
    }
  }
  if (context.enforceLecturerAvailability && s.lecturerId) {
    const windows = context.windows.filter((w) => w.lecturerId === s.lecturerId);
    const inside = windows.some(
      (w) => w.dayOfWeek === s.dayOfWeek && w.startTime <= s.startTime && w.endTime >= s.endTime,
    );
    if (windows.length && !inside) add('AVAILABILITY', `The lecturer is not available on ${when(s)}`);
  }
  return found;
}
