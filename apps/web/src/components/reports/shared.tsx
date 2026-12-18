'use client';

import { currencySymbol } from '@/lib/currency';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { downloadReport, ReportFormat, ReportKind } from '@/lib/reports-api';
import { useState } from 'react';

export const fmt = (n: number) => `${currencySymbol()}${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export const num = (n: number) => n.toLocaleString();

export function TitleCase(value?: string | null): string {
  if (!value) return '—';
  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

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

export function Bar({ value, max, tone = 'bg-primary' }: { value: number; max: number; tone?: string }) {
  const pct = max > 0 ? Math.max(3, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-2 w-full rounded-full bg-muted">
      <div className={`h-2 rounded-full ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function CardShell({
  title,
  description,
  icon,
  action,
  children,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {icon}
          <span className="flex-1">{title}</span>
          {action}
        </CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function ReportLoading({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={`row-${i}`} className="h-64" />
      ))}
    </div>
  );
}

export function ReportError({ message }: { message?: string }) {
  return <p className="text-sm text-destructive">Failed to load report. {message}</p>;
}

function useExport(kind: ReportKind) {
  const [pending, setPending] = useState<ReportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (format: ReportFormat) => {
    setError(null);
    setPending(format);
    try {
      await downloadReport(kind, format);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(null);
    }
  };

  return { run, pending, error };
}

export function ExportButtons({ kind }: { kind: ReportKind }) {
  const { run, pending, error } = useExport(kind);
  const buttons: { format: ReportFormat; label: string; icon: ReactNode }[] = [
    { format: 'pdf', label: 'PDF', icon: <FileText className="h-4 w-4" /> },
    { format: 'xlsx', label: 'Excel', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { format: 'csv', label: 'CSV', icon: <Download className="h-4 w-4" /> },
  ];

  return (
    <div className="flex items-center gap-2">
      {buttons.map((b) => (
        <Button key={b.format} variant="outline" size="sm" disabled={pending === b.format} onClick={() => run(b.format)}>
          {b.icon} {pending === b.format ? '…' : b.label}
        </Button>
      ))}
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </div>
  );
}

export function Row({ k, v, tone }: { k: string; v: string | number; tone?: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border/50 pb-1 text-sm last:border-0">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className={`font-medium ${tone ?? ''}`}>{v}</dd>
    </div>
  );
}
