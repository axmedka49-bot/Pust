'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, RotateCcw, Save } from 'lucide-react';
import { getStudent, updateStudent, StudentDetail, StudentStatus } from '@/lib/students-api';
import { listCampuses } from '@/lib/registrar-api';
import { listEntity } from '@/lib/academics';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const STATUSES: StudentStatus[] = [
  'ACTIVE',
  'SUSPENDED',
  'GRADUATED',
  'ALUMNI',
  'TRANSFERRED_OUT',
  'INACTIVE',
];

const GENDERS = ['MALE', 'FEMALE', 'OTHER', 'NOT_SPECIFIED'];

interface ProgramRow {
  id: string;
  code: string;
  name: string;
  departmentId: string | null;
}

function dateValue(value?: string | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function ProfileTab({ studentId }: { studentId: string }) {
  const qc = useQueryClient();
  const { data: student } = useQuery({ queryKey: ['student', studentId], queryFn: () => getStudent(studentId) });

  const programs = useQuery({
    queryKey: ['profile-programs'],
    queryFn: () => listEntity<ProgramRow>('programs', 1, 500).then((r) => r.data),
  });
  const campuses = useQuery({ queryKey: ['profile-campuses'], queryFn: () => listCampuses() });

  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [intakeYear, setIntakeYear] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState('');
  const [currentGpa, setCurrentGpa] = useState('');
  const [status, setStatus] = useState('');
  const [campusId, setCampusId] = useState('');
  const [programId, setProgramId] = useState('');
  const [programLabel, setProgramLabel] = useState('');
  const [departmentLabel, setDepartmentLabel] = useState('');

  const invalidate = () => qc.invalidateQueries({ queryKey: ['student', studentId] });

  const save = useMutation({
    mutationFn: () => {
      if (!student) throw new Error('Student data not loaded');
      const body: Record<string, unknown> = {};

      if (phone !== (student.phone ?? '')) body.phone = phone;
      if (address !== (student.address ?? '')) body.address = address;
      if (dob !== dateValue(student.dateOfBirth) && dob !== '') body.dateOfBirth = dob;
      if (gender !== (student.gender && student.gender !== 'NOT_SPECIFIED' ? student.gender : '') && gender !== '') {
        body.gender = gender;
      }
      if (nationalId !== (student.nationalId ?? '')) body.nationalId = nationalId;
      if (intakeYear !== (student.intakeYear ?? '')) body.intakeYear = intakeYear;
      if (yearOfStudy !== (student.yearOfStudy != null ? String(student.yearOfStudy) : '') && yearOfStudy !== '') {
        body.yearOfStudy = Number(yearOfStudy);
      }
      if (currentGpa !== (student.currentGpa != null ? String(student.currentGpa) : '') && currentGpa !== '') {
        body.currentGpa = Number(currentGpa);
      }
      if (status !== student.status) body.status = status;
      if (campusId !== (student.campusId ?? '')) body.campusId = campusId || null;
      if (programId !== (student.programId ?? '')) body.programId = programId || null;
      if (programLabel !== (student.program ?? '')) body.program = programLabel;
      if (departmentLabel !== (student.department ?? '')) body.department = departmentLabel;

      return updateStudent(studentId, body);
    },
    onSuccess: () => {
      setEditing(false);
      invalidate();
    },
  });

  const beginEdit = () => {
    if (!student) return;
    setPhone(student.phone ?? '');
    setAddress(student.address ?? '');
    setDob(dateValue(student.dateOfBirth));
    setGender(student.gender && student.gender !== 'NOT_SPECIFIED' ? student.gender : '');
    setNationalId(student.nationalId ?? '');
    setIntakeYear(student.intakeYear ?? '');
    setYearOfStudy(student.yearOfStudy != null ? String(student.yearOfStudy) : '');
    setCurrentGpa(student.currentGpa != null ? String(student.currentGpa) : '');
    setStatus(student.status);
    setCampusId(student.campusId ?? '');
    setProgramId(student.programId ?? '');
    setProgramLabel(student.program ?? '');
    setDepartmentLabel(student.department ?? '');
    setEditing(true);
  };

  const onProgramChange = (value: string) => {
    setProgramId(value);
    const program = (programs.data ?? []).find((p) => p.id === value);
    if (program) setProgramLabel(program.name);
  };

  if (!student) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base">Profile information</CardTitle>
        {!editing && (
          <Button variant="outline" size="sm" onClick={beginEdit}>
            <Pencil /> Edit
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {!editing ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <StaticRow label="Phone" value={student.phone} />
            <StaticRow label="Email" value={student.user.email} />
            <StaticRow label="Address" value={student.address} />
            <StaticRow label="Date of birth" value={student.dateOfBirth ? new Date(student.dateOfBirth).toLocaleDateString() : undefined} />
            <StaticRow label="Gender" value={student.gender ?? undefined} />
            <StaticRow label="National ID" value={student.nationalId} />
            <StaticRow label="Intake year" value={student.intakeYear} />
            <StaticRow label="Year of study" value={student.yearOfStudy?.toString()} />
            <StaticRow label="Current GPA" value={student.currentGpa != null ? student.currentGpa.toFixed(2) : undefined} />
            <StaticRow label="Status" value={student.status} />
            <StaticRow label="Campus" value={student.campus?.name} />
            <StaticRow label="Program" value={student.program} />
            <StaticRow label="Department" value={student.department} />
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Phone">
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Field label="Email">
                <Input value={student.user.email} readOnly />
              </Field>
              <Field label="Address">
                <Input value={address} onChange={(e) => setAddress(e.target.value)} />
              </Field>
              <Field label="Date of birth">
                <Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
              </Field>
              <Field label="Gender">
                <select value={gender} onChange={(e) => setGender(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="">Not specified</option>
                  {GENDERS.filter((g) => g !== 'NOT_SPECIFIED').map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="National ID">
                <Input value={nationalId} onChange={(e) => setNationalId(e.target.value)} />
              </Field>
              <Field label="Intake year">
                <Input value={intakeYear} onChange={(e) => setIntakeYear(e.target.value)} placeholder="e.g. 2024" />
              </Field>
              <Field label="Year of study">
                <Input type="number" min={1} value={yearOfStudy} onChange={(e) => setYearOfStudy(e.target.value)} />
              </Field>
              <Field label="Current GPA">
                <Input type="number" step="0.01" min={0} value={currentGpa} onChange={(e) => setCurrentGpa(e.target.value)} />
              </Field>
              <Field label="Status">
                <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Campus">
                <select value={campusId} onChange={(e) => setCampusId(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="">No campus</option>
                  {(campuses.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Program">
                <select value={programId} onChange={(e) => onProgramChange(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="">No program</option>
                  {(programs.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Program (free text)">
                <Input value={programLabel} onChange={(e) => setProgramLabel(e.target.value)} />
              </Field>
              <Field label="Department">
                <Input value={departmentLabel} onChange={(e) => setDepartmentLabel(e.target.value)} />
              </Field>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
                {save.isPending ? 'Saving…' : (
                  <>
                    <Save /> Save changes
                  </>
                )}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
                <RotateCcw /> Cancel
              </Button>
              {save.isError && (
                <p className="text-sm text-destructive">{(save.error as Error)?.message ?? 'Could not save changes.'}</p>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function StaticRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value ?? '—'}</span>
    </div>
  );
}