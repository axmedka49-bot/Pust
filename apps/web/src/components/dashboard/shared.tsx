'use client';

import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function Stat({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value?: string | number;
  sub?: string;
  tone?: string;
}) {
  return (
    <Card>
      <CardContent className="p-6">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          {icon} {label}
        </p>
        <p className={`mt-2 text-2xl font-semibold ${tone ?? ''}`}>{value ?? '—'}</p>
        {sub ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
      </CardContent>
    </Card>
  );
}

export function DashCard({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function BarList({ rows }: { rows: { label: string; value: number; max?: number; tone?: string }[] }) {
  const globalMax = Math.max(...rows.map((r) => r.max ?? r.value), 1);
  return (
    <div className="space-y-3">
      {rows.map((r) => {
        const max = r.max ?? globalMax;
        const pct = max > 0 ? Math.max(3, Math.round((r.value / max) * 100)) : 0;
        return (
          <div key={r.label}>
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="font-medium">{r.label}</span>
              <span className="text-muted-foreground">{r.value.toLocaleString()}</span>
            </div>
            <div className="h-2 w-full rounded-full bg-muted">
              <div
                className={`h-2 rounded-full ${r.tone ?? 'bg-primary'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DashLoading() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}
