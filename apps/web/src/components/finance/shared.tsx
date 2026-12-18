'use client';

import { currencySymbol } from '@/lib/currency';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { ReactNode } from 'react';

export const fmt = (n: number) => `${currencySymbol()}${n.toFixed(2)}`;

const STATUS_VARIANTS: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  PAID: 'default',
  ACTIVE: 'default',
  APPROVED: 'default',
  PROCESSED: 'default',
  PUBLISHED: 'default',
  PARTIALLY_PAID: 'secondary',
  INACTIVE: 'secondary',
  SCHOLARSHIP: 'secondary',
  PENDING: 'outline',
  DRAFT: 'outline',
  EXPIRED: 'outline',
  CANCELLED: 'outline',
  OVERDUE: 'destructive',
  REJECTED: 'destructive',
};

export function StatusBadge({ status }: { status: string }) {
  const variant = STATUS_VARIANTS[status] ?? 'secondary';
  return <Badge variant={variant}>{status.replace(/_/g, ' ')}</Badge>;
}

export function TitleCase(value?: string | null): string {
  if (!value) return '—';
  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function CardShell({
  title,
  description,
  icon,
  action,
  filters,
  children,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  /** One row of filters under the title. */
  filters?: ReactNode;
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
      <CardContent>
        {filters ? <div className="mb-4 flex flex-wrap items-center gap-2 [&>select]:w-auto [&>select]:min-w-0">{filters}</div> : null}
        {children}
      </CardContent>
    </Card>
  );
}

export function TableShell({
  loading,
  error,
  skeletonRows = 6,
  headers,
  children,
}: {
  loading: boolean;
  error?: Error | null;
  skeletonRows?: number;
  headers: ReactNode[];
  children: ReactNode;
}) {
  if (loading) {
    return (
      <div className="space-y-2 p-6">
        {Array.from({ length: skeletonRows }).map((_, i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    );
  }
  if (error) {
    return <p className="p-6 text-sm text-destructive">{error.message}</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>{headers.map((h, i) => <TableHead key={i}>{h}</TableHead>)}</TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  );
}

export function EmptyCell({ label = '—' }: { label?: string }) {
  return <TableCell className="text-muted-foreground">{label}</TableCell>;
}

export const selectCls =
  'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';