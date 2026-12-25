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
  semesterId: string | null;
  courseId: string | null;
  sectionId: string | null;
  roomId: string | null;
  lecturerId: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  date: string | null;
  title: string | null;
  notes: string | null;
  course: { id: string; code: string; title: string; credits: number } | null;
  room: { id: string; code: string; name: string } | null;
  section: { id: string; name: string; batch: { code: string } } | null;
  lecturer: { id: string; firstName: string; lastName: string } | null;
  semester: { id: string; name: string } | null;
}

export interface WeeklyDay {
  day: number;
  label: string;
  slots: WeeklySlot[];
}

export interface WeeklyView {
  semester: { id: string; name: string } | null;
  times: string[];
  days: WeeklyDay[];
}

export interface TimetableOptions {
  semesters: { id: string; name: string; status: string }[];
  courses: { id: string; code: string; title: string }[];
  rooms: { id: string; code: string; name: string; capacity: number }[];
  lecturers: { id: string; firstName: string; lastName: string }[];
  sections: {
    id: string;
    name: string;
    semesterId: string | null;
    semester: { name: string } | null;
    batch: { code: string };
  }[];
  programs: { id: string; name: string }[];
}

export interface TimetablePolicy {
  enforceRoomCapacity: boolean;
  enforceLecturerAvailability: boolean;
  dayStart: string;
  dayEnd: string;
  sessionMinutes: number;
  teachingDays: number[];
}

export interface CalendarEvent {
  id: string;
  title: string;
  course: string | null;
  startTime: string;
  endTime: string;
  date: string | null;
  room: string | null;
  section: string | null;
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

export interface Conflict {
  type: 'ROOM' | 'LECTURER' | 'STUDENT' | 'CAPACITY' | 'AVAILABILITY';
  message: string;
  slotA: string;
  slotB: string;
}

const query = (params: Record<string, string>) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();

export function timetableOptions() {
  return api<TimetableOptions>('/api/v1/timetable/options');
}

export function timetablePolicy() {
  return api<TimetablePolicy>('/api/v1/timetable/policy');
}

export function saveTimetablePolicy(data: TimetablePolicy) {
  return api('/api/v1/timetable/policy', { method: 'PUT', body: data });
}

export function weeklyView(filters: Record<string, string> = {}) {
  return api<WeeklyView>(`/api/v1/timetable/weekly?${query(filters)}`);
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
export function listSlots(filters: Record<string, string> = {}) {
  return api<Paginated<WeeklySlot>>(`/api/v1/timetable/slots?${query(filters)}`);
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

export async function downloadWeeklyPdf(filters: Record<string, string> = {}) {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(ACCESS_KEY) : null;
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000'}/api/v1/timetable/export/weekly-pdf?${query(filters)}`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  );
  if (!res.ok) throw new Error(`PDF export failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'timetable-weekly.pdf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}