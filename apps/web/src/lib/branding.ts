import { API_URL, api } from './api';

export interface Branding {
  universityName: string;
  shortName: string;
  systemTitle: string;
  primaryColor: string;
  currencySymbol: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  /** Path on the API, or null when no logo has been uploaded. */
  logoUrl: string | null;
  /** Path on the API, or null to use the built-in icon. */
  faviconUrl: string | null;
}

export const DEFAULT_BRANDING: Branding = {
  universityName: 'PUST University',
  shortName: 'PUST',
  systemTitle: 'University ERP',
  primaryColor: '#1450d2',
  currencySymbol: '$',
  address: null,
  phone: null,
  email: null,
  website: null,
  logoUrl: null,
  faviconUrl: null,
};

const CACHE_KEY = 'erp_branding';

export const fetchBranding = () => api<Branding>('/api/v1/settings/branding', { isPublic: true });
export const logoSrc = (b: Pick<Branding, 'logoUrl'>) => (b.logoUrl ? `${API_URL}${b.logoUrl}` : null);
export const faviconSrc = (b: Pick<Branding, 'faviconUrl'>) => (b.faviconUrl ? `${API_URL}${b.faviconUrl}` : null);

/** Points the browser tab icon at the uploaded favicon, or back at the built-in one. */
export function applyFavicon(href: string | null) {
  if (typeof document === 'undefined') return;
  const target = href ?? '/icon.svg';
  const links = document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]');
  if (links.length) links.forEach((l) => { l.href = target; l.removeAttribute('type'); });
  else {
    const l = document.createElement('link');
    l.rel = 'icon';
    l.href = target;
    document.head.appendChild(l);
  }
}

/** The last branding seen, so the colour is right from the first paint. */
export function cachedBranding(): Branding | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? { ...DEFAULT_BRANDING, ...JSON.parse(raw) } : undefined;
  } catch {
    return undefined;
  }
}
export function cacheBranding(b: Branding) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(b));
  } catch {
    /* storage may be unavailable; the colour then loads with the page */
  }
}

// ---- Colour ----

export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = parseInt(m ? m[1] : DEFAULT_BRANDING.primaryColor.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }
  return { h, s: Math.round(s * 100), l: Math.round(l * 100) };
}

/** Black or white text, whichever reads better on the colour. */
function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return lum > 0.4 ? '222 47% 11%' : '0 0% 100%';
}

/** CSS that recolours the interface from one brand colour, for light and dark mode. */
export function themeCss(hex: string): string {
  const { h, s, l } = hexToHsl(hex);
  const sat = Math.max(s, 25);
  const light = Math.min(Math.max(l, 25), 55);
  const dark = Math.max(l, 60);
  const fg = textOn(hex);
  return (
    `:root{--primary:${h} ${sat}% ${light}%;--primary-foreground:${fg};--ring:${h} ${sat}% ${light}%;` +
    `--accent:${h} ${Math.min(sat, 95)}% 95%;--accent-foreground:${h} ${sat}% ${Math.max(light - 7, 18)}%}` +
    `.dark{--primary:${h} ${Math.max(sat, 60)}% ${dark}%;--primary-foreground:${fg};--ring:${h} ${Math.max(sat, 60)}% ${dark}%;` +
    `--accent:${h} 50% 18%;--accent-foreground:${h} 95% 82%}`
  );
}

/** Puts the brand colour on the page. Safe to call repeatedly, for example while previewing. */
export function applyTheme(hex: string) {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('brand-theme') as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = 'brand-theme';
    document.head.appendChild(el);
  }
  el.textContent = themeCss(hex);
}
