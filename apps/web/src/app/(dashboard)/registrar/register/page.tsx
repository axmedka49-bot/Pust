'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { FileUp, GraduationCap, Plus, Save, Trash2, UserRound, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import {
  registerStudent,
  listCampuses,
  uploadStudentDocuments,
  RegisterGuardianInput,
  RegisterDocumentInput,
} from '@/lib/registrar-api';
import { assetList, listAll, type ListResult } from '@/lib/academics';

interface BatchRef {
  id: string;
  code: string;
  name: string;
  programId: string;
  admissionYearId: string | null;
  status: string;
}

interface FacultyRef {
  id: string;
  name: string;
}

interface DepartmentRef {
  id: string;
  name: string;
  facultyId: string;
}

interface ProgramRef {
  id: string;
  name: string;
  code?: string;
  departmentId: string;
}
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

interface GuardianDraft extends Omit<RegisterGuardianInput, 'primaryContact'> {
  primaryContact: boolean;
  key: number;
}

interface DocDraft extends RegisterDocumentInput {
  key: number;
  file: File | null;
}

const GENDERS = ['MALE', 'FEMALE', 'OTHER'];
const DOC_CATEGORIES = [
  'ID',
  'PASSPORT',
  'BIRTH_CERTIFICATE',
  'TRANSCRIPT',
  'ACCEPTANCE_LETTER',
  'CERTIFICATE',
  'MEDICAL',
  'OTHER',
];

export default function RegisterStudentPage() {
  const [form, setForm] = useState<Record<string, string>>({});
  const [yearOfStudy, setYearOfStudy] = useState<number>(1);
  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [guardians, setGuardians] = useState<GuardianDraft[]>([]);
  const [docs, setDocs] = useState<DocDraft[]>([]);
  const [result, setResult] = useState<{ reference: string; email: string; name: string } | null>(null);

  const faculties = useQuery({
    queryKey: ['academics-refs-faculties'],
    queryFn: () => api<ListResult<FacultyRef>>('/api/v1/academics/faculties?page=1&limit=1000').then((r) => r.data),
  });
  const departments = useQuery({
    queryKey: ['academics-refs-departments'],
    queryFn: () => api<ListResult<DepartmentRef>>('/api/v1/academics/departments?page=1&limit=1000').then((r) => r.data),
  });
  const programs = useQuery({
    queryKey: ['academics-refs-programs'],
    queryFn: () => api<ListResult<ProgramRef>>('/api/v1/academics/programs?page=1&limit=1000').then((r) => r.data),
  });
  const academicYears = useQuery({
    queryKey: ['academics-refs-academic-years'],
    queryFn: () => assetList('academic-years'),
  });
  const campuses = useQuery({ queryKey: ['registrar-refs-campuses'], queryFn: listCampuses });
  const batches = useQuery({
    queryKey: ['academics-refs-batches-rows'],
    queryFn: () => listAll<BatchRef>('batches'),
  });

  const set = (key: string, value: string) => setForm((p) => ({ ...p, [key]: value }));

  const addGuardian = () =>
    setGuardians((p) => [...p, { key: Date.now() + Math.random(), name: '', relationship: '', primaryContact: p.length === 0 }]);
  const updateGuardian = (key: number, patch: Partial<GuardianDraft>) =>
    setGuardians((p) => p.map((g) => (g.key === key ? { ...g, ...patch } : g)));
  const removeGuardian = (key: number) => setGuardians((p) => p.filter((g) => g.key !== key));

  const addDoc = () =>
    setDocs((p) => [
      ...p,
      { key: Date.now() + Math.random(), name: '', category: 'OTHER', file: null },
    ]);
  const updateDoc = (key: number, patch: Partial<DocDraft>) =>
    setDocs((p) => p.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const removeDoc = (key: number) => setDocs((p) => p.filter((d) => d.key !== key));

  const save = useMutation({
    mutationFn: async () => {
      const uploaded: RegisterDocumentInput[] = [];
      if (docs.length > 0) {
        const files = docs.map((d) => d.file).filter((f): f is File => Boolean(f));
        const meta = await uploadStudentDocuments(files);
        docs.forEach((d, i) => {
          const fileMatch = meta.find((m) => m.fileName === d.file?.name);
          uploaded.push({
            category: d.category,
            name: d.name || d.file?.name || 'Document',
            url: fileMatch?.url,
            mimeType: fileMatch?.mimeType,
            size: fileMatch?.size,
          });
        });
      }
      const cleanGuardians: RegisterGuardianInput[] = guardians
        .filter((g) => g.name.trim() && g.relationship.trim())
        .map(({ key: _k, ...g }) => g);
      return registerStudent({
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        phone: form.phone || undefined,
        nationalId: form.nationalId || undefined,
        dateOfBirth: form.dateOfBirth || undefined,
        gender: form.gender || undefined,
        address: form.address || undefined,
        campusId: form.campusId || undefined,
        programId: form.programId || undefined,
        batchId: form.batchId || undefined,
        program: form.program || undefined,
        department: form.department || undefined,
        yearOfStudy,
        intakeYear: form.intakeYear || undefined,
        previousSchool: form.previousSchool || undefined,
        previousResult: form.previousResult || undefined,
        guardians: cleanGuardians,
        documents: uploaded,
      });
    },
    onSuccess: (r) => {
      toast.success('Application submitted');
      setResult({
        reference: r.application.reference,
        email: r.application.email,
        name: r.application.name,
      });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  if (result) {
    return (
      <div className="space-y-6">
        <PageHeading title="Application submitted" description="The admission application is now pending approval from Admissions." backHref="/registrar" backLabel="Registrar" hideBack={false} />
        <Card className="border-primary/40">
          <CardContent className="space-y-4 p-6">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-primary" />
              <span className="font-medium">Reference: {result.reference}</span>
            </div>
            <p className="text-sm text-muted-foreground">
              {result.name} ({result.email}) has been submitted for review. Admissions will approve or reject the application; the student account is only created once approved.
            </p>
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                onClick={() => {
                  setResult(null);
                  setForm({});
                  setGuardians([]);
                  setDocs([]);
                }}
              >
                Submit another application
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Register student"
        description="Create a full student record: personal info, documents and parent information."
        backHref="/registrar"
        backLabel="Registrar"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserRound className="h-5 w-5" /> Student information
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="First name *">
              <Input value={form.firstName ?? ''} onChange={(e) => set('firstName', e.target.value)} />
            </Field>
            <Field label="Last name *">
              <Input value={form.lastName ?? ''} onChange={(e) => set('lastName', e.target.value)} />
            </Field>
            <Field label="Email *">
              <Input type="email" value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} />
            </Field>
            <Field label="Phone">
              <Input value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} />
            </Field>
            <Field label="National ID">
              <Input value={form.nationalId ?? ''} onChange={(e) => set('nationalId', e.target.value)} />
            </Field>
            <Field label="Date of birth">
              <Input type="date" value={form.dateOfBirth ?? ''} onChange={(e) => set('dateOfBirth', e.target.value)} />
            </Field>
            <Field label="Gender">
              <select
                value={form.gender ?? ''}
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
            <Field label="Faculty">
              <select
                value={facultyId}
                onChange={(e) => {
                  const next = e.target.value;
                  setFacultyId(next);
                  setDepartmentId('');
                  setForm((p) => ({ ...p, programId: '', program: '', batchId: '' }));
                }}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Select faculty…</option>
                {(faculties.data ?? []).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Department">
              <select
                value={departmentId}
                onChange={(e) => {
                  const next = e.target.value;
                  setDepartmentId(next);
                  setForm((p) => ({ ...p, programId: '', program: '', batchId: '' }));
                }}
                disabled={!facultyId}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
              >
                <option value="">Select department…</option>
                {(departments.data ?? [])
                  .filter((d) => d.facultyId === facultyId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Program">
              <select
                value={form.programId ?? ''}
                onChange={(e) => {
                  setForm((p) => ({
                    ...p,
                    programId: e.target.value,
                    program: e.target.selectedOptions[0]?.text ?? '',
                    batchId: '',
                  }));
                }}
                disabled={!departmentId}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
              >
                <option value="">Select program…</option>
                {(programs.data ?? [])
                  .filter((p) => p.departmentId === departmentId)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code ? `${p.code} - ` : ''}
                      {p.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Batch (optional)">
              <select
                value={form.batchId ?? ''}
                onChange={(e) => {
                  const batch = (batches.data ?? []).find((b) => b.id === e.target.value);
                  const year = (academicYears.data ?? []).find((y) => y.id === batch?.admissionYearId);
                  setForm((p) => ({ ...p, batchId: e.target.value, intakeYear: year?.label ?? p.intakeYear ?? '' }));
                }}
                disabled={!form.programId}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
              >
                <option value="">Assign later…</option>
                {(batches.data ?? [])
                  .filter((b) => b.programId === form.programId && b.status !== 'CLOSED')
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} - {b.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Campus">
              <select
                value={form.campusId ?? ''}
                onChange={(e) => set('campusId', e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Select campus…</option>
                {(campuses.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Department">
              <Input value={form.department ?? ''} onChange={(e) => set('department', e.target.value)} />
            </Field>
            <Field label="Year of study">
              <Input
                type="number"
                min={1}
                value={yearOfStudy}
                onChange={(e) => setYearOfStudy(Number(e.target.value) || 1)}
              />
            </Field>
            <Field label="Intake year">
              <select
                value={form.intakeYear ?? ''}
                onChange={(e) => set('intakeYear', e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Select academic year…</option>
                {(academicYears.data ?? []).map((y) => (
                  <option key={y.id} value={y.label}>
                    {y.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Previous school">
              <Input
                placeholder="e.g. St. Mary's High School"
                value={form.previousSchool ?? ''}
                onChange={(e) => set('previousSchool', e.target.value)}
              />
            </Field>
            <Field label="Previous result">
              <Input
                placeholder="e.g. KCSE B+ / GPA 3.5"
                value={form.previousResult ?? ''}
                onChange={(e) => set('previousResult', e.target.value)}
              />
            </Field>
            <Field label="Address" full>
              <Input value={form.address ?? ''} onChange={(e) => set('address', e.target.value)} />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-5 w-5" /> Parent / guardian information
            <span className="text-xs font-normal text-muted-foreground">(optional)</span>
          </CardTitle>
          <Button variant="outline" size="sm" onClick={addGuardian}>
            <Plus className="h-4 w-4" /> Add guardian
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {guardians.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No guardians added yet. Click “Add guardian” to record the student&apos;s parent contact.
            </p>
          ) : (
            guardians.map((g) => (
              <div key={g.key} className="grid gap-3 rounded-md border p-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Name">
                  <Input value={g.name} onChange={(e) => updateGuardian(g.key, { name: e.target.value })} />
                </Field>
                <Field label="Relationship">
                  <Input placeholder="Mother, Father…" value={g.relationship} onChange={(e) => updateGuardian(g.key, { relationship: e.target.value })} />
                </Field>
                <Field label="Phone">
                  <Input value={g.phone ?? ''} onChange={(e) => updateGuardian(g.key, { phone: e.target.value })} />
                </Field>
                <Field label="Email">
                  <Input type="email" value={g.email ?? ''} onChange={(e) => updateGuardian(g.key, { email: e.target.value })} />
                </Field>
                <Field label="Occupation">
                  <Input value={g.occupation ?? ''} onChange={(e) => updateGuardian(g.key, { occupation: e.target.value })} />
                </Field>
                <div className="flex items-center gap-4 pb-1 sm:col-span-2 lg:col-span-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={g.primaryContact}
                      onChange={(e) => updateGuardian(g.key, { primaryContact: e.target.checked })}
                      className="h-4 w-4"
                    />
                    Primary contact
                  </label>
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => removeGuardian(g.key)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <FileUp className="h-5 w-5" /> Documents
            <span className="text-xs font-normal text-muted-foreground">(optional)</span>
          </CardTitle>
          <Button variant="outline" size="sm" onClick={addDoc}>
            <Plus className="h-4 w-4" /> Add document
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {docs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No documents attached. Add birth certificates, transcripts, IDs etc. if available.
            </p>
          ) : (
            docs.map((d) => (
              <div key={d.key} className="grid gap-3 rounded-md border p-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Category">
                  <select
                    value={d.category}
                    onChange={(e) => updateDoc(d.key, { category: e.target.value })}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {DOC_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Document name">
                  <Input placeholder="e.g. Birth Certificate" value={d.name} onChange={(e) => updateDoc(d.key, { name: e.target.value })} />
                </Field>
                <Field label="File" full>
                  <input
                    type="file"
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      updateDoc(d.key, { file: f, name: d.name || f?.name || '' });
                    }}
                    className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-sm file:text-primary-foreground"
                  />
                </Field>
                <div className="flex items-end justify-end">
                  <Button variant="ghost" size="sm" className="text-destructive" onClick={() => removeDoc(d.key)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <Button
          onClick={() => save.mutate()}
          disabled={!form.firstName?.trim() || !form.lastName?.trim() || !form.email?.trim() || save.isPending}
        >
          <Save className="mr-2 h-4 w-4" />
          {save.isPending ? 'Submitting…' : 'Submit application'}
        </Button>
      </div>
    </div>
  );
}

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <div className={`space-y-1.5 ${full ? 'sm:col-span-2 lg:col-span-3' : ''}`}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}