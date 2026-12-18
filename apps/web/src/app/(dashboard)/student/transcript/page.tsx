'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { download } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Download, Gauge } from 'lucide-react';
import { getMyTranscript } from '@/lib/student-portal-api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PageHeading } from '@/components/page-heading';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function gradeVariant(g?: string | null): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (!g) return 'secondary';
  if (g.startsWith('A')) return 'default';
  if (g.startsWith('B')) return 'secondary';
  return 'destructive';
}

export default function StudentTranscriptPage() {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['my-transcript'],
    queryFn: getMyTranscript,
  });
  const pdf = useMutation({
    mutationFn: () => download('/api/v1/students/me/transcript/pdf', 'transcript.pdf'),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="GPA & Transcript"
        description="Cumulative performance summary."
        backHref="/student"
        backLabel="Dashboard"
      />

      {data?.withheld ? (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{data.message}</div>
      ) : null}

      <Button variant="outline" disabled={pdf.isPending || data?.withheld} onClick={() => pdf.mutate()}>
        <Download /> Download PDF
      </Button>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-6">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Gauge className="h-4 w-4" /> Cumulative GPA
            </p>
            <p className="mt-2 text-3xl font-semibold">{data?.gpa ?? '—'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-muted-foreground">Total credits</p>
            <p className="mt-2 text-3xl font-semibold">{data?.totalCredits ?? '—'}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <p className="text-sm text-muted-foreground">Program / Courses</p>
            <p className="mt-2 text-3xl font-semibold">{data?.results.length ?? '—'}</p>
            <p className="mt-1 text-xs text-muted-foreground">{data?.program ?? ''}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{data?.name ?? 'Transcript'}</CardTitle>
          <CardDescription>Completed courses and achieved grades.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-sm text-destructive">Failed to load transcript. {(error as Error).message}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Course</TableHead>
                  <TableHead>Credits</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Grade</TableHead>
                  <TableHead>Points</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.results.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs text-primary">{r.course.code}</TableCell>
                    <TableCell className="font-medium">{r.course.title}</TableCell>
                    <TableCell>{r.credits}</TableCell>
                    <TableCell>{r.score}</TableCell>
                    <TableCell>
                      <Badge variant={gradeVariant(r.grade)}>{r.grade}</Badge>
                    </TableCell>
                    <TableCell>{r.points.toFixed(1)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}