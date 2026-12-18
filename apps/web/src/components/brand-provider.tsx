'use client';

import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_BRANDING, applyFavicon, applyTheme, cacheBranding, cachedBranding, fetchBranding, faviconSrc, type Branding } from '@/lib/branding';
import { setCurrencySymbol } from '@/lib/currency';

const BrandContext = createContext<Branding>(DEFAULT_BRANDING);
export const useBranding = () => useContext(BrandContext);

/** Loads the institution's name, logo and colour, and applies the colour to the whole interface. */
export function BrandProvider({ children }: { children: ReactNode }) {
  const { data } = useQuery({ queryKey: ['branding'], queryFn: fetchBranding, staleTime: 5 * 60_000, retry: 0 });
  const brand = data ?? DEFAULT_BRANDING;

  // Before the request returns, use what was seen last time so the colour does not flash.
  useEffect(() => {
    if (data) return;
    const seen = cachedBranding();
    if (seen) {
      applyTheme(seen.primaryColor);
      setCurrencySymbol(seen.currencySymbol);
    }
  }, [data]);

  useEffect(() => {
    if (!data) return;
    applyTheme(data.primaryColor);
    applyFavicon(faviconSrc(data));
    setCurrencySymbol(data.currencySymbol);
    cacheBranding(data);
  }, [data]);

  return <BrandContext.Provider value={brand}>{children}</BrandContext.Provider>;
}
