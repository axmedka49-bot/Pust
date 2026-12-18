'use client';

import { currencySymbol } from '@/lib/currency';
import { useQuery } from '@tanstack/react-query';
import { Download, Receipt, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { getMyFees, downloadMyPaymentReceipt } from '@/lib/student-portal-api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';

function statusVariant(s: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (s) {
    case 'PAID':
      return 'default';
    case 'PARTIALLY_PAID':
      return 'secondary';
    case 'OVERDUE':
      return 'destructive';
    case 'PENDING':
      return 'outline';
    default:
      return 'secondary';
  }
}

const fmt = (n: number) => `${currencySymbol()}${n.toFixed(2)}`;

export default function StudentFeesPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['my-fees'],
    queryFn: getMyFees,
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Fees"
        description="Your invoices and what you still owe. The finance office records payments: visit or contact them to settle a bill."
        backHref="/student"
        backLabel="Dashboard"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-6">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Receipt className="h-4 w-4" /> Total invoiced
            </p>
            <p className="mt-2 text-2xl font-semibold">{data ? fmt(data.totalBilled) : '—'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Wallet className="h-4 w-4" /> Paid
            </p>
            <p className="mt-2 text-2xl font-semibold text-emerald-600">{data ? fmt(data.totalPaid) : '—'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-muted-foreground">Still to pay</p>
            <p className="mt-2 text-2xl font-semibold text-destructive">{data ? fmt(data.totalDue) : '—'}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5" /> Invoices
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-6">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : isError ? (
            <p className="p-6 text-sm text-destructive">Failed to load fees. {(error as Error).message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.invoices.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>
                      <span className="font-medium">{i.item}</span>
                      {i.description && <div className="text-xs text-muted-foreground">{i.description}</div>}
                      {i.installments?.length ? (
                        <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                          {i.installments.map((p, n) => {
                            const before = i.installments!.slice(0, n).reduce((s, x) => s + x.amount, 0);
                            const done = i.paidAmount - before >= p.amount - 0.004;
                            const late = !done && new Date(p.dueDate) < new Date();
                            return (
                              <li key={p.seq} className={done ? 'text-emerald-600' : late ? 'text-destructive' : undefined}>
                                {p.seq}. {fmt(p.amount)} due {new Date(p.dueDate).toLocaleDateString()} · {done ? 'paid' : late ? 'overdue' : 'upcoming'}
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                    </TableCell>
                    <TableCell>{fmt(i.amount)}</TableCell>
                    <TableCell>{fmt(i.paidAmount)}</TableCell>
                    <TableCell>{i.dueDate ? new Date(i.dueDate).toLocaleDateString() : '—'}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(i.status)}>{i.status.replace('_', ' ')}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="h-5 w-5" /> Payment Receipts
          </CardTitle>
          <CardDescription>Download PDF receipts for your recorded payments.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-6">
              {[...Array(2)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : isError ? (
            <p className="p-6 text-sm text-destructive">Failed to load payments. {(error as Error).message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead>Paid at</TableHead>
                  <TableHead className="text-right">Receipt</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.invoices.flatMap((inv) =>
                  inv.payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="text-sm">{inv.item}</TableCell>
                      <TableCell className="text-sm">{fmt(p.amount)}</TableCell>
                      <TableCell className="text-sm">{p.method.replace('_', ' ')}</TableCell>
                      <TableCell className="text-sm font-mono">{p.ref ?? '—'}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(p.paidAt).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            downloadMyPaymentReceipt(p.id).catch((e: Error) =>
                              toast.error(e.message || 'Failed to download receipt'),
                            )
                          }
                        >
                          <Download className="mr-1 h-4 w-4" /> Download
                        </Button>
                      </TableCell>
                    </TableRow>
                  )),
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
