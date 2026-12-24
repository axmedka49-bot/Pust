'use client';

import { Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Permission } from '@university-erp/shared';
import {
  clearancePolicies,
  createClearanceException,
  listClearance,
  listClearanceExceptions,
  revokeClearanceException,
  updateClearancePolicy,
  type ClearanceExceptionKind,
  type ClearancePurpose,
  type ClearanceStatus,
} from '@/lib/finance-api';
import { listStudents } from '@/lib/students-api';
import { listInvoices, type Invoice } from '@/lib/finance-api';
import { PayForm } from './pay-form';
import { Pager, usePaged, useServerPaging } from './pager';
import { StudentFilters, NO_FILTER, filterParams, type StudentFilter } from './student-filters';
import { useAuth } from '@/lib/auth-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TableRow, TableCell } from '@/components/ui/table';
import { CardShell, TableShell, fmt, selectCls } from './shared';
import { CLEARANCE_LABEL, ClearanceBadge, PURPOSE_LABEL } from './clearance-badge';

const PURPOSES = Object.keys(PURPOSE_LABEL) as ClearancePurpose[];
const STATUSES = Object.keys(CLEARANCE_LABEL) as ClearanceStatus[];
const KIND_LABEL: Record<ClearanceExceptionKind, string> = {
  EXEMPTED: 'Exempted (approved fee exemption)',
  SPONSORED: 'Sponsored (a sponsor pays)',
  UNDER_REVIEW: 'Under review (payment being verified)',
};

function useCanManage() {
  return (useAuth().user?.permissions ?? []).includes(Permission.MANAGE_CLEARANCE);
}

export function ClearanceTab() {
  return (
    <Tabs defaultValue="status">
      <TabsList>
        <TabsTrigger value="status">Student status</TabsTrigger>
        <TabsTrigger value="exceptions">Exemptions & sponsors</TabsTrigger>
        <TabsTrigger value="rules">Rules</TabsTrigger>
      </TabsList>
      <TabsContent value="status"><StatusPart /></TabsContent>
      <TabsContent value="exceptions"><ExceptionsPart /></TabsContent>
      <TabsContent value="rules"><RulesPart /></TabsContent>
    </Tabs>
  );
}

/** Who is cleared for what, worked out from invoices, payments, exemptions and sponsors. */
function StatusPart() {
  const [purpose, setPurpose] = useState<ClearancePurpose>('REGISTRATION');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [who, setWho] = useState<StudentFilter>(NO_FILTER);
  const paging = useServerPaging('students', [purpose, status, search, who]);
  const [paying, setPaying] = useState<string | null>(null);
  const mayPay = (useAuth().user?.permissions ?? []).includes(Permission.RECORD_PAYMENTS);

  const list = useQuery({
    queryKey: ['finance-clearance', purpose, status, search, paging.page, paging.pageSize, who],
    queryFn: () => listClearance({ purpose, status: status || undefined, search: search || undefined, ...filterParams(who), page: paging.page, limit: paging.pageSize }),
  });
  const counts = list.data?.meta.counts ?? {};
  const meta = list.data?.meta;

  return (
    <CardShell
      title="Financial clearance"
      description="A student is cleared as soon as what they owe falls within the allowed balance, so recording a payment clears them automatically. Use Take payment on a row to pay without leaving this page."
      icon={<ShieldCheck className="h-5 w-5" />}
      filters={
        <>
          <StudentFilters value={who} onChange={setWho} />
          <select value={purpose} onChange={(e) => setPurpose(e.target.value as ClearancePurpose)} className={selectCls}>
            {PURPOSES.map((p) => <option key={p} value={p}>{PURPOSE_LABEL[p]}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{CLEARANCE_LABEL[s]} ({counts[s] ?? 0})</option>)}
          </select>
          <Input placeholder="Search name or ID…" value={search} onChange={(e) => setSearch(e.target.value)} className="order-first w-auto min-w-56 flex-1" />
        </>
      }
    >
      <div className="overflow-x-auto">
        <TableShell
          loading={list.isLoading}
          error={list.error as Error}
          headers={['Student', 'Program / batch', 'Invoiced', 'Paid', 'Balance', 'Status', ''] as never}
        >
          {(list.data?.data ?? []).map((r) => (
            <Fragment key={r.id}>
            <TableRow>
              <TableCell>
                <div className="text-sm font-medium">{r.name}</div>
                <div className="font-mono text-xs text-muted-foreground">{r.studentId}</div>
              </TableCell>
              <TableCell className="text-sm">{r.program ?? '—'}{r.batch ? ` / ${r.batch}` : ''}</TableCell>
              <TableCell className="text-sm">{fmt(r.billed)}</TableCell>
              <TableCell className="text-sm">{fmt(r.paid)}</TableCell>
              <TableCell className={`text-sm font-medium ${r.balance > 0 ? 'text-destructive' : ''}`}>{fmt(r.balance)}</TableCell>
              <TableCell>
                <ClearanceBadge status={r.status} />
                {r.blocked ? <div className="text-xs text-destructive">Blocked</div> : null}
                {r.note ? <div className="max-w-56 truncate text-xs text-muted-foreground" title={r.note}>{r.note}</div> : null}
              </TableCell>
              <TableCell className="text-right">
                {mayPay && r.balance > 0 ? (
                  <Button variant="outline" size="sm" onClick={() => setPaying(paying === r.id ? null : r.id)}>
                    {paying === r.id ? 'Close' : 'Take payment'}
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
            {paying === r.id ? (
              <TableRow>
                <TableCell colSpan={7} className="bg-muted/40">
                  <OpenInvoices studentProfileId={r.id} />
                </TableCell>
              </TableRow>
            ) : null}
            </Fragment>
          ))}
        </TableShell>
      </div>
      <Pager {...paging.pagerProps(meta?.total ?? 0)} />
    </CardShell>
  );
}

/** Exemptions, sponsorships and holds. They are ended, never deleted. */
function ExceptionsPart() {
  const qc = useQueryClient();
  const canManage = useCanManage();
  const [studentId, setStudentId] = useState('');
  const [kind, setKind] = useState<ClearanceExceptionKind>('SPONSORED');
  const [sponsor, setSponsor] = useState('');
  const [reason, setReason] = useState('');
  const [until, setUntil] = useState('');
  const [purposes, setPurposes] = useState<ClearancePurpose[]>([]);
  const [showEnded, setShowEnded] = useState(false);

  const students = useQuery({
    queryKey: ['finance-invoice-students'],
    queryFn: () => listStudents({ limit: 1000 }).then((r) => r.data),
  });
  const list = useQuery({ queryKey: ['finance-clearance-exceptions'], queryFn: () => listClearanceExceptions() });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['finance-clearance-exceptions'] });
    qc.invalidateQueries({ queryKey: ['finance-clearance'] });
  };
  const create = useMutation({
    mutationFn: () =>
      createClearanceException({
        studentProfileId: studentId,
        kind,
        sponsorName: kind === 'SPONSORED' ? sponsor : undefined,
        reason,
        purposes: purposes.length ? purposes : undefined,
        validUntil: until || undefined,
      }),
    onSuccess: () => {
      toast.success('Saved');
      setStudentId(''); setSponsor(''); setReason(''); setUntil(''); setPurposes([]);
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const revoke = useMutation({
    mutationFn: revokeClearanceException,
    onSuccess: () => { toast.success('Ended. The record is kept.'); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const all = (list.data ?? []).filter((e) => showEnded || (!e.revokedAt && (!e.validUntil || new Date(e.validUntil) > new Date())));
  const { rows, pager } = usePaged(all, 'entries');

  return (
    <div className="space-y-6">
      {canManage ? (
        <CardShell
          title="Add an exemption, sponsor or hold"
          description="A sponsored or exempted student is not treated as unpaid. A hold keeps a student uncleared while a payment is verified."
          icon={<ShieldCheck className="h-5 w-5" />}
        >
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Student</Label>
              <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className={selectCls}>
                <option value="">Select student…</option>
                {(students.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.user.firstName} {s.user.lastName} ({s.studentId})</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <select value={kind} onChange={(e) => setKind(e.target.value as ClearanceExceptionKind)} className={selectCls}>
                {(Object.keys(KIND_LABEL) as ClearanceExceptionKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
              </select>
            </div>
            {kind === 'SPONSORED' ? (
              <div className="space-y-1.5">
                <Label>Sponsor</Label>
                <Input placeholder="Who pays" value={sponsor} onChange={(e) => setSponsor(e.target.value)} />
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label>Until (optional)</Label>
              <Input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
            </div>
          </div>
          <div className="mt-4 space-y-1.5">
            <Label>Applies to (none selected = everything)</Label>
            <div className="flex flex-wrap gap-4 text-sm">
              {PURPOSES.map((p) => (
                <label key={p} className="flex items-center gap-2">
                  <input type="checkbox" checked={purposes.includes(p)} onChange={(e) => setPurposes((c) => (e.target.checked ? [...c, p] : c.filter((x) => x !== p)))} />
                  {PURPOSE_LABEL[p]}
                </label>
              ))}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Input placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} className="max-w-md" />
            <Button size="sm" onClick={() => create.mutate()} disabled={create.isPending || !studentId || reason.trim().length < 3 || (kind === 'SPONSORED' && !sponsor.trim())}>
              {create.isPending ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </CardShell>
      ) : null}

      <CardShell
        title="Exemptions, sponsors and holds"
        action={
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showEnded} onChange={(e) => setShowEnded(e.target.checked)} /> Show ended
          </label>
        }
      >
        <div className="overflow-x-auto">
          <TableShell loading={list.isLoading} error={list.error as Error} headers={['Student', 'Type', 'Reason', 'Applies to', 'Until', ''] as never}>
            {rows.map((e) => (
              <Fragment key={e.id}>
                <TableRow className={e.revokedAt ? 'opacity-60' : undefined}>
                  <TableCell>
                    <div className="text-sm font-medium">{e.studentProfile.user.firstName} {e.studentProfile.user.lastName}</div>
                    <div className="font-mono text-xs text-muted-foreground">{e.studentProfile.studentId}</div>
                  </TableCell>
                  <TableCell className="text-sm">
                    {CLEARANCE_LABEL[e.kind]}
                    {e.sponsorName ? <div className="text-xs text-muted-foreground">{e.sponsorName}</div> : null}
                  </TableCell>
                  <TableCell className="max-w-64 text-sm">{e.reason}</TableCell>
                  <TableCell className="text-sm">{e.purposes.length ? e.purposes.map((p) => PURPOSE_LABEL[p]).join(', ') : 'Everything'}</TableCell>
                  <TableCell className="text-sm">{e.revokedAt ? `Ended ${new Date(e.revokedAt).toLocaleDateString()}` : e.validUntil ? new Date(e.validUntil).toLocaleDateString() : 'No end date'}</TableCell>
                  <TableCell className="text-right">
                    {canManage && !e.revokedAt ? (
                      <Button variant="ghost" size="sm" onClick={() => revoke.mutate(e.id)} disabled={revoke.isPending}>End</Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              </Fragment>
            ))}
          </TableShell>
        </div>
        <Pager {...pager} />
      </CardShell>
    </div>
  );
}

/** What each purpose asks of a student. Registration, results and graduation are enforced; examinations are for staff to check. */
function RulesPart() {
  const qc = useQueryClient();
  const canManage = useCanManage();
  const policies = useQuery({ queryKey: ['finance-clearance-policies'], queryFn: clearancePolicies });
  const save = useMutation({
    mutationFn: ({ purpose, data }: { purpose: ClearancePurpose; data: { required?: boolean; allowedBalance?: number; overdueOnly?: boolean; minPaidPercent?: number } }) =>
      updateClearancePolicy(purpose, data),
    onSuccess: () => {
      toast.success('Rule saved');
      qc.invalidateQueries({ queryKey: ['finance-clearance-policies'] });
      qc.invalidateQueries({ queryKey: ['finance-clearance'] });
      qc.invalidateQueries({ queryKey: ['registration-candidates'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const WHERE: Record<ClearancePurpose, string> = {
    REGISTRATION: 'Blocks semester registration (staff can waive it with a reason).',
    EXAMINATION: 'Shows who may sit examinations. Exam staff check this list; nothing is blocked automatically.',
    RESULTS: 'Holds back results in two steps: marks entered during the semester (mid-term, assignments) open once the student has paid the share set below, and final results and the transcript open only when the balance is paid.',
    ATTENDANCE: 'Stops lecturers recording attendance for students who have not paid. Set a share below, or leave 0 to stop only students who have paid nothing at all.',
    GRADUATION: 'Blocks confirming a graduation unless a reason is recorded.',
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {(policies.data ?? []).map((p) => (
        <CardShell key={p.purpose} title={PURPOSE_LABEL[p.purpose]} description={WHERE[p.purpose]} icon={<ShieldCheck className="h-5 w-5" />}>
          <div className="space-y-4">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" disabled={!canManage || save.isPending} checked={p.required} onChange={(e) => save.mutate({ purpose: p.purpose, data: { required: e.target.checked } })} />
              Clearance is required
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" disabled={!canManage || save.isPending} checked={p.overdueOnly} onChange={(e) => save.mutate({ purpose: p.purpose, data: { overdueOnly: e.target.checked } })} />
              Count only invoices already past their due date
            </label>
            {p.purpose === 'RESULTS' || p.purpose === 'ATTENDANCE' ? (
              <PercentInput
                label={p.purpose === 'RESULTS' ? 'Share of fees to pay before interim marks open (%)' : 'Share of fees to pay before attendance is recorded (%)'}
                hint={p.purpose === 'RESULTS' ? 'e.g. 50 for half the semester tuition; 0 shows interim marks to everyone.' : '0 = stop only students who have paid nothing.'}
                value={p.minPaidPercent ?? 0}
                disabled={!canManage || save.isPending}
                onSave={(v) => save.mutate({ purpose: p.purpose, data: { minPaidPercent: v } })}
              />
            ) : null}
            {p.purpose !== 'ATTENDANCE' ? (
            <BalanceInput value={p.allowedBalance} disabled={!canManage || save.isPending} onSave={(v) => save.mutate({ purpose: p.purpose, data: { allowedBalance: v } })} />
            ) : null}
          </div>
        </CardShell>
      ))}
    </div>
  );
}

function PercentInput({ label, hint, value, disabled, onSave }: { label: string; hint: string; value: number; disabled: boolean; onSave: (v: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <Input type="number" min="0" max="100" className="w-28" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={disabled} />
        <Button size="sm" variant="outline" disabled={disabled || Number(draft) === value || draft === '' || Number(draft) > 100} onClick={() => onSave(Number(draft))}>Save</Button>
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function BalanceInput({ value, disabled, onSave }: { value: number; disabled: boolean; onSave: (v: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  return (
    <div className="flex items-end gap-2">
      <div className="space-y-1">
        <Label>Balance still allowed</Label>
        <Input type="number" min="0" className="w-36" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={disabled} />
      </div>
      <Button size="sm" variant="outline" disabled={disabled || Number(draft) === value || draft === ''} onClick={() => onSave(Number(draft))}>Save</Button>
    </div>
  );
}

/** The student's unpaid invoices, each with a payment form. Paying them clears the student. */
function OpenInvoices({ studentProfileId }: { studentProfileId: string }) {
  const q = useQuery({
    queryKey: ['finance-invoices', 'open', studentProfileId],
    queryFn: () => listInvoices({ studentProfileId, limit: 100 }),
  });
  const open = (q.data?.data ?? []).filter((i: Invoice) => i.status !== 'PAID' && i.status !== 'CANCELLED' && i.amount - i.paidAmount > 0);
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading invoices…</p>;
  if (!open.length) return <p className="text-sm text-muted-foreground">No unpaid invoices.</p>;
  return (
    <div className="space-y-3">
      {open.map((i: Invoice) => (
        <div key={i.id} className="rounded-md border bg-background p-3">
          <div className="mb-1 text-sm font-medium">
            {i.item} <span className="font-mono text-xs text-muted-foreground">{i.number}</span>
            {i.dueDate ? <span className="ml-2 text-xs text-muted-foreground">due {new Date(i.dueDate).toLocaleDateString()}</span> : null}
          </div>
          <PayForm inv={i} />
        </div>
      ))}
    </div>
  );
}
