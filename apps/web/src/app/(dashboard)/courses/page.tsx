'use client';

import { useMemo, useState } from 'react';
import { EntityCrud } from '@/components/academics/entity-crud';
import { CourseFilters, type CourseFiltersValue } from '@/components/academics/course-filters';

export default function CoursesPage() {
  const [filters, setFilters] = useState<CourseFiltersValue>({
    facultyId: '',
    departmentId: '',
    categoryId: '',
    search: '',
  });

  const filterFn = useMemo(() => {
    return (rows: Record<string, unknown>[]) => {
      return rows.filter((row) => {
        if (filters.facultyId && String(row.facultyId ?? '') !== filters.facultyId) return false;
        if (filters.departmentId && String(row.departmentId ?? '') !== filters.departmentId) return false;
        if (filters.categoryId && String(row.courseCategoryId ?? '') !== filters.categoryId) return false;
        if (filters.search) {
          const term = filters.search.toLowerCase();
          const title = String(row.title ?? '').toLowerCase();
          const code = String(row.code ?? '').toLowerCase();
          if (!title.includes(term) && !code.includes(term)) return false;
        }
        return true;
      });
    };
  }, [filters]);

  return (
    <EntityCrud
      entity="courses"
      allowCreate={false}
      filterPanel={<CourseFilters value={filters} onChange={setFilters} />}
      filterFn={filterFn}
      backHref="/"
      backLabel="Dashboard"
    />
  );
}
