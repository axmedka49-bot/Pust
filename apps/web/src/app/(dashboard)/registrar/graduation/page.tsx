'use client';

import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, XCircle, UserCheck } from 'lucide-react';
import { graduationCandidates, listGraduated, graduateStudent } from '@/lib/registrar-api';
import { assetList } from '@/lib/academics';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ClearanceBadge } from '@/components/finance/clearance-badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeading } from '@/components/page-heading';

export default function GraduationPage() {
  return (
    <div className="space-y-6">
      <PageHeading
        title="Graduation"
        description="Eligibility audit and graduation confirmation."
        backHref="/registrar"
        backLabel="Registrar"
      />
      <Tabs defaultValue="candidates">
        <TabsList>
          <TabsTrigger value="candidates">Candidates</TabsTrigger>
          <TabsTrigger value="graduated">Graduated</TabsTrigger>
        </TabsList>
        <TabsContent value="candidates">
          <CandidatesTab />
        </TabsContent>
        <TabsContent value="graduated">
          <GraduatedTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CandidatesTab() {
  const [programId, setProgramId] = useState('');
  const [selected, setSelected] = useState<{ id: string; name: string; degree?: string; blocked?: boolean; balance?: number } | null>(null);
  const [degree, setDegree] = useState('Bachelor of Science');
  const [classification, setClassification] = useState('');
  const [feeReason, setFeeReason] = useState('');

  const programs = useQuery({ queryKey: ['academics-refs-programs'], queryFn: () => assetList('programs') });
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['registrar-grad-candidates', programId],
    queryFn: () => graduationCandidates(programId || undefined),
  });

  const confirm = useMutation({
    mutationFn: () => graduateStudent(selected!.id, { degree, classification: classification || undefined, clearanceOverrideReason: selected!.blocked ? feeReason : undefined }),
    onSuccess: () => {
      setSelected(null);
      setFeeReason('');
      refetch();
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {data ? `${data.meta.eligible} of ${data.meta.total} students meet all requirements` : 'Loading…'}
        </p>
        <select value={programId} onChange={(e) => setProgramId(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
          <option value="">All programs</option>
          {(programs.data ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : isError ? (
        <p className="text-sm text-destructive">Failed to load candidates.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Program</TableHead>
              <TableHead>Progress</TableHead>
              <TableHead>Fees</TableHead>
              <TableHead>Eligible</TableHead>
              <TableHead className="w-28">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(data?.data ?? []).map((a) => (
              <TableRow key={a.id}>
                <TableCell>
                  <div className="font-medium text-sm">{a.name}</div>
                  <div className="text-xs text-muted-foreground font-mono">{a.studentId}</div>
                </TableCell>
                <TableCell>{a.program ?? '—'}</TableCell>
                <TableCell>
                  <span className="text-sm">
                    {a.requirements.completedRequiredCourses}/{a.requirements.totalRequiredCourses} courses · {a.requirements.earnedCredits}/{a.requirements.requiredCredits} credits
                  </span>
                  {a.requirements.missingCourses.length > 0 && (
                    <div className="text-xs text-muted-foreground">missing: {a.requirements.missingCourses.join(', ')}</div>
                  )}
                </TableCell>
                <TableCell>
                  {a.financialClearance ? <ClearanceBadge status={a.financialClearance} /> : '—'}
                  {a.financiallyBlocked ? <div className="text-xs text-destructive">{(a.financialBalance ?? 0).toFixed(2)} owed</div> : null}
                </TableCell>
                <TableCell>
                  {a.eligible ? (
                    <Badge className="gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Eligible
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="gap-1">
                      <XCircle className="h-3 w-3" /> In progress
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  {a.eligible ? (
                    <Button variant="outline" size="sm" onClick={() => setSelected({ id: a.id, name: a.name, degree: a.program ?? undefined, blocked: a.financiallyBlocked, balance: a.financialBalance })}>
                      <UserCheck className="h-4 w-4" /> Confirm
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {selected ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Award className="h-5 w-5" /> Confirm graduation
            </CardTitle>
            <CardDescription>
              Record {selected.name} as graduated.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {selected.blocked ? (
              <div className="mb-4 space-y-1.5 rounded-md border border-amber-300 bg-amber-50 p-3">
                <p className="text-sm text-amber-900">This student has not cleared fees ({(selected.balance ?? 0).toFixed(2)} owed). Give a reason to graduate them anyway; it is recorded.</p>
                <Input placeholder="Reason for graduating with a balance" value={feeReason} onChange={(e) => setFeeReason(e.target.value)} />
              </div>
            ) : null}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Degree</Label>
                <Input value={degree} onChange={(e) => setDegree(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Classification</Label>
                <Input placeholder="e.g. First Class Honours" value={classification} onChange={(e) => setClassification(e.target.value)} />
              </div>
              <div className="flex items-end gap-2">
                <Button onClick={() => confirm.mutate()} disabled={confirm.isPending || (selected.blocked && feeReason.trim().length < 3)}>
                  {confirm.isPending ? 'Confirming…' : 'Confirm graduation'}
                </Button>
                <Button variant="ghost" onClick={() => setSelected(null)}>
                  Cancel
                </Button>
              </div>
            </div>
            {confirm.isError ? (
              <p className="mt-3 text-sm text-destructive">{(confirm.error as Error).message}</p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function GraduatedTab() {
  const { data, isLoading } = useQuery({ queryKey: ['registrar-graduated'], queryFn: listGraduated });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Award className="h-5 w-5" /> Graduated students
        </CardTitle>
        <CardDescription>{data?.data.length ?? 0} confirmed graduates</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {[...Array(3)].map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Degree</TableHead>
                <TableHead>Classification</TableHead>
                <TableHead>Award date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.data ?? []).map((g) => (
                <TableRow key={g.id}>
                  <TableCell>
                    <div className="font-medium text-sm">
                      {g.studentProfile.user.firstName} {g.studentProfile.user.lastName}
                    </div>
                    <div className="text-xs text-muted-foreground font-mono">{g.studentProfile.studentId}</div>
                  </TableCell>
                  <TableCell>{g.degree ?? '—'}</TableCell>
                  <TableCell>{g.classification ?? '—'}</TableCell>
                  <TableCell>{g.awardDate ? new Date(g.awardDate).toDateString() : '—'}</TableCell>
                </TableRow>
              ))}
              {(data?.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-muted-foreground">
                    No graduates yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}