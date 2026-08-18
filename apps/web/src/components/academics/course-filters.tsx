'use client';

import { useQuery } from '@tanstack/react-query';
import { assetList } from '@/lib/academics';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface CourseFiltersValue {
  facultyId: string;
  departmentId: string;
  categoryId: string;
  search: string;
}

interface CourseFiltersProps {
  value: CourseFiltersValue;
  onChange: (value: CourseFiltersValue) => void;
}

export function CourseFilters({ value, onChange }: CourseFiltersProps) {
  const { data: faculties = [] } = useQuery({
    queryKey: ['academics-asset', 'faculties'],
    queryFn: () => assetList('faculties'),
  });
  const { data: departments = [] } = useQuery({
    queryKey: ['academics-asset', 'departments'],
    queryFn: () => assetList('departments'),
  });
  const { data: categories = [] } = useQuery({
    queryKey: ['academics-asset', 'categories'],
    queryFn: () => assetList('categories'),
  });

  const update = (patch: Partial<CourseFiltersValue>) => {
    onChange({ ...value, ...patch });
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="space-y-1.5">
        <Label htmlFor="course-filter-faculty">Faculty</Label>
        <select
          id="course-filter-faculty"
          value={value.facultyId}
          onChange={(e) => update({ facultyId: e.target.value })}
          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">All faculties</option>
          {faculties.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="course-filter-department">Department</Label>
        <select
          id="course-filter-department"
          value={value.departmentId}
          onChange={(e) => update({ departmentId: e.target.value })}
          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="course-filter-category">Category</Label>
        <select
          id="course-filter-category"
          value={value.categoryId}
          onChange={(e) => update({ categoryId: e.target.value })}
          className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="course-filter-search">Search</Label>
        <Input
          id="course-filter-search"
          placeholder="Search by code or title…"
          value={value.search}
          onChange={(e) => update({ search: e.target.value })}
        />
      </div>
    </div>
  );
}
