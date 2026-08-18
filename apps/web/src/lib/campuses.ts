import { api } from './api';

export interface Campus {
  id: string;
  name: string;
  shortName: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  _count: {
    users: number;
    studentProfiles: number;
    employees: number;
    feeStructures: number;
    admissionApplications: number;
  };
}

export interface CampusInput {
  name: string;
  shortName?: string;
  address?: string;
  phone?: string;
  email?: string;
}

export function listCampuses() {
  return api<Campus[]>('/api/v1/campuses');
}

export function getCampus(id: string) {
  return api<Campus>(`/api/v1/campuses/${id}`);
}

export function createCampus(data: CampusInput) {
  return api<Campus>('/api/v1/campuses', { method: 'POST', body: data });
}

export function updateCampus(id: string, data: Partial<CampusInput> & { active?: boolean }) {
  return api<Campus>(`/api/v1/campuses/${id}`, { method: 'PATCH', body: data });
}

export function deleteCampus(id: string) {
  return api<{ ok: boolean }>(`/api/v1/campuses/${id}`, { method: 'DELETE' });
}