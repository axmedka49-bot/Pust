import { api } from './api';

export interface Room {
  id: string;
  code: string;
  name: string | null;
  building: string | null;
  floor: string | null;
  capacity: number;
  type: string;
  equipment: string[];
  active: boolean;
  createdAt: string;
}

export interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface WeeklySlot {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  date: string | null;
  title: string | null;
  notes: string | null;
  course: { id: string; code: string; title: string; credits: number } | null;
  room: { id: string; code: string; name: string } | null;
  lecturer: { id: string; firstName: string; lastName: string } | null;
  semester: { id: string; name: string } | null;
}

export interface WeeklyDay {
  day: number;
  label: string;
  date: string;
  slots: WeeklySlot[];
}

export interface WeeklyView {
  semester: { id: string; name: string } | null;
  times: string[];
  days: WeeklyDay[];
}

export interface CalendarEvent {
  id: string;
  title: string;
  course: string | null;
  startTime: string;
  endTime: string;
  date: string | null;
  room: string | null;
  lecturer: string | null;
  notes: string | null;
}

export interface CalendarWeek {
  start: string;
  days: { date: string; inMonth: boolean; day: number; slots: CalendarEvent[] }[];
}

export interface CalendarView {
  year: number;
  month: number;
  weeks: CalendarWeek[];
}

export interface AvailabilityRow {
  lecturer: { id: string; firstName: string; lastName: string; email: string };
  slots: { id: string; lecturerId: string; dayOfWeek: number; startTime: string; endTime: string; active: boolean }[];
}

export interface SlotStats {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  date: string | null;
  title: string | null;
  notes: string | null;
  course: { id: string; code: string; title: string } | null;
  room: { id: string; code: string } | null;
  lecturer: { id: string; firstName: string; lastName: string } | null;
  semester: { id: string; name: string } | null;
}

export interface Conflict {
  type: 'ROOM' | 'LECTURER' | 'STUDENT';
  message: string;
  slotA: string;
  slotB: string;
}

export function weeklyView(semesterId?: string) {
  return api<WeeklyView>(`/api/v1/timetable/weekly${semesterId ? `?semesterId=${semesterId}` : ''}`);
}

export function calendarView(year: number, month: number) {
  return api<CalendarView>(`/api/v1/timetable/calendar?year=${year}&month=${month}`);
}

export function mySchedule() {
  return api<{ student: { id: string; studentId: string; name: string }; weekly: WeeklyDay[]; upcoming: WeeklySlot[] }>(
    `/api/v1/timetable/my`,
  );
}

export function lecturerSchedule(lecturerId: string) {
  return api<{ lecturer: { id: string; name: string }; weekly: WeeklyDay[]; upcoming: WeeklySlot[] }>(
    `/api/v1/timetable/lecturers/${lecturerId}/schedule`,
  );
}

export function listLecturers() {
  return api<{ data: { id: string; firstName: string; lastName: string; email: string }[] }>(`/api/v1/timetable/lecturers`);
}

// ---- Rooms ----
export function listRooms() {
  return api<Paginated<Room>>(`/api/v1/timetable/rooms?limit=200`);
}

export function createRoom(data: Record<string, unknown>) {
  return api(`/api/v1/timetable/rooms`, { method: 'POST', body: data });
}

export function updateRoom(id: string, data: Record<string, unknown>) {
  return api(`/api/v1/timetable/rooms/${id}`, { method: 'PATCH', body: data });
}

export function deleteRoom(id: string) {
  return api(`/api/v1/timetable/rooms/${id}`, { method: 'DELETE' });
}

// ---- Availability ----
export function listAvailability(lecturerId?: string) {
  return api<{ data: AvailabilityRow[] }>(
    `/api/v1/timetable/availability${lecturerId ? `?lecturerId=${lecturerId}` : ''}`,
  );
}

export function createAvailability(data: Record<string, unknown>) {
  return api(`/api/v1/timetable/availability`, { method: 'POST', body: data });
}

// ---- Slots ----
export function listSlots(semesterId?: string) {
  return api<Paginated<SlotStats>>(`/api/v1/timetable/slots?limit=200${semesterId ? `&semesterId=${semesterId}` : ''}`);
}

export function createSlot(data: Record<string, unknown>) {
  return api(`/api/v1/timetable/slots`, { method: 'POST', body: data });
}

export function updateSlot(id: string, data: Record<string, unknown>) {
  return api(`/api/v1/timetable/slots/${id}`, { method: 'PATCH', body: data });
}

export function deleteSlot(id: string) {
  return api(`/api/v1/timetable/slots/${id}`, { method: 'DELETE' });
}

// ---- Conflicts ----
export function detectConflicts(semesterId?: string) {
  return api<{ count: number; conflicts: Conflict[] }>(
    `/api/v1/timetable/conflicts${semesterId ? `?semesterId=${semesterId}` : ''}`,
  );
}

// ---- Auto-schedule ----
export interface AutoScheduleResult {
  semester: { id: string; name: string };
  createdCount: number;
  created: { id: string; day: string; start: string; end: string; room: string; course: string }[];
  unresolved: { courseId: string; code: string; reason: string }[];
}

export function autoSchedule(data: { semesterId: string; courseIds?: string[]; roomIds?: string[]; sessionsPerCourse?: number; minCapacity?: number }) {
  return api<AutoScheduleResult>(`/api/v1/timetable/auto-schedule`, { method: 'POST', body: data });
}

// ---- PDF export ----
const ACCESS_KEY = 'erp_access';

export async function downloadWeeklyPdf(semesterId?: string) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(ACCESS_KEY) : null;
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'}/api/v1/timetable/export/weekly-pdf${semesterId ? `?semesterId=${semesterId}` : ''}`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  );
  if (!res.ok) throw new Error(`PDF export failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `timetable-weekly${semesterId ? '-' + semesterId.slice(0, 8) : ''}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}