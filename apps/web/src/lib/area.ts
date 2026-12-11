import { api } from './api';

/** Choices for filters, limited to the user's own faculty or department for a Dean or Head. */
export interface AreaOptions {
  semesters: { id: string; name: string; status: string }[];
  programs: { id: string; name: string }[];
  batches: { id: string; code: string; programId: string }[];
}

export const areaOptions = {
  queryKey: ['area-options'],
  queryFn: () => api<AreaOptions>('/api/v1/reports/academic/options'),
};
