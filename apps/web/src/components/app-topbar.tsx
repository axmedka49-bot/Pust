'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Bell, Building2, ChevronRight, LogOut, Menu, User as UserIcon } from 'lucide-react';
import { Permission } from '@university-erp/shared';
import { useAuth } from '@/lib/auth-context';
import { formatDate, listEntity } from '@/lib/academics';
import { useNavigation } from '@/components/app-sidebar';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

/** Academic staff see upcoming calendar events; students go to their notifications. */
function Notifications() {
  const { user } = useAuth();
  const academic = Boolean(user?.permissions.includes(Permission.MANAGE_ACADEMIC));
  const events = useQuery({
    queryKey: ['academics', 'calendar-events', 'upcoming'],
    queryFn: () => listEntity('calendar-events', { sort: 'startDate', order: 'asc' }),
    enabled: academic,
  });

  if (!academic) {
    if (!user?.roles.includes('STUDENT')) return null;
    return (
      <Button variant="ghost" size="icon" asChild>
        <Link href="/student/notifications" aria-label="Notifications">
          <Bell />
        </Link>
      </Button>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = (events.data?.data ?? []).filter((e) => String(e.endDate).slice(0, 10) >= today).slice(0, 5);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications (${upcoming.length})`}>
          <Bell />
          {upcoming.length > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>Upcoming academic events</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {upcoming.length === 0 && (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            {events.isError ? 'Could not load events.' : 'Nothing coming up.'}
          </p>
        )}
        {upcoming.map((e) => (
          <DropdownMenuItem key={e.id} asChild>
            <Link href="/academics/calendar-events" className="flex justify-between gap-3">
              <span className="truncate">{e.title}</span>
              <span className="shrink-0 text-muted-foreground">{formatDate(e.startDate)}</span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppTopbar({ onMenu }: { onMenu: () => void }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const { trail } = useNavigation();
  const initials = [user?.firstName, user?.lastName].filter(Boolean).map((s) => s?.[0]).join('') || '?';

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-card px-3 md:px-6">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenu} aria-label="Open menu">
        <Menu />
      </Button>
      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex items-center gap-1 truncate text-sm text-muted-foreground">
          {trail.map((crumb, i) => (
            <li key={`${crumb.title}-${i}`} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="h-3 w-3" aria-hidden />}
              {crumb.href && i < trail.length - 1 ? (
                <Link href={crumb.href} className="hover:text-foreground">
                  {crumb.title}
                </Link>
              ) : (
                <span className={i === trail.length - 1 ? 'font-medium text-foreground' : undefined}>
                  {crumb.title}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <div className="ml-auto flex items-center gap-1">
        <Notifications />
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="gap-2 px-2" aria-label="Account menu">
              <Avatar>
                <AvatarFallback className="bg-primary text-primary-foreground">{initials}</AvatarFallback>
              </Avatar>
              <span className="hidden text-sm font-medium md:inline">
                {user?.firstName} {user?.lastName}
              </span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push('/profile')}>
              <UserIcon /> Profile
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push('/settings')}>
              <Building2 /> Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                logout();
                router.push('/login');
              }}
              className="text-destructive focus:text-destructive"
            >
              <LogOut /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
