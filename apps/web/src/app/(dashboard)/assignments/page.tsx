'use client';

import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { listAssignments, AssignmentRow, AssignmentDeadlineStatus } from '@/lib/assignments-api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const STATUSES: (AssignmentDeadlineStatus | '')[] = ['', 'OPEN', 'OVERDUE', 'CLOSED'];

function deadlineVariant(status: AssignmentDeadlineStatus): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'OPEN':
      return 'default';
    case 'OVERDUE':
      return 'destructive';
    default:
      return 'secondary';
  }
}

export default function AssignmentsPage() {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<AssignmentDeadlineStatus | ''>('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['assignments', debounced, status, page],
    queryFn: () => listAssignments({ search: debounced || undefined, status: status || undefined, page }),
    placeholderData: (prev) => prev,
  });

  const resetPage = useCallback(() => setPage(1), []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Assignments</h1>
          <p className="text-sm text-muted-foreground">Assignments, deadlines and submission progress.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by title or course code..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                resetPage();
              }}
              className="w-72 pl-9"
            />
          </div>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as AssignmentDeadlineStatus | '');
              resetPage();
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All deadlines</option>
            <option value="OPEN">Open</option>
            <option value="OVERDUE">Overdue</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" /> Assignment list
          </CardTitle>
          <CardDescription>{isLoading ? 'Loading...' : `${data?.total ?? 0} assignments`}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-10" />
              ))}
            </div>
          ) : isError ? (
            <p className="text-sm text-destructive">Failed to load assignments. {(error as Error).message}</p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Course</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Submissions</TableHead>
                    <TableHead>Graded</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.data ?? []).map((a: AssignmentRow) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <span className="font-mono text-xs text-muted-foreground">{a.course.code}</span>
                      </TableCell>
                      <TableCell>
                        <span className="font-medium">{a.title}</span>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(a.dueAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Badge variant={deadlineVariant(a.deadlineStatus)}>{a.deadlineStatus}</Badge>
                      </TableCell>
                      <TableCell>
                        {a.submittedCount}/{a.totalStudents}
                      </TableCell>
                      <TableCell>
                        {a.gradedCount}/{a.totalStudents}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="mt-4 flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  Page {data?.page ?? 1} of {data?.totalPages ?? 1}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!data || data.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft /> Prev
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!data || data.page >= data.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next <ChevronRight />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}