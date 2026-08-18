'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Megaphone, MousePointerClick } from 'lucide-react';
import {
  closeJob,
  createApplication,
  createJob,
  listJobs,
  publishJob,
  updateApplication,
  type ApplicationStatus,
  type JobPosting,
  type JobType,
} from '@/lib/hr-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { StatusBadge, CardShell, TableShell, TitleCase, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

const JOB_TYPES: JobType[] = ['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'REMOTE'];
const APP_STATUSES: ApplicationStatus[] = ['PENDING', 'REVIEWING', 'SHORTLISTED', 'INTERVIEW', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN'];

export function RecruitmentTab() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['hr-jobs'] });

  const jobs = useQuery({ queryKey: ['hr-jobs'], queryFn: () => listJobs() });

  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [type, setType] = useState<JobType>('FULL_TIME');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [deadline, setDeadline] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [openJob, setOpenJob] = useState<string | null>(null);
  const [appName, setAppName] = useState('');
  const [appEmail, setAppEmail] = useState('');

  const add = useMutation({
    mutationFn: () =>
      createJob({
        title,
        department: department || undefined,
        type,
        description: description || undefined,
        requirements: requirements || undefined,
        salaryMin: salaryMin ? Number(salaryMin) : undefined,
        salaryMax: salaryMax ? Number(salaryMax) : undefined,
        deadline: deadline || undefined,
      }),
    onSuccess: () => {
      setTitle('');
      setDepartment('');
      setType('FULL_TIME');
      setSalaryMin('');
      setSalaryMax('');
      setDeadline('');
      setDescription('');
      setRequirements('');
      invalidate();
    },
  });

  const publish = useMutation({ mutationFn: publishJob, onSuccess: invalidate });
  const close = useMutation({ mutationFn: closeJob, onSuccess: invalidate });

  const addApp = useMutation({
    mutationFn: () => createApplication(openJob!, { applicantName: appName, email: appEmail }),
    onSuccess: () => {
      setAppName('');
      setAppEmail('');
      invalidate();
    },
  });

  return (
    <div className="space-y-6">
      <CardShell title="Post a job" description="Create openings for recruitment. Draft jobs go live when published." icon={<Megaphone className="h-5 w-5" />}>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input placeholder="Lecturer — Data Science" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Department</Label>
              <Input placeholder="Information Technology" value={department} onChange={(e) => setDepartment(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <select className={selectCls} value={type} onChange={(e) => setType(e.target.value as JobType)}>
                {JOB_TYPES.map((t) => <option key={t} value={t}>{TitleCase(t)}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Salary min</Label>
              <Input type="number" min="0" placeholder="40000" value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Salary max</Label>
              <Input type="number" min="0" placeholder="60000" value={salaryMax} onChange={(e) => setSalaryMax(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Deadline</Label>
              <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Description</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Requirements</Label>
            <Input value={requirements} onChange={(e) => setRequirements(e.target.value)} />
          </div>
          <Button size="sm" onClick={() => add.mutate()} disabled={add.isPending || !title}>
            {add.isPending ? 'Saving…' : 'Create posting'}
          </Button>
          {add.isError ? <p className="text-sm text-destructive">{(add.error as Error).message}</p> : null}
        </div>
      </CardShell>

      <CardShell title="Job postings" icon={<Megaphone className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <TableShell loading={jobs.isLoading} error={jobs.error as Error} headers={['', 'Title', 'Department', 'Type', 'Salary', 'Applications', 'Deadline', 'Status', 'Actions']}>
            {(jobs.data ?? []).map((job: JobPosting) => (
              <JobRow
                key={job.id}
                job={job}
                open={openJob === job.id}
                onToggle={() => setOpenJob(openJob === job.id ? null : job.id)}
                publish={publish}
                close={close}
                appName={appName}
                setAppName={setAppName}
                appEmail={appEmail}
                setAppEmail={setAppEmail}
                addApp={addApp}
                invalidate={invalidate}
              />
            ))}
          </TableShell>
        </div>
      </CardShell>
    </div>
  );
}

function JobRow(props: {
  job: JobPosting;
  open: boolean;
  onToggle: () => void;
  publish: { mutate: (id: string) => void; isPending: boolean };
  close: { mutate: (id: string) => void; isPending: boolean };
  appName: string;
  setAppName: (v: string) => void;
  appEmail: string;
  setAppEmail: (v: string) => void;
  addApp: { mutate: () => void; isPending: boolean };
  invalidate: () => void;
}) {
  const { job, open, onToggle, publish, close, appName, setAppName, appEmail, setAppEmail, addApp, invalidate } = props;
  const qc = useQueryClient();
  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ApplicationStatus }) => updateApplication(id, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr-jobs'] });
      invalidate();
    },
  });

  return (
    <>
      <TableRow>
        <TableCell>
          <button onClick={onToggle} className="text-muted-foreground hover:text-foreground">
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        </TableCell>
        <TableCell className="text-sm font-medium">{job.title}</TableCell>
        <TableCell className="text-sm">{job.department ?? '—'}</TableCell>
        <TableCell className="text-sm">{TitleCase(job.type)}</TableCell>
        <TableCell className="text-sm">
          {job.salaryMin != null || job.salaryMax != null
            ? `${job.salaryMin != null ? fmt(job.salaryMin) : '—'} – ${job.salaryMax != null ? fmt(job.salaryMax) : '—'}`
            : '—'}
        </TableCell>
        <TableCell className="text-sm">{job._count?.applications ?? 0}</TableCell>
        <TableCell className="text-sm">{job.deadline ? new Date(job.deadline).toLocaleDateString() : '—'}</TableCell>
        <TableCell><StatusBadge status={job.status} /></TableCell>
        <TableCell>
          <div className="flex items-center gap-1">
            {job.status === 'DRAFT' && (
              <Button variant="outline" size="sm" onClick={() => publish.mutate(job.id)} disabled={publish.isPending}>
                Publish
              </Button>
            )}
            {job.status === 'PUBLISHED' || job.status === 'ON_HOLD' ? (
              <Button variant="ghost" size="sm" onClick={() => close.mutate(job.id)} disabled={close.isPending}>
                Close
              </Button>
            ) : null}
          </div>
        </TableCell>
      </TableRow>
      {open ? (
        <TableRow>
          <TableCell colSpan={9} className="bg-muted/40">
            <div className="space-y-3">
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Applicant name</Label>
                  <Input className="h-8 w-52" value={appName} onChange={(e) => setAppName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Email</Label>
                  <Input type="email" className="h-8 w-60" value={appEmail} onChange={(e) => setAppEmail(e.target.value)} />
                </div>
                <Button size="sm" variant="outline" onClick={() => addApp.mutate()} disabled={addApp.isPending || !appName || !appEmail}>
                  <MousePointerClick className="h-4 w-4" /> Add application
                </Button>
              </div>
              {job.applications && job.applications.length > 0 ? (
                <div className="overflow-hidden rounded-md border bg-background">
                  {job.applications.map((a) => (
                    <div key={a.id} className="flex flex-wrap items-center gap-3 border-b px-3 py-2 last:border-b-0">
                      <div className="flex-1">
                        <div className="text-sm font-medium">{a.applicantName}</div>
                        <div className="text-xs text-muted-foreground">{a.email}{a.phone ? ` · ${a.phone}` : ''}</div>
                      </div>
                      <StatusBadge status={a.status} />
                      <select
                        className={`${selectCls} h-8 w-36`}
                        value={a.status}
                        onChange={(e) => updateStatus.mutate({ id: a.id, status: e.target.value as ApplicationStatus })}
                      >
                        {APP_STATUSES.map((s) => <option key={s} value={s}>{TitleCase(s)}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No applications for this posting yet.</p>
              )}
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}