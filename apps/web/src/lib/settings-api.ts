import { api } from './api';
import type { Branding } from './branding';

export interface SystemSettings {
  universityName: string;
  shortName: string;
  systemTitle: string;
  primaryColor: string;
  currencySymbol: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logoFile: string | null;
}

export type SettingsInput = Partial<Omit<SystemSettings, 'logoFile'>>;

export const getSettings = () => api<SystemSettings>('/api/v1/settings');
export const updateSettings = (data: SettingsInput) => api<SystemSettings>('/api/v1/settings', { method: 'PATCH', body: data });

export function uploadLogo(file: File) {
  const form = new FormData();
  form.append('file', file);
  return api<Branding>('/api/v1/settings/logo', { method: 'POST', body: form });
}
export const removeLogo = () => api<Branding>('/api/v1/settings/logo', { method: 'DELETE' });

export function uploadFavicon(file: File) {
  const form = new FormData();
  form.append('file', file);
  return api<Branding>('/api/v1/settings/favicon', { method: 'POST', body: form });
}
export const removeFavicon = () => api<Branding>('/api/v1/settings/favicon', { method: 'DELETE' });
