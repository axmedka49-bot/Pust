'use client';

const AUTH_COOKIE = 'erp_authed';

export function setAuthedCookie() {
  document.cookie = `${AUTH_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 7}; samesite=lax`;
}

export function clearAuthedCookie() {
  document.cookie = `${AUTH_COOKIE}=; path=/; max-age=0`;
}