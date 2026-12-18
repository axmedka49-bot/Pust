'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { assetList } from '@/lib/academics';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ClearanceBadge } from '@/components/finance/clearance-badge';
import type { ClearanceStatus } from '@/lib/finance-api';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface AuditRow {
  id: string;
  studentId: string;
  name: string;
  program: string | null;
  currentRegistrations: number;
  eligible: boolean;
  financialClearance?: ClearanceStatus;
  financialBalance?: number;
  financiallyBlocked?: boolean;
  requirements: {
    totalRequiredCourses: number;
    completedRequiredCourses: number;
    missingCourses: string[];
    earnedCredits: number;
    requiredCredits: number;
    earnedCreditsMet: boolean;
  };
}

export default function GraduationAuditPage() {
  const [programId, setProgramId] = useState('');
  const programs = useQuery({ queryKey: ['academics-refs-programs'], queryFn: () => assetList('programs') });

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['graduation-audit', programId],
    queryFn: () =>
      api<{ data: AuditRow[]; meta: { total: number; eligible: number; ineligible: number } }>(
        `/api/v1/academics/graduation-audit${programId ? `?programId=${programId}` : ''}`,
      ),
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="Graduation Audit"
        description="Assess student progress against program requirements."
        backHref="/academics"
        backLabel="Academic Admin"
        actions={
          <div className="flex items-center gap-2">
            <select value={programId} onChange={(e) => setProgramId(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="">All programs</option>
              {(programs.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <Badge variant="outline">{data?.meta.eligible ?? 0} eligible / {data?.meta.total ?? 0}</Badge>
          </div>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="h-5 w-5" /> Audit results
          </CardTitle>
          <CardDescription>Eligible means all required courses passed and credit requirement met.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-20" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-sm text-destructive">Failed to load audit.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Program</TableHead>
                  <TableHead>Requirements</TableHead>
                  <TableHead>Registrations</TableHead>
                  <TableHead>Fees</TableHead>
                  <TableHead>Status</TableHead>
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
                      <div className="text-sm">
                        {a.requirements.completedRequiredCourses}/{a.requirements.totalRequiredCourses} required courses
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {a.requirements.earnedCredits}/{a.requirements.requiredCredits} credits
                        {a.requirements.missingCourses.length > 0 ? ` · missing: ${a.requirements.missingCourses.join(', ')}` : ''}
                      </div>
                    </TableCell>
                    <TableCell>{a.currentRegistrations}</TableCell>
                    <TableCell>
                      {a.financialClearance ? <ClearanceBadge status={a.financialClearance} /> : '—'}
                      {a.financiallyBlocked ? <div className="text-xs text-destructive">{(a.financialBalance ?? 0).toFixed(2)} owed</div> : null}
                    </TableCell>
                    <TableCell>
                      {a.eligible ? (
                        <Badge className="gap-1"><CheckCircle2 className="h-3 w-3" /> Eligible</Badge>
                      ) : (
                        <Badge variant="secondary" className="gap-1"><XCircle className="h-3 w-3" /> In progress</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <div className="mt-4">
            <button onClick={() => refetch()} disabled={isFetching} className="text-sm text-primary hover:underline disabled:opacity-50">
              {isFetching ? 'Refreshing…' : 'Re-run audit'}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}