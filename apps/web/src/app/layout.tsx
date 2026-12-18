import type { Metadata, Viewport } from 'next';
import { Providers } from '@/lib/providers';
import './globals.css';

/** The tab title follows the system name chosen in Settings; the default is used if the API is unreachable. */
export async function generateMetadata(): Promise<Metadata> {
  let title = 'University ERP';
  let icon = '/icon.svg';
  try {
    const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
    const res = await fetch(`${api}/api/v1/settings/branding`, { next: { revalidate: 60 } });
    if (res.ok) {
      const b = (await res.json()) as { systemTitle?: string; faviconUrl?: string | null };
      title = b.systemTitle || title;
      if (b.faviconUrl) icon = `${api}${b.faviconUrl}`;
    }
  } catch {
    /* keep the default */
  }
  return {
    title: { default: title, template: `%s | ${title}` },
    description: 'Enterprise resource planning platform for higher education institutions.',
    manifest: '/manifest.webmanifest',
    icons: { icon },
  };
}

export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}