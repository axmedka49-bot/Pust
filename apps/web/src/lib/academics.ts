import { api } from './api';

export interface ListResult<T> {
  data: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export type FieldType = 'text' | 'number' | 'boolean' | 'date' | 'select';

export interface CrudField {
  name: string;
  label: string;
  type: FieldType;
  /** For select fields: an entity path whose list provides the options. */
  optionsFrom?: string;
  /** For select fields: a static list of values. */
  options?: string[];
  /** Optional required marker for rendering. */
  required?: boolean;
}

export interface EntityMeta {
  title: string;
  key: string;
  /** For select fields: the property to read the label from option records. */
  labelField?: string;
  fields: CrudField[];
}

const ENTITY_DEFS: Record<string, EntityMeta> = {
  shifts: {
    title: 'Shifts',
    key: 'shifts',
    labelField: 'name',
    fields: [
      { name: 'code', label: 'Code', type: 'text', required: true },
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'startTime', label: 'Start time', type: 'text' },
      { name: 'endTime', label: 'End time', type: 'text' },
      { name: 'active', label: 'Active', type: 'boolean' },
    ],
  },
  batches: {
    title: 'Batches',
    key: 'batches',
    labelField: 'name',
    fields: [
      { name: 'code', label: 'Code', type: 'text', required: true },
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'programId', label: 'Program', type: 'select', optionsFrom: 'programs', required: true },
      { name: 'intakeYear', label: 'Intake year', type: 'text' },
      { name: 'active', label: 'Active', type: 'boolean' },
    ],
  },
  faculties: {
    title: 'Faculties',
    key: 'faculties',
    fields: [
      { name: 'code', label: 'Code', type: 'text', required: true },
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'dean', label: 'Dean', type: 'text' },
      { name: 'description', label: 'Description', type: 'text' },
      { name: 'active', label: 'Active', type: 'boolean' },
    ],
  },
  departments: {
    title: 'Departments',
    key: 'departments',
    labelField: 'name',
    fields: [
      { name: 'code', label: 'Code', type: 'text', required: true },
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'facultyId', label: 'Faculty', type: 'select', optionsFrom: 'faculties' },
      { name: 'head', label: 'Head', type: 'text' },
      { name: 'active', label: 'Active', type: 'boolean' },
    ],
  },
  programs: {
    title: 'Programs',
    key: 'programs',
    labelField: 'name',
    fields: [
      { name: 'code', label: 'Code', type: 'text', required: true },
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'departmentId', label: 'Department', type: 'select', optionsFrom: 'departments', required: true },
      { name: 'level', label: 'Level', type: 'select', options: ['CERTIFICATE', 'DIPLOMA', 'BACHELORS', 'MASTERS', 'DOCTORATE'] },
      { name: 'durationYears', label: 'Duration (years)', type: 'number' },
      { name: 'creditRequirement', label: 'Credits required', type: 'number' },
      { name: 'active', label: 'Active', type: 'boolean' },
    ],
  },
  categories: {
    title: 'Course Categories',
    key: 'categories',
    labelField: 'name',
    fields: [
      { name: 'code', label: 'Code', type: 'text', required: true },
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'text' },
      { name: 'active', label: 'Active', type: 'boolean' },
    ],
  },
  courses: {
    title: 'Courses',
    key: 'courses',
    labelField: 'title',
    fields: [
      { name: 'code', label: 'Code', type: 'text', required: true },
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'credits', label: 'Credits', type: 'number' },
      { name: 'courseCategoryId', label: 'Category', type: 'select', optionsFrom: 'categories' },
      { name: 'facultyId', label: 'Faculty', type: 'select', optionsFrom: 'faculties' },
      { name: 'departmentId', label: 'Department', type: 'select', optionsFrom: 'departments' },
      { name: 'active', label: 'Active', type: 'boolean' },
    ],
  },
  'academic-years': {
    title: 'Academic Years',
    key: 'academic-years',
    labelField: 'name',
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'startDate', label: 'Start date', type: 'date' },
      { name: 'endDate', label: 'End date', type: 'date' },
      { name: 'isCurrent', label: 'Current', type: 'boolean' },
    ],
  },
  semesters: {
    title: 'Semesters',
    key: 'semesters',
    labelField: 'name',
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'code', label: 'Code', type: 'text' },
      { name: 'academicYearId', label: 'Academic year', type: 'select', optionsFrom: 'academic-years' },
      { name: 'startDate', label: 'Start date', type: 'date' },
      { name: 'endDate', label: 'End date', type: 'date' },
      { name: 'registrationDeadline', label: 'Registration deadline', type: 'date' },
      { name: 'isActive', label: 'Active', type: 'boolean' },
    ],
  },
  'program-courses': {
    title: 'Program Courses',
    key: 'program-courses',
    labelField: 'id',
    fields: [
      { name: 'programId', label: 'Program', type: 'select', optionsFrom: 'programs', required: true },
      { name: 'courseId', label: 'Course', type: 'select', optionsFrom: 'courses', required: true },
      { name: 'year', label: 'Year', type: 'number' },
      { name: 'required', label: 'Required', type: 'boolean' },
    ],
  },
};

export const ENTITY_KEYS = Object.keys(ENTITY_DEFS);

export function entityMeta(key: string): EntityMeta | undefined {
  return ENTITY_DEFS[key];
}

export async function assetList(path: string): Promise<{ id: string; label: string }[]> {
  const res = await api<ListResult<Record<string, unknown>>>(`/api/v1/academics/${path}`);
  const meta = entityMeta(path);
  return res.data.map((r) => ({
    id: r.id as string,
    label: String((r as Record<string, unknown>)[meta?.labelField ?? 'name'] ?? r.id),
  }));
}

export async function listEntity<T = Record<string, unknown>>(path: string, page = 1, limit = 100): Promise<ListResult<T>> {
  return api<ListResult<T>>(`/api/v1/academics/${path}?page=${page}&limit=${limit}`);
}

export async function createEntity(path: string, data: Record<string, unknown>): Promise<unknown> {
  return api(`/api/v1/academics/${path}`, { method: 'POST', body: data });
}

export async function updateEntity(path: string, id: string, data: Record<string, unknown>): Promise<unknown> {
  return api(`/api/v1/academics/${path}/${id}`, { method: 'PATCH', body: data });
}

export async function deleteEntity(path: string, id: string): Promise<unknown> {
  return api(`/api/v1/academics/${path}/${id}`, { method: 'DELETE' });
}