export const selectCls = 'h-9 rounded-md border border-input bg-background px-3 text-sm';

/** A class of the batch in one semester. */
export interface Section {
  id: string;
  batchId: string;
  name: string;
  capacity: number | null;
  active: boolean;
  semester: { id: string; name: string; status: string } | null;
  _count: { members: number };
}

export const classLabel = (s: Section) => `${s.name} · ${s.semester?.name ?? 'No semester'}`;

/** Classes students can still be put in. */
export const openClasses = (sections: Section[]) =>
  sections.filter((s) => s.active && s.semester && !['COMPLETED', 'CLOSED'].includes(s.semester.status));

export interface Member {
  id: string;
  studentId: string;
  name: string;
  status: string;
  currentGpa: number | null;
  section: string | null;
}

export interface Page<T> {
  data: T[];
  meta: { page: number; total: number; totalPages: number };
}

export interface BatchDetail {
  id: string;
  code: string;
  name: string;
  status: 'PLANNED' | 'ACTIVE' | 'CLOSED';
  capacity: number | null;
  description: string | null;
  expectedGraduationYear: number | null;
  program: { id: string; name: string; department: { name: string; faculty: { name: string } } };
  admissionYear: { name: string } | null;
  startingSemester: { name: string } | null;
  curriculum: { id: string; name: string } | null;
  sections: Section[];
  students: number;
  unsectioned: number;
  distribution: { semester: string; students: number }[];
  performance: {
    withGpa: number;
    average: number | null;
    lowest: number | null;
    highest: number | null;
    grades: { grade: string; count: number }[];
  };
}
