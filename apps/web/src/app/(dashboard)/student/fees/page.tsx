'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Receipt, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { getMyFees, payInvoice, downloadMyPaymentReceipt, type Invoice } from '@/lib/student-portal-api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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

const fmt = (n: number) => `$${n.toFixed(2)}`;

const PAYMENT_METHODS = [
  { value: 'MOBILE_MONEY', label: 'Mobile Money' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CARD', label: 'Card' },
];

export default function StudentFeesPage() {
  const qc = useQueryClient();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['my-fees'],
    queryFn: getMyFees,
  });

  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('MOBILE_MONEY');
  const [ref, setRef] = useState('');

  const openPayDialog = (invoice: Invoice) => {
    const outstanding = Math.max(invoice.amount - invoice.paidAmount, 0);
    setPayingInvoice(invoice);
    setAmount(outstanding.toFixed(2));
    setMethod('MOBILE_MONEY');
    setRef('');
  };

  const closePayDialog = () => setPayingInvoice(null);

  const pay = useMutation({
    mutationFn: () => {
      if (!payingInvoice) throw new Error('No invoice selected');
      return payInvoice(payingInvoice.id, {
        amount: Number(amount),
        method,
        ref: ref || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Payment recorded successfully');
      qc.invalidateQueries({ queryKey: ['my-fees'] });
      closePayDialog();
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to record payment');
    },
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Fees"
        description="Invoices, payments and your outstanding balance."
        backHref="/student"
        backLabel="Dashboard"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-6">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Receipt className="h-4 w-4" /> Total billed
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
            <p className="text-sm text-muted-foreground">Outstanding</p>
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
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.invoices.map((i) => {
                  const payable = i.status !== 'PAID' && i.status !== 'CANCELLED';
                  return (
                    <TableRow key={i.id}>
                      <TableCell>
                        <span className="font-medium">{i.item}</span>
                        {i.description && <div className="text-xs text-muted-foreground">{i.description}</div>}
                      </TableCell>
                      <TableCell>{fmt(i.amount)}</TableCell>
                      <TableCell>{fmt(i.paidAmount)}</TableCell>
                      <TableCell>{i.dueDate ? new Date(i.dueDate).toLocaleDateString() : '—'}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(i.status)}>{i.status.replace('_', ' ')}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {payable ? (
                          <Button size="sm" onClick={() => openPayDialog(i)}>
                            Pay
                          </Button>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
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

      <Dialog open={Boolean(payingInvoice)} onOpenChange={(open) => !open && closePayDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pay invoice</DialogTitle>
          </DialogHeader>
          {payingInvoice ? (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium">{payingInvoice.item}</p>
                <p className="text-xs text-muted-foreground">
                  Outstanding: {fmt(Math.max(payingInvoice.amount - payingInvoice.paidAmount, 0))}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-amount">Amount</Label>
                <Input
                  id="pay-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-method">Payment method</Label>
                <select
                  id="pay-method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pay-ref">Reference (optional)</Label>
                <Input
                  id="pay-ref"
                  placeholder="Transaction reference"
                  value={ref}
                  onChange={(e) => setRef(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={closePayDialog} disabled={pay.isPending}>
                  Cancel
                </Button>
                <Button
                  onClick={() => pay.mutate()}
                  disabled={pay.isPending || !amount || Number(amount) <= 0}
                >
                  {pay.isPending ? 'Submitting…' : 'Submit payment'}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
