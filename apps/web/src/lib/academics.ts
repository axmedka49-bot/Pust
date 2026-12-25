import { api } from './api';

export interface ListResult<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export type Row = Record<string, any>;

export interface Field {
  name: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'boolean' | 'date' | 'select';
  /** Resource whose records are the options, or "staff". */
  optionsFrom?: string;
  options?: string[];
  required?: boolean;
  /** Preselected value when creating. */
  initial?: unknown;
}

export interface Column {
  label: string;
  value: (row: Row) => string | number | null | undefined;
  /** Server column to sort by. */
  sort?: string;
  /** Render the value as a status badge. */
  badge?: boolean;
}

export interface Filter {
  name: string;
  label: string;
  optionsFrom?: string;
  options?: string[];
}

export interface RowAction {
  label: string;
  show: (row: Row) => boolean;
  path: (row: Row) => string;
  /** Explains the effect in the confirmation dialog. */
  effect: string;
}

export interface EntityMeta {
  title: string;
  singular: string;
  description: string;
  /** Property used when records of this type are offered as options. */
  labelField?: string;
  /** Overrides labelField when the label needs more than one property. */
  optionLabel?: (row: Row) => string;
  fields: Field[];
  columns: Column[];
  filters?: Filter[];
  actions?: RowAction[];
  hasDetail?: boolean;
}

const DEGREES = ['CERTIFICATE', 'DIPLOMA', 'BACHELORS', 'MASTERS', 'DOCTORATE'];
const COURSE_TYPES = ['THEORY', 'PRACTICAL', 'THEORY_PRACTICAL'];
const EVENT_TYPES = ['REGISTRATION', 'LECTURES', 'EXAMINATION', 'HOLIDAY', 'RESULTS', 'GRADUATION', 'OTHER'];

export const humanize = (value: string) =>
  value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, ' ');

export const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium', timeZone: 'UTC' }) : null;

const person = (u?: Row | null) => (u ? `${u.firstName} ${u.lastName}` : null);

const code: Field = { name: 'code', label: 'Code', type: 'text', required: true };
const name: Field = { name: 'name', label: 'Name', type: 'text', required: true };
const description: Field = { name: 'description', label: 'Description', type: 'textarea' };
const active: Field = { name: 'active', label: 'Active', type: 'boolean', initial: true };
const activeColumn: Column = { label: 'Status', value: (r) => (r.active ? 'Active' : 'Inactive'), badge: true };
const activeFilter: Filter = { name: 'active', label: 'Status', options: ['true', 'false'] };
const codeColumn: Column = { label: 'Code', value: (r) => r.code, sort: 'code' };
const nameColumn: Column = { label: 'Name', value: (r) => r.name, sort: 'name' };
const dates: Column[] = [
  { label: 'Starts', value: (r) => formatDate(r.startDate), sort: 'startDate' },
  { label: 'Ends', value: (r) => formatDate(r.endDate) },
];

const ENTITIES: Record<string, EntityMeta> = {
  faculties: {
    title: 'Faculties',
    singular: 'Faculty',
    description: 'Top-level academic units and their deans.',
    hasDetail: true,
    fields: [
      code,
      name,
      { name: 'deanId', label: 'Dean', type: 'select', optionsFrom: 'staff' },
      { name: 'email', label: 'Contact email', type: 'text' },
      { name: 'phone', label: 'Contact phone', type: 'text' },
      description,
      active,
    ],
    columns: [
      codeColumn,
      nameColumn,
      { label: 'Dean', value: (r) => person(r.dean) },
      { label: 'Departments', value: (r) => r._count?.departments },
      activeColumn,
    ],
    filters: [activeFilter],
  },
  departments: {
    title: 'Departments',
    singular: 'Department',
    description: 'Departments, the faculty they belong to and their heads.',
    hasDetail: true,
    fields: [
      code,
      name,
      { name: 'facultyId', label: 'Faculty', type: 'select', optionsFrom: 'faculties', required: true },
      { name: 'headId', label: 'Head of department', type: 'select', optionsFrom: 'staff' },
      description,
      active,
    ],
    columns: [
      codeColumn,
      nameColumn,
      { label: 'Faculty', value: (r) => r.faculty?.name },
      { label: 'Head', value: (r) => person(r.head) },
      { label: 'Programs', value: (r) => r._count?.programs },
      activeColumn,
    ],
    filters: [{ name: 'facultyId', label: 'Faculty', optionsFrom: 'faculties' }, activeFilter],
  },
  programs: {
    title: 'Programs',
    singular: 'Program',
    description: 'Degrees and qualifications offered by each department.',
    hasDetail: true,
    fields: [
      code,
      name,
      { name: 'departmentId', label: 'Department', type: 'select', optionsFrom: 'departments', required: true },
      { name: 'level', label: 'Degree type', type: 'select', options: DEGREES, initial: 'BACHELORS' },
      { name: 'durationYears', label: 'Duration (years)', type: 'number', initial: 4 },
      { name: 'totalSemesters', label: 'Total semesters', type: 'number', initial: 8 },
      { name: 'creditRequirement', label: 'Credits required', type: 'number', initial: 120 },
      { name: 'admissionRequirements', label: 'Admission requirements', type: 'textarea' },
      description,
      active,
    ],
    columns: [
      codeColumn,
      nameColumn,
      { label: 'Department', value: (r) => r.department?.name },
      { label: 'Degree', value: (r) => humanize(r.level), sort: 'level' },
      { label: 'Years', value: (r) => r.durationYears },
      { label: 'Students', value: (r) => r._count?.studentProfiles },
      activeColumn,
    ],
    filters: [
      { name: 'departmentId', label: 'Department', optionsFrom: 'departments' },
      { name: 'level', label: 'Degree', options: DEGREES },
      activeFilter,
    ],
  },
  'academic-levels': {
    title: 'Academic levels',
    singular: 'Academic level',
    description: 'Year levels that programs are structured around. Assign them on a program page.',
    fields: [{ name: 'number', label: 'Level number', type: 'number', required: true }, name, description, active],
    columns: [
      { label: 'Number', value: (r) => r.number, sort: 'number' },
      nameColumn,
      { label: 'Programs', value: (r) => r._count?.programs },
      activeColumn,
    ],
  },
  'academic-years': {
    title: 'Academic years',
    singular: 'Academic year',
    description: 'One academic year is current across the university.',
    labelField: 'name',
    fields: [
      { ...name, label: 'Name (e.g. 2026–2027)' },
      { name: 'startDate', label: 'Start date', type: 'date', required: true },
      { name: 'endDate', label: 'End date', type: 'date', required: true },
    ],
    columns: [
      nameColumn,
      ...dates,
      { label: 'Semesters', value: (r) => r._count?.semesters },
      { label: 'Status', value: (r) => (r.isCurrent ? 'Current' : humanize(r.status)), badge: true },
    ],
    filters: [{ name: 'status', label: 'Status', options: ['PLANNED', 'ACTIVE', 'CLOSED'] }],
    actions: [
      {
        label: 'Set as current',
        show: (r) => !r.isCurrent && r.status !== 'CLOSED',
        path: (r) => `/academics/academic-years/${r.id}/activate`,
        effect: 'This becomes the current academic year for the whole university.',
      },
      {
        label: 'Close year',
        show: (r) => r.status !== 'CLOSED',
        path: (r) => `/academics/academic-years/${r.id}/close`,
        effect: 'A closed year cannot be reactivated and accepts no new semesters.',
      },
    ],
  },
  semesters: {
    title: 'Semesters',
    singular: 'Semester',
    description: 'Academic periods within each year, with registration, examination and result dates.',
    labelField: 'name',
    fields: [
      name,
      code,
      { name: 'academicYearId', label: 'Academic year', type: 'select', optionsFrom: 'academic-years', required: true },
      { name: 'number', label: 'Order within the year', type: 'number', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['REGULAR', 'SUMMER'], required: true, initial: 'REGULAR' },
      { name: 'startDate', label: 'Start date', type: 'date', required: true },
      { name: 'endDate', label: 'End date', type: 'date', required: true },
      { name: 'registrationOpens', label: 'Registration opens', type: 'date' },
      { name: 'registrationDeadline', label: 'Registration closes', type: 'date' },
      { name: 'examStart', label: 'Examinations start', type: 'date' },
      { name: 'examEnd', label: 'Examinations end', type: 'date' },
      { name: 'resultsPublishAt', label: 'Results publication', type: 'date' },
    ],
    columns: [
      { label: 'Type', value: (r) => humanize(r.type), badge: true },
      nameColumn,
      { label: 'Year', value: (r) => r.academicYear?.name },
      { label: 'No.', value: (r) => r.number, sort: 'number' },
      ...dates,
      { label: 'Registration closes', value: (r) => formatDate(r.registrationDeadline) },
      { label: 'Status', value: (r) => humanize(r.status), badge: true },
    ],
    filters: [
      { name: 'academicYearId', label: 'Academic year', optionsFrom: 'academic-years' },
      { name: 'status', label: 'Status', options: ['UPCOMING', 'ACTIVE', 'COMPLETED', 'CLOSED'] },
    ],
    actions: [
      {
        label: 'Activate',
        show: (r) => r.status === 'UPCOMING' || r.status === 'COMPLETED',
        path: (r) => `/academics/semesters/${r.id}/activate`,
        effect: 'This becomes the active semester. The semester that is active now is marked completed.',
      },
      {
        label: 'Complete',
        show: (r) => r.status === 'ACTIVE',
        path: (r) => `/academics/semesters/${r.id}/complete`,
        effect: 'The semester is marked completed.',
      },
      {
        label: 'Close',
        show: (r) => r.status === 'COMPLETED',
        path: (r) => `/academics/semesters/${r.id}/close`,
        effect: 'A closed semester cannot be activated again.',
      },
    ],
  },
  'calendar-events': {
    title: 'Calendar events',
    singular: 'Event',
    description: 'Registration periods, lectures, examinations, holidays, results and graduation.',
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: EVENT_TYPES, required: true },
      { name: 'academicYearId', label: 'Academic year', type: 'select', optionsFrom: 'academic-years', required: true },
      { name: 'semesterId', label: 'Semester (optional)', type: 'select', optionsFrom: 'semesters' },
      { name: 'startDate', label: 'Start date', type: 'date', required: true },
      { name: 'endDate', label: 'End date', type: 'date', required: true },
      description,
    ],
    columns: [
      { label: 'Title', value: (r) => r.title, sort: 'title' },
      { label: 'Type', value: (r) => humanize(r.type) },
      { label: 'Year', value: (r) => r.academicYear?.name },
      { label: 'Semester', value: (r) => r.semester?.name },
      ...dates,
    ],
    filters: [
      { name: 'academicYearId', label: 'Academic year', optionsFrom: 'academic-years' },
      { name: 'type', label: 'Type', options: EVENT_TYPES },
    ],
  },
  shifts: {
    title: 'Shifts',
    singular: 'Shift',
    description: 'Study shifts students can belong to.',
    fields: [
      code,
      name,
      { name: 'startTime', label: 'Start time (HH:MM)', type: 'text' },
      { name: 'endTime', label: 'End time (HH:MM)', type: 'text' },
      active,
    ],
    columns: [
      codeColumn,
      nameColumn,
      { label: 'Hours', value: (r) => (r.startTime ? `${r.startTime}–${r.endTime ?? ''}` : null) },
      { label: 'Students', value: (r) => r._count?.students },
      activeColumn,
    ],
    filters: [activeFilter],
  },
  batches: {
    title: 'Batches',
    singular: 'Batch',
    description: 'Admission groups within a program, divided into classes each semester.',
    hasDetail: true,
    fields: [
      code,
      name,
      { name: 'programId', label: 'Program', type: 'select', optionsFrom: 'programs', required: true },
      { name: 'admissionYearId', label: 'Admission year', type: 'select', optionsFrom: 'academic-years', required: true },
      { name: 'startingSemesterId', label: 'Starting semester', type: 'select', optionsFrom: 'semesters' },
      { name: 'curriculumId', label: 'Curriculum', type: 'select', optionsFrom: 'curricula' },
      { name: 'expectedGraduationYear', label: 'Expected graduation year', type: 'number' },
      { name: 'capacity', label: 'Maximum students', type: 'number' },
      description,
    ],
    columns: [
      codeColumn,
      nameColumn,
      { label: 'Program', value: (r) => r.program?.name },
      { label: 'Admission year', value: (r) => r.admissionYear?.name },
      { label: 'Students', value: (r) => (r.capacity ? `${r._count?.students} / ${r.capacity}` : r._count?.students) },
      { label: 'Classes', value: (r) => r._count?.sections },
      { label: 'Status', value: (r) => humanize(r.status), badge: true },
    ],
    filters: [
      { name: 'programId', label: 'Program', optionsFrom: 'programs' },
      { name: 'admissionYearId', label: 'Admission year', optionsFrom: 'academic-years' },
      { name: 'status', label: 'Status', options: ['PLANNED', 'ACTIVE', 'CLOSED'] },
    ],
    actions: [
      {
        label: 'Activate',
        show: (r) => r.status !== 'ACTIVE',
        path: (r) => `/academics/batches/${r.id}/activate`,
        effect: 'The batch is marked as active.',
      },
      {
        label: 'Close',
        show: (r) => r.status !== 'CLOSED',
        path: (r) => `/academics/batches/${r.id}/close`,
        effect: 'A closed batch keeps its students and history but cannot receive changes.',
      },
    ],
  },
  categories: {
    title: 'Course categories',
    singular: 'Category',
    description: 'Groupings such as core and elective.',
    fields: [code, name, description, active],
    columns: [codeColumn, nameColumn, { label: 'Description', value: (r) => r.description }, activeColumn],
    filters: [activeFilter],
  },
  courses: {
    title: 'Courses',
    singular: 'Course',
    hasDetail: true,
    description: 'The course catalogue. Lecturers are set under Course assignments.',
    labelField: 'title',
    fields: [
      code,
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'credits', label: 'Credit hours', type: 'number', initial: 3 },
      { name: 'courseCategoryId', label: 'Category', type: 'select', optionsFrom: 'categories' },
      { name: 'facultyId', label: 'Faculty', type: 'select', optionsFrom: 'faculties' },
      { name: 'departmentId', label: 'Department', type: 'select', optionsFrom: 'departments' },
      { name: 'type', label: 'Course type', type: 'select', options: COURSE_TYPES, initial: 'THEORY' },
      { name: 'level', label: 'Academic level (year)', type: 'number' },
      description,
      active,
    ],
    columns: [
      codeColumn,
      { label: 'Title', value: (r) => r.title, sort: 'title' },
      { label: 'Credits', value: (r) => r.credits, sort: 'credits' },
      { label: 'Type', value: (r) => (r.type ? humanize(r.type) : null) },
      { label: 'Department', value: (r) => r.departmentInfo?.name },
      { label: 'Category', value: (r) => r.courseCategory?.name },
      activeColumn,
    ],
    filters: [
      { name: 'departmentId', label: 'Department', optionsFrom: 'departments' },
      { name: 'courseCategoryId', label: 'Category', optionsFrom: 'categories' },
      activeFilter,
    ],
  },
  curricula: {
    title: 'Curricula',
    singular: 'Curriculum',
    description: 'Versioned study plans. Open one to place its courses by semester and publish it.',
    hasDetail: true,
    fields: [
      { name: 'programId', label: 'Program', type: 'select', optionsFrom: 'programs', required: true },
      { name: 'name', label: 'Version name', type: 'text', required: true },
      { name: 'effectiveYearId', label: 'Effective from', type: 'select', optionsFrom: 'academic-years' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    optionLabel: (r) => `${r.program?.code} · ${r.name}`,
    columns: [
      { label: 'Program', value: (r) => r.program?.name },
      { label: 'Version', value: (r) => r.name, sort: 'name' },
      { label: 'Effective from', value: (r) => r.effectiveYear?.name },
      { label: 'Courses', value: (r) => r._count?.courses },
      { label: 'Batches', value: (r) => r._count?.batches },
      { label: 'Status', value: (r) => humanize(r.status), badge: true },
    ],
    filters: [
      { name: 'programId', label: 'Program', optionsFrom: 'programs' },
      { name: 'status', label: 'Status', options: ['DRAFT', 'PUBLISHED', 'ARCHIVED'] },
    ],
  },
};

export function entityMeta(key: string): EntityMeta | undefined {
  return ENTITIES[key];
}

/** Records of a resource as {id, label} options. */
export async function assetList(path: string): Promise<{ id: string; label: string }[]> {
  if (path === 'staff') return api('/api/v1/academics/staff');
  const rows = await listAll(path);
  const meta = entityMeta(path);
  const field = meta?.labelField ?? 'name';
  return rows.map((r) => ({ id: r.id as string, label: meta?.optionLabel?.(r) ?? String(r[field] ?? r.id) }));
}

export function listEntity<T = Row>(path: string, params: Record<string, string | number> = {}) {
  const query = new URLSearchParams({ limit: '100' });
  for (const [key, value] of Object.entries(params)) if (value !== '') query.set(key, String(value));
  return api<ListResult<T>>(`/api/v1/academics/${path}?${query}`);
}

/** Every row of a list, read page by page (the API caps a page at 100). */
export async function listAll<T = Row>(path: string): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const res = await listEntity<T>(path, { page });
    rows.push(...res.data);
    if (!res.data.length || rows.length >= res.meta.total) return rows;
  }
}

export function createEntity(path: string, data: Row): Promise<unknown> {
  return api(`/api/v1/academics/${path}`, { method: 'POST', body: data });
}

export function updateEntity(path: string, id: string, data: Row): Promise<unknown> {
  return api(`/api/v1/academics/${path}/${id}`, { method: 'PATCH', body: data });
}

export function deleteEntity(path: string, id: string): Promise<unknown> {
  return api(`/api/v1/academics/${path}/${id}`, { method: 'DELETE' });
}
