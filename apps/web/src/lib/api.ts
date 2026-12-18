import { LoginResponse, RefreshResponse } from '@university-erp/shared';

const ACCESS_KEY = 'erp_access';
const REFRESH_KEY = 'erp_refresh';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  /** Public endpoints do not attach an Authorization header. */
  isPublic?: boolean;
  /** Allow a single silent token-refresh retry on 401. */
  allowRefresh?: boolean;
}

/** Lightweight typed fetch client with Bearer auth + refresh retry. */
export async function api<T = unknown>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, isPublic = false, allowRefresh = true } = options;

  const headers: Record<string, string> = {};
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  const token = getAccessToken();
  if (!isPublic && token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    credentials: 'include',
    body:
      body === undefined
        ? undefined
        : isForm
          ? (body as FormData)
          : JSON.stringify(body),
  });

  if (res.status === 401 && !isPublic && allowRefresh && (await tryRefresh())) {
    return api<T>(path, { ...options, allowRefresh: false });
  }

  const text = await res.text();
  const data = text ? safeParse(text) : undefined;

  if (!res.ok) {
    const message =
      (data as { message?: string })?.message ??
      `Request failed (${res.status})`;
    throw new ApiError(res.status, message, data);
  }

  return data as T;
}

/** Loads a file from an authenticated endpoint as a temporary URL, for showing or printing it before saving. */
export async function fetchFileUrl(path: string, allowRefresh = true): Promise<string> {
  const token = getAccessToken();
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
  });
  if (res.status === 401 && allowRefresh && (await tryRefresh())) return fetchFileUrl(path, false);
  if (!res.ok) throw new ApiError(res.status, `Could not load the file (${res.status})`, undefined);
  return URL.createObjectURL(await res.blob());
}

/** Saves a file from an authenticated endpoint. */
export async function download(path: string, filename: string, allowRefresh = true): Promise<void> {
  const token = getAccessToken();
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
  });
  if (res.status === 401 && allowRefresh && (await tryRefresh())) return download(path, filename, false);
  if (!res.ok) throw new ApiError(res.status, `Download failed (${res.status})`, undefined);
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function tryRefresh(): Promise<boolean> {
  const refresh = getRefreshToken();
  if (!refresh) return false;
  try {
    const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh }),
    });
    if (!res.ok) {
      clearTokens();
      return false;
    }
    const data = (await res.json()) as RefreshResponse;
    setTokens(data.accessToken, data.refreshToken);
    return true;
  } catch {
    clearTokens();
    return false;
  }
}

export function getAccessToken(): string | null {
  return typeof localStorage !== 'undefined' ? localStorage.getItem(ACCESS_KEY) : null;
}
export function getRefreshToken(): string | null {
  return typeof localStorage !== 'undefined' ? localStorage.getItem(REFRESH_KEY) : null;
}

export function setTokens(access: string, refresh: string) {
  localStorage.setItem(ACCESS_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  const data = await api<LoginResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: { email, password },
    isPublic: true,
    allowRefresh: false,
  });
  setTokens(data.accessToken, data.refreshToken);
  return data;
}