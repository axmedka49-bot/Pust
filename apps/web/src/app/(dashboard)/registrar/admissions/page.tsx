'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Download, Pencil, Save, Search, UserCheck, Users, XCircle } from 'lucide-react';
import {
  listApplications,
  getApplication,
  updateApplication,
  listCampuses,
  reviewApplication,
  approveApplication,
  rejectApplication,
  type AdmissionApplication,
  type UpdateApplicationInput,
} from '@/lib/registrar-api';
import { assetList, listAll } from '@/lib/academics';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const STATUSES = ['PENDING', 'REVIEWING', 'APPROVED', 'REJECTED', 'ENROLLED', 'WITHDRAWN'];
const GENDERS = ['MALE', 'FEMALE', 'OTHER'];

function statusVariant(s: string) {
  switch (s) {
    case 'ENROLLED':
    case 'APPROVED':
      return 'default' as const;
    case 'REJECTED':
    case 'WITHDRAWN':
      return 'destructive' as const;
    case 'REVIEWING':
      return 'outline' as const;
    default:
      return 'secondary' as const;
  }
}

export default function AdmissionsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-10 w-full" />}>
      <AdmissionsInner />
    </Suspense>
  );
}

function AdmissionsInner() {
  const sp = useSearchParams();
  const qc = useQueryClient();
  const [search, setSearch] = useState(sp.get('search') ?? '');
  const [status, setStatus] = useState(sp.get('status') ?? '');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['registrar-apps', search, status],
    queryFn: () => listApplications({ search: search || undefined, status: status || undefined, limit: 200 }),
  });

  const detail = useQuery({
    queryKey: ['registrar-app', selectedId],
    queryFn: () => getApplication(selectedId as string),
    enabled: Boolean(selectedId),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['registrar-apps'] });
    qc.invalidateQueries({ queryKey: ['registrar-app', selectedId] });
  };

  const approve = useMutation({
    mutationFn: ({ id, batchId }: { id: string; batchId?: string }) => approveApplication(id, batchId),
    onSuccess: (r) => {
      setFeedback(`Approved — ${r.student.studentId} created. Sign-in: ${r.credentials.email} / ${r.credentials.tempPassword} (must be changed at first sign-in).${r.batch ? (r.batch.placed ? ' Placed in the batch.' : ` Not placed in the batch: ${r.batch.message}`) : ' No batch yet: assign one in Batch Management.'}`);
      invalidate();
    },
    onError: (e) => setFeedback((e as Error).message),
  });
  const reject = useMutation({
    mutationFn: (id: string) => rejectApplication(id, 'Rejected by admissions'),
    onSuccess: () => {
      setFeedback('Application rejected.');
      invalidate();
    },
  });
  const review = useMutation({ mutationFn: reviewApplication, onSuccess: invalidate });

  const closeDetail = () => setSelectedId(null);

  return (
    <div className="space-y-6">
      <PageHeading
        title="Admissions"
        description="Review admission applications and confirm (approve) or reject them."
        backHref="/registrar"
        backLabel="Registrar"
        actions={
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search applicants..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-60 pl-9" />
            </div>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {feedback ? (
        <div className="rounded-md border border-primary/40 bg-primary/5 px-4 py-3 text-sm text-primary">{feedback}</div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Applications</CardTitle>
          <CardDescription>{isLoading ? 'Loading…' : `${data?.meta.total ?? 0} applications`}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-sm text-destructive">{(error as Error).message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ref</TableHead>
                  <TableHead>Applicant</TableHead>
                  <TableHead>Campus</TableHead>
                  <TableHead>Program</TableHead>
                  <TableHead>Intake</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-48">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.data ?? []).map((a) => (
                  <TableRow key={a.id} className="cursor-pointer" onClick={() => setSelectedId(a.id)}>
                    <TableCell className="font-mono text-xs text-muted-foreground">{a.reference}</TableCell>
                    <TableCell>
                      <div className="font-medium text-sm">{a.firstName} {a.lastName}</div>
                      <div className="text-xs text-muted-foreground">{a.email}</div>
                    </TableCell>
                    <TableCell>{a.campus?.name ?? '—'}</TableCell>
                    <TableCell>{a.program?.name ?? a.programText ?? '—'}</TableCell>
                    <TableCell>{a.intakeYear ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(a.status)}>{a.status}</Badge>
                    </TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-wrap gap-1">
                        {a.status === 'PENDING' ? (
                          <Button variant="ghost" size="sm" onClick={() => review.mutate(a.id)}>
                            Review
                          </Button>
                        ) : null}
                        {['PENDING', 'REVIEWING', 'APPROVED'].includes(a.status) ? (
                          <Button variant="ghost" size="sm" className="text-primary" onClick={() => approve.mutate({ id: a.id })} disabled={approve.isPending}>
                            <UserCheck className="h-4 w-4" /> Approve
                          </Button>
                        ) : null}
                        {['PENDING', 'REVIEWING', 'APPROVED'].includes(a.status) ? (
                          <Button variant="ghost" size="sm" className="text-destructive" onClick={() => reject.mutate(a.id)} disabled={reject.isPending}>
                            <XCircle className="h-4 w-4" /> Reject
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <div className="mt-3 text-xs text-muted-foreground">
            Click a row to view full application details. Approving creates the applicant&apos;s user account and student record automatically.
          </div>
        </CardContent>
      </Card>

      {selectedId ? (
        <ApplicationDetail
          detail={detail}
          onClose={closeDetail}
          onUpdated={invalidate}
          onApprove={(batchId) => approve.mutate({ id: selectedId, batchId })}
          onReject={() => reject.mutate(selectedId)}
          onReview={() => review.mutate(selectedId)}
          approving={approve.isPending}
          rejecting={reject.isPending}
        />
      ) : null}
    </div>
  );
}

function ApplicationDetail({
  detail,
  onClose,
  onUpdated,
  onApprove,
  onReject,
  onReview,
  approving,
  rejecting,
}: {
  detail: UseQueryResult<AdmissionApplication>;
  onClose: () => void;
  onUpdated: () => void;
  onApprove: (batchId?: string) => void;
  onReject: () => void;
  onReview: () => void;
  approving: boolean;
  rejecting: boolean;
}) {
  const a = detail.data;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [feedback2, setFeedback2] = useState<string | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  const qc = useQueryClient();

  const programs = useQuery({ queryKey: ['academics-refs-programs'], queryFn: () => assetList('programs') });
  const campuses = useQuery({ queryKey: ['registrar-refs-campuses'], queryFn: listCampuses });
  const batches = useQuery({
    queryKey: ['academics-refs-batches-rows'],
    queryFn: () => listAll<{ id: string; code: string; name: string; programId: string; status: string }>('batches'),
  });

  const save = useMutation({
    mutationFn: (payload: UpdateApplicationInput) => updateApplication(a!.id, payload),
    onSuccess: () => {
      setEditing(false);
      onUpdated();
      qc.invalidateQueries({ queryKey: ['registrar-app', a?.id], exact: false });
    },
    onError: (e) => setFeedback2((e as Error).message),
  });

  const openEdit = () => {
    setDraft({
      firstName: a?.firstName ?? '',
      lastName: a?.lastName ?? '',
      email: a?.email ?? '',
      phone: a?.phone ?? '',
      dateOfBirth: a?.dateOfBirth ? (a.dateOfBirth as string).slice(0, 10) : '',
      gender: a?.gender ?? '',
      nationalId: a?.nationalId ?? '',
      address: a?.address ?? '',
      previousSchool: a?.previousSchool ?? '',
      previousResult: a?.previousResult ?? '',
      intakeYear: a?.intakeYear ?? '',
      year: String(a?.year ?? 1),
      programId: a?.programId ?? '',
      programText: a?.programText ?? '',
      department: a?.department ?? '',
      campusId: a?.campusId ?? '',
    });
    setEditing(true);
  };

  const set = (k: string, v: string) => setDraft((p) => ({ ...p, [k]: v }));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div
        className="h-full w-full max-w-2xl overflow-y-auto bg-background p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold">Application details</h2>
            <p className="font-mono text-xs text-muted-foreground">{a?.reference}</p>
          </div>
          <div className="flex items-center gap-2">
            {!editing && a && !a.studentProfile && ['PENDING', 'REVIEWING', 'APPROVED'].includes(a.status) ? (
              <Button variant="outline" size="sm" onClick={openEdit}>
                <Pencil className="mr-1 h-4 w-4" /> Edit details
              </Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>

        {feedback2 ? (
          <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">{feedback2}</div>
        ) : null}

        {detail.isLoading ? (
          <div className="space-y-2">
            {[...Array(8)].map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : !a ? (
          <p className="text-sm text-destructive">Failed to load application.</p>
        ) : editing ? (
          <EditForm
            draft={draft}
            set={set}
            programs={programs.data ?? []}
            campuses={campuses.data ?? []}
            onCancel={() => setEditing(false)}
            onSave={() =>
              save.mutate({
                firstName: draft.firstName,
                lastName: draft.lastName,
                email: draft.email,
                phone: draft.phone || undefined,
                dateOfBirth: draft.dateOfBirth || undefined,
                gender: draft.gender || undefined,
                nationalId: draft.nationalId || undefined,
                address: draft.address || undefined,
                previousSchool: draft.previousSchool || undefined,
                previousResult: draft.previousResult || undefined,
                intakeYear: draft.intakeYear || undefined,
                year: Number(draft.year) || undefined,
                programId: draft.programId || undefined,
                programText: draft.programText || undefined,
                department: draft.department || undefined,
                campusId: draft.campusId || undefined,
              })
            }
            saving={save.isPending}
          />
        ) : (
          <div className="space-y-6">
            <Section title="Applicant">
              <Row label="Name" value={`${a.firstName} ${a.lastName}`} />
              <Row label="Email" value={a.email} />
              <Row label="Phone" value={a.phone ?? '—'} />
              <Row label="Date of birth" value={a.dateOfBirth ? new Date(a.dateOfBirth).toLocaleDateString() : '—'} />
              <Row label="Gender" value={a.gender} />
              <Row label="National ID" value={a.nationalId ?? '—'} />
              <Row label="Address" value={a.address ?? '—'} />
              <Row label="Status" value={<Badge variant={statusVariant(a.status)}>{a.status}</Badge>} />
            </Section>

            <Section title="Academic">
              <Row label="Campus" value={a.campus?.name ?? '—'} />
              <Row label="Program" value={a.program?.name ?? a.programText ?? '—'} />
              <Row label="Department" value={a.department ?? '—'} />
              <Row label="Year of study" value={String(a.year)} />
              <Row label="Intake year" value={a.intakeYear ?? '—'} />
              <Row label="Previous school" value={a.previousSchool ?? '—'} />
              <Row label="Previous result" value={a.previousResult ?? '—'} />
              <Row label="Source" value={a.source} />
            </Section>

            <Section title={`Guardians (${a.guardians?.length ?? 0})`} icon={<Users className="h-4 w-4" />}>
              {a.guardians?.length ? (
                <div className="space-y-3">
                  {a.guardians.map((g, i) => (
                    <div key={i} className="rounded-md border p-3 text-sm">
                      <div className="font-medium">
                        {g.name} {g.primaryContact ? <span className="text-xs text-primary">(primary)</span> : null}
                      </div>
                      <div className="text-muted-foreground">
                        {g.relationship ?? '—'} · {g.phone ?? '—'} · {g.email ?? '—'}
                        {g.occupation ? ` · ${g.occupation}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No guardians recorded.</p>
              )}
            </Section>

            <Section title={`Documents (${a.documents?.length ?? 0})`} icon={<Download className="h-4 w-4" />}>
              {a.documents?.length ? (
                <div className="space-y-2">
                  {a.documents.map((d, i) => (
                    <div key={i} className="flex items-center justify-between rounded-md border p-3 text-sm">
                      <div>
                        <div className="font-medium">{d.name}</div>
                        <div className="text-xs text-muted-foreground">{d.category ?? 'OTHER'}</div>
                      </div>
                      {d.url ? (
                        <a href={d.url} target="_blank" rel="noreferrer">
                          <Button variant="outline" size="sm">
                            <Download className="mr-1 h-4 w-4" /> Open
                          </Button>
                        </a>
                      ) : (
                        <span className="text-xs text-muted-foreground">no file</span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No documents attached.</p>
              )}
            </Section>

            {a.studentProfile ? (
              <Section title="Enrolled student">
                <Row label="Student ID" value={a.studentProfile.studentId} />
                <Row label="Name" value={`${a.studentProfile.user.firstName} ${a.studentProfile.user.lastName}`} />
              </Section>
            ) : null}

            {['PENDING', 'REVIEWING', 'APPROVED'].includes(a.status) ? (
              <Section title="Batch on approval">
                <select
                  value={batchId ?? a.batchId ?? ''}
                  onChange={(e) => setBatchId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Assign later…</option>
                  {(batches.data ?? [])
                    .filter((b) => b.status !== 'CLOSED' && (!a.programId || b.programId === a.programId))
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} - {b.name}
                      </option>
                    ))}
                </select>
              </Section>
            ) : null}

            <div className="flex flex-wrap gap-2 border-t pt-4">
              {a.status === 'PENDING' ? (
                <Button variant="outline" onClick={onReview} disabled={approving || rejecting}>
                  Move to review
                </Button>
              ) : null}
              {['PENDING', 'REVIEWING', 'APPROVED'].includes(a.status) ? (
                <Button className="text-primary" variant="outline" onClick={() => onApprove(batchId ?? a.batchId ?? undefined)} disabled={approving || rejecting}>
                  <UserCheck className="mr-1 h-4 w-4" /> {approving ? 'Approving…' : 'Approve & enrol'}
                </Button>
              ) : null}
              {['PENDING', 'REVIEWING', 'APPROVED'].includes(a.status) ? (
                <Button variant="destructive" onClick={onReject} disabled={approving || rejecting}>
                  <XCircle className="mr-1 h-4 w-4" /> {rejecting ? 'Rejecting…' : 'Reject'}
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function EditForm({
  draft,
  set,
  programs,
  campuses,
  onCancel,
  onSave,
  saving,
}: {
  draft: Record<string, string>;
  set: (k: string, v: string) => void;
  programs: { id: string; label: string }[];
  campuses: { id: string; name: string }[];
  onCancel: () => void;
  onSave: () => void;
  saving: boolean;
}) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name">
          <Input value={draft.firstName ?? ''} onChange={(e) => set('firstName', e.target.value)} />
        </Field>
        <Field label="Last name">
          <Input value={draft.lastName ?? ''} onChange={(e) => set('lastName', e.target.value)} />
        </Field>
        <Field label="Email">
          <Input type="email" value={draft.email ?? ''} onChange={(e) => set('email', e.target.value)} />
        </Field>
        <Field label="Phone">
          <Input value={draft.phone ?? ''} onChange={(e) => set('phone', e.target.value)} />
        </Field>
        <Field label="Date of birth">
          <Input type="date" value={draft.dateOfBirth ?? ''} onChange={(e) => set('dateOfBirth', e.target.value)} />
        </Field>
        <Field label="Gender">
          <select
            value={draft.gender ?? ''}
            onChange={(e) => set('gender', e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Select…</option>
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </Field>
        <Field label="National ID">
          <Input value={draft.nationalId ?? ''} onChange={(e) => set('nationalId', e.target.value)} />
        </Field>
        <Field label="Address" full>
          <Input value={draft.address ?? ''} onChange={(e) => set('address', e.target.value)} />
        </Field>
        <Field label="Campus">
          <select
            value={draft.campusId ?? ''}
            onChange={(e) => set('campusId', e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Select campus…</option>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Program">
          <select
            value={draft.programId ?? ''}
            onChange={(e) => {
              set('programId', e.target.value);
              const matched = programs.find((p) => p.id === e.target.value);
              set('programText', matched?.label ?? '');
            }}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Select program…</option>
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Department">
          <Input value={draft.department ?? ''} onChange={(e) => set('department', e.target.value)} />
        </Field>
        <Field label="Year of study">
          <Input type="number" min={1} value={draft.year ?? ''} onChange={(e) => set('year', e.target.value)} />
        </Field>
        <Field label="Intake year">
          <Input value={draft.intakeYear ?? ''} onChange={(e) => set('intakeYear', e.target.value)} />
        </Field>
        <Field label="Previous school">
          <Input value={draft.previousSchool ?? ''} onChange={(e) => set('previousSchool', e.target.value)} />
        </Field>
        <Field label="Previous result">
          <Input value={draft.previousResult ?? ''} onChange={(e) => set('previousResult', e.target.value)} />
        </Field>
      </div>
      <div className="flex items-center gap-3 border-t pt-4">
        <Button variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button onClick={onSave} disabled={saving || !draft.firstName?.trim() || !draft.lastName?.trim() || !draft.email?.trim()}>
          <Save className="mr-2 h-4 w-4" />
          {saving ? 'Saving…' : 'Save changes'}
        </Button>
      </div>
    </div>
  );
}

function Section({ title, children, icon }: { title: string; children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {icon}
        {title}
      </h3>
      <div className="rounded-md border p-4">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <div className={`space-y-1.5 ${full ? 'sm:col-span-2' : ''}`}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}