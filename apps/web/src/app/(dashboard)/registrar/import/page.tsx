'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download } from 'lucide-react';
import { ApiError, download } from '@/lib/api';
import { importStudents, importOptions, previewImport, type ImportTarget } from '@/lib/registrar-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const SELECT = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
const message = (err: unknown) => (err instanceof ApiError ? err.message : 'Something went wrong');

export default function ImportStudentsPage() {
  const queryClient = useQueryClient();
  const [batchId, setBatchId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);

  const options = useQuery({ queryKey: ['import-options'], queryFn: importOptions });
  const batch = options.data?.find((b) => b.id === batchId);
  const target: ImportTarget = { batchId, sectionId: sectionId || undefined, file: file! };

  const preview = useMutation({ mutationFn: previewImport, onError: (err) => toast.error(message(err)) });
  const run = useMutation({
    mutationFn: importStudents,
    onSuccess: (r) => {
      toast.success(`${r.students.length} imported`);
      preview.reset();
      setFile(null);
      setFileKey((k) => k + 1);
      for (const key of ['import-options', 'students', 'batch-detail', 'classes', 'class']) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (err) => toast.error(message(err)),
  });

  const clear = () => {
    preview.reset();
    run.reset();
  };
  const checked = preview.data;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/registrar" className="text-sm text-muted-foreground hover:text-foreground">
          Registrar
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Import students</h1>
        <p className="text-sm text-muted-foreground">
          Add many students at once from an Excel file. Each gets an account, a student number and a place in the batch.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">1. Fill in the template</CardTitle>
          <CardDescription>One student per row. First name, last name and email are required.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="outline"
            onClick={() =>
              download('/api/v1/registrar/students/import/template', 'students-import.xlsx').catch((e) =>
                toast.error(message(e)),
              )
            }
          >
            <Download className="mr-2 h-4 w-4" /> Download template
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">2. Choose where the students go and upload the file</CardTitle>
          <CardDescription>Nothing is saved until you press Import.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 md:grid-cols-3"
            onSubmit={(e) => {
              e.preventDefault();
              run.reset();
              if (!preview.isPending) preview.mutate(target);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="batch">Batch</Label>
              <select
                id="batch"
                required
                className={SELECT}
                value={batchId}
                onChange={(e) => {
                  setBatchId(e.target.value);
                  setSectionId('');
                  clear();
                }}
              >
                <option value="">Select a batch</option>
                {options.data?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.program}){b.free === null ? '' : ` · ${b.free} free`}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="class">Class (optional)</Label>
              <select
                id="class"
                className={SELECT}
                value={sectionId}
                disabled={!batch}
                onChange={(e) => {
                  setSectionId(e.target.value);
                  clear();
                }}
              >
                <option value="">No class yet</option>
                {batch?.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.semester}
                    {c.free === null ? '' : ` · ${c.free} free`}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="file">Excel file</Label>
              <Input
                key={fileKey}
                id="file"
                type="file"
                accept=".xlsx"
                required
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  clear();
                }}
              />
            </div>
            <div className="md:col-span-3">
              <Button type="submit" disabled={!batchId || !file || preview.isPending}>
                {preview.isPending ? 'Checking...' : 'Check file'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {checked && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">3. Check and import</CardTitle>
            <CardDescription>
              {checked.valid} of {checked.rows.length} rows are ready. Rows with a problem are left out.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {checked.blockers.map((b) => (
              <p key={b} className="text-sm font-medium text-destructive">
                {b}
              </p>
            ))}
            <div className="max-h-96 overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Row</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Result</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {checked.rows.map((r) => (
                    <TableRow key={r.row}>
                      <TableCell>{r.row}</TableCell>
                      <TableCell>
                        {r.firstName} {r.lastName}
                      </TableCell>
                      <TableCell>{r.email}</TableCell>
                      <TableCell className={r.errors.length ? 'text-destructive' : 'text-muted-foreground'}>
                        {r.errors.join('. ') || 'Ready'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Button
              disabled={!checked.valid || checked.blockers.length > 0 || run.isPending}
              onClick={() => run.mutate(target)}
            >
              {run.isPending ? 'Importing...' : `Import ${checked.valid} ${checked.valid === 1 ? 'student' : 'students'}`}
            </Button>
          </CardContent>
        </Card>
      )}

      {run.data && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{run.data.students.length} imported</CardTitle>
            <CardDescription>
              They sign in with their email and the password <strong>{run.data.password}</strong>, and must change it the
              first time.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {run.data.placementError && (
              <p className="text-sm font-medium text-destructive">
                The accounts were created but not placed: {run.data.placementError}
              </p>
            )}
            <div className="max-h-96 overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student number</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {run.data.students.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>{s.studentId}</TableCell>
                      <TableCell>{s.name}</TableCell>
                      <TableCell>{s.email}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {run.data.skipped.length > 0 && (
              <ul className="space-y-1 text-sm text-destructive">
                {run.data.skipped.map((s) => (
                  <li key={s.row}>
                    Row {s.row} {s.email}: {s.errors.join('. ')}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
