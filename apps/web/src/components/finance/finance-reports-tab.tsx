'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { aidReport, collectionsReport, outstandingReport, studentStatement, type CollectionGroup } from '@/lib/finance-api';
import { listStudents } from '@/lib/students-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TableRow, TableCell } from '@/components/ui/table';
import { CardShell, TableShell, fmt, selectCls } from './shared';
import { ReportsTab } from './reports-tab';
import { Pager, usePaged } from './pager';
import { NO_FILTER, StudentFilters, filterParams, type StudentFilter } from './student-filters';
import { CLEARANCE_LABEL } from './clearance-badge';

function downloadCsv(name: string, header: string[], rows: (string | number | null)[][]) {
  const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const text = [header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const date = (d: string | null) => (d ? new Date(d).toLocaleDateString() : '—');

export function FinanceReportsTab() {
  return (
    <Tabs defaultValue="outstanding">
      <TabsList>
        <TabsTrigger value="outstanding">Outstanding balances</TabsTrigger>
        <TabsTrigger value="collections">Collections</TabsTrigger>
        <TabsTrigger value="aid">Aid & sponsors</TabsTrigger>
        <TabsTrigger value="statement">Student statement</TabsTrigger>
        <TabsTrigger value="overview">Overview</TabsTrigger>
      </TabsList>
      <TabsContent value="outstanding"><Outstanding /></TabsContent>
      <TabsContent value="collections"><Collections /></TabsContent>
      <TabsContent value="aid"><Aid /></TabsContent>
      <TabsContent value="statement"><Statement /></TabsContent>
      <TabsContent value="overview"><ReportsTab /></TabsContent>
    </Tabs>
  );
}

function Outstanding() {
  const [who, setWho] = useState<StudentFilter>(NO_FILTER);
  const [search, setSearch] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const q = useQuery({
    queryKey: ['finance-report-outstanding', who, search, overdueOnly],
    queryFn: () => outstandingReport({ ...filterParams(who), search: search || undefined, overdueOnly }),
  });
  const rows = q.data?.data ?? [];
  const { rows: shown, pager } = usePaged(rows, 'students');
  return (
    <CardShell
      title="Students with outstanding balances"
      description={q.data ? `${q.data.totals.students} students owe ${fmt(q.data.totals.balance)}, of which ${fmt(q.data.totals.overdue)} is overdue.` : undefined}
      action={
        <Button variant="outline" size="sm" disabled={!rows.length} onClick={() => downloadCsv('outstanding-balances', ['Student ID', 'Name', 'Program', 'Batch', 'Invoiced', 'Paid', 'Balance', 'Overdue', 'Oldest due'], rows.map((r) => [r.studentId, r.name, r.program, r.batch, r.billed, r.paid, r.balance, r.overdue, date(r.oldestDue)]))}>
          <Download className="h-4 w-4" /> CSV
        </Button>
      }
      filters={
        <>
          <Input placeholder="Search name or ID…" value={search} onChange={(e) => setSearch(e.target.value)} className="order-first w-auto min-w-56 flex-1" />
          <StudentFilters value={who} onChange={setWho} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} /> Overdue only</label>
        </>
      }
    >
      <div className="overflow-x-auto">
        <TableShell loading={q.isLoading} error={q.error as Error} headers={['Student', 'Program / batch', 'Invoiced', 'Paid', 'Balance', 'Overdue', 'Oldest due']}>
          {shown.map((r) => (
            <TableRow key={r.id}>
              <TableCell><div className="text-sm font-medium">{r.name}</div><div className="font-mono text-xs text-muted-foreground">{r.studentId}</div></TableCell>
              <TableCell className="text-sm">{r.program ?? '—'}{r.batch ? ` / ${r.batch}` : ''}</TableCell>
              <TableCell className="text-sm">{fmt(r.billed)}</TableCell>
              <TableCell className="text-sm">{fmt(r.paid)}</TableCell>
              <TableCell className="text-sm font-medium text-destructive">{fmt(r.balance)}</TableCell>
              <TableCell className="text-sm">{r.overdue > 0 ? fmt(r.overdue) : '—'}</TableCell>
              <TableCell className="text-sm">{date(r.oldestDue)}</TableCell>
            </TableRow>
          ))}
        </TableShell>
      </div>
      <Pager {...pager} />
    </CardShell>
  );
}

const GROUP_LABEL: Record<CollectionGroup, string> = {
  day: 'Day', cashier: 'Cashier', method: 'Payment method', program: 'Program', batch: 'Batch', semester: 'Semester',
};

function Collections() {
  const [groupBy, setGroupBy] = useState<CollectionGroup>('day');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [who, setWho] = useState<StudentFilter>(NO_FILTER);
  const q = useQuery({
    queryKey: ['finance-report-collections', groupBy, from, to, who],
    queryFn: () => collectionsReport({ groupBy, from: from || undefined, to: to || undefined, ...filterParams(who) }),
  });
  const rows = q.data?.data ?? [];
  const { rows: shown, pager } = usePaged(rows, 'rows');
  return (
    <CardShell
      title="Collections"
      description={q.data ? `${q.data.totals.payments} payments, ${fmt(q.data.totals.net)} collected after ${fmt(q.data.totals.reversed)} reversed.` : 'Money received, with reversals taken off.'}
      action={
        <Button variant="outline" size="sm" disabled={!rows.length} onClick={() => downloadCsv(`collections-by-${groupBy}`, [GROUP_LABEL[groupBy], 'Payments', 'Received', 'Reversed', 'Net'], rows.map((r) => [r.label, r.count, r.received, r.reversed, r.net]))}>
          <Download className="h-4 w-4" /> CSV
        </Button>
      }
      filters={
        <>
          <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as CollectionGroup)} className={selectCls}>
            {(Object.keys(GROUP_LABEL) as CollectionGroup[]).map((g) => <option key={g} value={g}>By {GROUP_LABEL[g].toLowerCase()}</option>)}
          </select>
          <StudentFilters value={who} onChange={setWho} />
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto" aria-label="From" />
          <span className="text-sm text-muted-foreground">to</span>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-auto" aria-label="To" />
        </>
      }
    >
      <div className="overflow-x-auto">
        <TableShell loading={q.isLoading} error={q.error as Error} headers={[GROUP_LABEL[groupBy], 'Payments', 'Received', 'Reversed', 'Net collected']}>
          {shown.map((r) => (
            <TableRow key={r.label}>
              <TableCell className="text-sm font-medium">{groupBy === 'day' ? date(r.label) : r.label}</TableCell>
              <TableCell className="text-sm">{r.count}</TableCell>
              <TableCell className="text-sm">{fmt(r.received)}</TableCell>
              <TableCell className="text-sm">{r.reversed > 0 ? fmt(r.reversed) : '—'}</TableCell>
              <TableCell className="text-sm font-medium">{fmt(r.net)}</TableCell>
            </TableRow>
          ))}
        </TableShell>
      </div>
      <Pager {...pager} />
    </CardShell>
  );
}

function Aid() {
  const [who, setWho] = useState<StudentFilter>(NO_FILTER);
  const q = useQuery({ queryKey: ['finance-report-aid', who], queryFn: () => aidReport(filterParams(who)) });
  const d = q.data;
  const sch = usePaged(d?.scholarships ?? [], 'students');
  const spo = usePaged(d?.sponsored ?? [], 'students');
  const dis = usePaged(d?.discounts ?? [], 'students');
  const who2 = (r: { studentId: string; name: string; program: string | null; batch: string | null }) => (
    <TableCell>
      <div className="text-sm font-medium">{r.name}</div>
      <div className="font-mono text-xs text-muted-foreground">{r.studentId} · {r.program ?? '—'}{r.batch ? ` / ${r.batch}` : ''}</div>
    </TableCell>
  );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2"><StudentFilters value={who} onChange={setWho} /></div>
      <CardShell title="Scholarship holders" description={d ? `${d.scholarships.length} active awards` : undefined}>
        <TableShell loading={q.isLoading} error={q.error as Error} headers={['Student', 'Scholarship', 'Amount', 'Expires']}>
          {sch.rows.map((r, i) => (
            <TableRow key={i}>{who2(r)}<TableCell className="text-sm">{r.scholarship}</TableCell><TableCell className="text-sm">{fmt(r.amount)}</TableCell><TableCell className="text-sm">{date(r.expiresAt)}</TableCell></TableRow>
          ))}
        </TableShell>
        <Pager {...sch.pager} />
      </CardShell>
      <CardShell title="Sponsored and exempted students" description={d ? `${d.sponsored.length} active` : undefined}>
        <TableShell loading={q.isLoading} error={q.error as Error} headers={['Student', 'Type', 'Sponsor', 'Reason', 'Until']}>
          {spo.rows.map((r, i) => (
            <TableRow key={i}>{who2(r)}<TableCell className="text-sm">{CLEARANCE_LABEL[r.kind]}</TableCell><TableCell className="text-sm">{r.sponsor ?? '—'}</TableCell><TableCell className="max-w-64 text-sm">{r.reason}</TableCell><TableCell className="text-sm">{r.validUntil ? date(r.validUntil) : 'No end date'}</TableCell></TableRow>
          ))}
        </TableShell>
        <Pager {...spo.pager} />
      </CardShell>
      <CardShell title="Discounts given" description="Total discount on each student's invoices.">
        <TableShell loading={q.isLoading} error={q.error as Error} headers={['Student', 'Discount total']}>
          {dis.rows.map((r, i) => (
            <TableRow key={i}>{who2(r)}<TableCell className="text-sm">{fmt(r.amount)}</TableCell></TableRow>
          ))}
        </TableShell>
        <Pager {...dis.pager} />
      </CardShell>
    </div>
  );
}

function Statement() {
  const [studentId, setStudentId] = useState('');
  const students = useQuery({ queryKey: ['finance-invoice-students'], queryFn: () => listStudents({ limit: 1000 }).then((r) => r.data) });
  const q = useQuery({ queryKey: ['finance-report-statement', studentId], queryFn: () => studentStatement(studentId), enabled: !!studentId });
  const s = q.data;
  const led = usePaged(s?.ledger ?? [], 'entries');

  const print = () => {
    if (!s) return;
    const w = window.open('', '_blank');
    if (!w) return;
    const rows = s.ledger.map((e) => `<tr><td>${date(e.date)}</td><td>${e.reference}</td><td>${e.description}</td><td class="n">${e.charge ? fmt(e.charge) : ''}</td><td class="n">${e.payment ? fmt(e.payment) : ''}</td><td class="n">${fmt(e.balance)}</td></tr>`).join('');
    w.document.write(`<html><head><title>Statement ${s.student.studentId}</title><style>body{font-family:Arial;padding:24px;font-size:13px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ccc;padding:6px;text-align:left}.n{text-align:right}</style></head><body><h2>Student fee statement</h2><p><b>${s.student.name}</b> (${s.student.studentId})<br>${s.student.program ?? ''} ${s.student.batch ? '· ' + s.student.batch : ''}</p><table><tr><th>Date</th><th>Reference</th><th>Details</th><th class="n">Charged</th><th class="n">Paid</th><th class="n">Balance</th></tr>${rows}</table><p><b>Invoiced:</b> ${fmt(s.totals.billed)} &nbsp; <b>Paid:</b> ${fmt(s.totals.paid)} &nbsp; <b>Balance:</b> ${fmt(s.totals.balance)}${s.totals.credit ? ' &nbsp; <b>Credit held:</b> ' + fmt(s.totals.credit) : ''}</p></body></html>`);
    w.document.close();
    w.print();
  };

  return (
    <CardShell
      title="Student statement"
      description="Every charge and payment for one student, with a running balance."
      action={
        s ? (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => downloadCsv(`statement-${s.student.studentId}`, ['Date', 'Reference', 'Details', 'Charged', 'Paid', 'Balance'], s.ledger.map((e) => [date(e.date), e.reference, e.description, e.charge, e.payment, e.balance]))}><Download className="h-4 w-4" /> CSV</Button>
            <Button variant="outline" size="sm" onClick={print}><Printer className="h-4 w-4" /> Print</Button>
          </div>
        ) : undefined
      }
      filters={
        <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className={`${selectCls} min-w-72`}>
          <option value="">Select student…</option>
          {(students.data ?? []).map((st) => <option key={st.id} value={st.id}>{st.user.firstName} {st.user.lastName} ({st.studentId})</option>)}
        </select>
      }
    >
      {!studentId ? <p className="py-6 text-center text-sm text-muted-foreground">Choose a student to see their statement.</p> : (
        <>
          {s ? (
            <p className="mb-4 text-sm">
              Invoiced <b>{fmt(s.totals.billed)}</b> · Paid <b>{fmt(s.totals.paid)}</b> · Balance <b className={s.totals.balance > 0 ? 'text-destructive' : ''}>{fmt(s.totals.balance)}</b>
              {s.totals.credit > 0 ? <> · Credit held <b>{fmt(s.totals.credit)}</b></> : null}
            </p>
          ) : null}
          <div className="overflow-x-auto">
            <TableShell loading={q.isLoading} error={q.error as Error} headers={['Date', 'Reference', 'Details', 'Charged', 'Paid', 'Balance']}>
              {led.rows.map((e, i) => (
                <TableRow key={i} className={e.type === 'REVERSAL' ? 'text-destructive' : undefined}>
                  <TableCell className="text-sm">{date(e.date)}</TableCell>
                  <TableCell className="font-mono text-xs">{e.reference}</TableCell>
                  <TableCell className="text-sm">{e.description}</TableCell>
                  <TableCell className="text-sm">{e.charge ? fmt(e.charge) : ''}</TableCell>
                  <TableCell className="text-sm">{e.payment ? fmt(e.payment) : ''}</TableCell>
                  <TableCell className="text-sm font-medium">{fmt(e.balance)}</TableCell>
                </TableRow>
              ))}
            </TableShell>
          </div>
          <Pager {...led.pager} />
        </>
      )}
    </CardShell>
  );
}
