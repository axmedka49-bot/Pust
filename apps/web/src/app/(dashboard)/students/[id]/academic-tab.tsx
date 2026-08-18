'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, ArrowRightLeft, Undo2, Award } from 'lucide-react';
import {
  getStudent,
  createTransfer,
  updateTransfer,
  suspendStudent,
  revokeSuspension,
  graduateStudent,
} from '@/lib/students-api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

type TransferStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

function transferVariant(s: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (s) {
    case 'COMPLETED':
      return 'default';
    case 'PENDING':
      return 'secondary';
    case 'REJECTED':
      return 'destructive';
    default:
      return 'outline';
  }
}

export function AcademicTab({ studentId }: { studentId: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['student', studentId], queryFn: () => getStudent(studentId) });

  const [transferReason, setTransferReason] = useState('');
  const [suspendReason, setSuspendReason] = useState('');
  const [suspendDays, setSuspendDays] = useState('14');

  const invalidate = () => qc.invalidateQueries({ queryKey: ['student', studentId] });

  const requestTransfer = useMutation({
    mutationFn: () => createTransfer(studentId, { reason: transferReason }),
    onSuccess: () => {
      setTransferReason('');
      invalidate();
    },
  });

  const decideTransfer = useMutation({
    mutationFn: (payload: { id: string; status: TransferStatus }) =>
      updateTransfer(studentId, payload.id, { status: payload.status }),
    onSuccess: invalidate,
  });

  const suspend = useMutation({
    mutationFn: () =>
      suspendStudent(studentId, {
        reason: suspendReason,
        startDate: new Date().toISOString(),
        endDate: addDays(new Date().toISOString(), Number(suspendDays) || 14),
      }),
    onSuccess: () => {
      setSuspendReason('');
      invalidate();
    },
  });

  const revoke = useMutation({
    mutationFn: (susId: string) => revokeSuspension(studentId, susId),
    onSuccess: invalidate,
  });

  const graduate = useMutation({
    mutationFn: () => graduateStudent(studentId, {}),
    onSuccess: invalidate,
  });

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ArrowRightLeft className="h-4 w-4" /> Transfer
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="t-reason">Reason</Label>
              <Input id="t-reason" value={transferReason} onChange={(e) => setTransferReason(e.target.value)} />
            </div>
            <Button className="w-full" disabled={requestTransfer.isPending} onClick={() => requestTransfer.mutate()}>
              Request transfer
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Undo2 className="h-4 w-4" /> Suspend
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="s-reason">Reason</Label>
              <Input id="s-reason" value={suspendReason} onChange={(e) => setSuspendReason(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-days">Duration (days)</Label>
              <Input id="s-days" type="number" value={suspendDays} onChange={(e) => setSuspendDays(e.target.value)} />
            </div>
            <Button variant="destructive" className="w-full" disabled={suspend.isPending} onClick={() => suspend.mutate()}>
              Suspend
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <GraduationCap className="h-4 w-4" /> Graduation
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data?.graduation ? (
              <p className="text-sm text-muted-foreground">
                {data.graduation.degree ?? 'Degree'} · {data.graduation.classification ?? 'Pending classification'}
              </p>
            ) : (
              <Button className="w-full" variant="secondary" disabled={graduate.isPending} onClick={() => graduate.mutate()}>
                <Award /> Mark as graduated
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Transfers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!data?.transfers?.length ? (
              <p className="text-sm text-muted-foreground">No transfer requests.</p>
            ) : (
              data.transfers.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-md border p-3">
                  <div>
                    <p className="text-sm font-medium">{t.reason || 'Transfer request'}</p>
                    <p className="text-xs text-muted-foreground">{new Date(t.createdAt).toLocaleDateString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={transferVariant(t.status)}>{t.status}</Badge>
                    {t.status === 'PENDING' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => decideTransfer.mutate({ id: t.id, status: 'APPROVED' })}>
                          Approve
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => decideTransfer.mutate({ id: t.id, status: 'REJECTED' })}>
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Suspensions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!data?.suspensions?.length ? (
              <p className="text-sm text-muted-foreground">No suspensions.</p>
            ) : (
              data.suspensions.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-md border p-3">
                  <div>
                    <p className="text-sm font-medium">{s.reason}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(s.startDate).toLocaleDateString()} – {s.endDate ? new Date(s.endDate).toLocaleDateString() : 'Open'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={s.status === 'ACTIVE' ? 'destructive' : 'secondary'}>{s.status}</Badge>
                    {s.status === 'ACTIVE' && (
                      <Button size="sm" variant="outline" onClick={() => revoke.mutate(s.id)}>
                        Revoke
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

async function graduateCall(studentId: string) {
  const { graduateStudent } = await import('@/lib/students-api');
  return graduateStudent(studentId, {});
}

function addDays(iso: string, days: number): string {
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}