'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { Bell, Mail } from 'lucide-react';
import { getMyNotifications, markNotificationRead } from '@/lib/student-portal-api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeading } from '@/components/page-heading';

function typeColor(t: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (t) {
    case 'FEES':
      return 'destructive';
    case 'RESULT':
      return 'default';
    case 'ACADEMIC':
    case 'SCHEDULE':
      return 'secondary';
    default:
      return 'outline';
  }
}

export default function StudentNotificationsPage() {
  const qc = useQueryClient();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['my-notifications'],
    queryFn: getMyNotifications,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['my-notifications'] }),
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Notifications"
        description={isLoading ? 'Loading...' : `${data?.unread ?? 0} unread · ${data?.notifications.length ?? 0} total`}
        backHref="/student"
        backLabel="Dashboard"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" /> Notifications
          </CardTitle>
          <CardDescription>Announcements, academic alerts and fee notices.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {isLoading ? (
            [...Array(4)].map((_, i) => <Skeleton key={i} className="h-16" />)
          ) : isError ? (
            <p className="text-sm text-destructive">Failed to load notifications. {(error as Error).message}</p>
          ) : (data?.notifications.length ?? 0) === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Mail className="h-4 w-4" /> No notifications yet.
            </p>
          ) : (
            data?.notifications.map((n) => {
              const unread = !n.readAt;
              const body = (
                <div
                  className={`flex items-start gap-3 rounded-lg border p-4 transition-colors ${
                    unread ? 'bg-accent/40' : 'bg-background'
                  } ${n.link ? 'cursor-pointer hover:bg-accent' : ''}`}
                >
                  <div
                    className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${
                      unread ? 'bg-primary' : 'bg-muted-foreground/30'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`text-sm font-semibold ${unread ? '' : 'text-muted-foreground'}`}>{n.title}</p>
                      <Badge variant={typeColor(n.type)} className="text-[10px]">
                        {n.type}
                      </Badge>
                    </div>
                    {n.message && <p className="mt-1 text-sm text-muted-foreground">{n.message}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {new Date(n.createdAt).toLocaleString()}
                      {n.link && ' · Read more'}
                    </p>
                  </div>
                  {unread && (
                    <button
                      className="text-xs font-medium text-primary hover:underline"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        markRead.mutate(n.id);
                      }}
                    >
                      Mark read
                    </button>
                  )}
                </div>
              );
              if (n.link) {
                return (
                  <Link key={n.id} href={n.link} onClick={() => !n.readAt && markRead.mutate(n.id)}>
                    {body}
                  </Link>
                );
              }
              return <div key={n.id}>{body}</div>;
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}