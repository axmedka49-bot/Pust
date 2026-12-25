'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { SidebarContent } from '@/components/app-sidebar';
import { AppTopbar } from '@/components/app-topbar';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'erp_sidebar_collapsed';

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);

  // Someone still on a starting password is sent to choose their own before anything else.
  const router = useRouter();
  const mustChange = Boolean(useAuth().user?.mustChangePassword);
  useEffect(() => {
    if (mustChange) router.replace('/change-password');
  }, [mustChange, router]);

  useEffect(() => setCollapsed(localStorage.getItem(STORAGE_KEY) === '1'), []);
  const toggle = () =>
    setCollapsed((current) => {
      localStorage.setItem(STORAGE_KEY, current ? '0' : '1');
      return !current;
    });

  if (mustChange) return null;

  return (
    <div className="min-h-screen bg-muted/40">
      <aside className={cn('fixed inset-y-0 left-0 z-40 hidden border-r lg:block', collapsed ? 'w-16' : 'w-64')}>
        <SidebarContent collapsed={collapsed} onToggle={toggle} />
      </aside>

      <Dialog open={drawer} onOpenChange={setDrawer}>
        <DialogContent className="left-0 top-0 block h-full w-72 max-w-[85vw] translate-x-0 translate-y-0 p-0 sm:rounded-none">
          <DialogTitle className="sr-only">Navigation</DialogTitle>
          <DialogDescription className="sr-only">Main navigation menu</DialogDescription>
          <SidebarContent collapsed={false} onNavigate={() => setDrawer(false)} />
        </DialogContent>
      </Dialog>

      <div className={cn('flex min-h-screen min-w-0 flex-col', collapsed ? 'lg:pl-16' : 'lg:pl-64')}>
        <AppTopbar onMenu={() => setDrawer(true)} />
        <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
