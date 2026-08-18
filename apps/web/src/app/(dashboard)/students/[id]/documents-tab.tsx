'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, FileText, Download, CheckCircle2, CircleX } from 'lucide-react';
import { getStudent, addDocument, removeDocument, verifyDocument, downloadStudentDocument } from '@/lib/students-api';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function DocumentsTab({ studentId }: { studentId: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['student', studentId], queryFn: () => getStudent(studentId) });

  const [name, setName] = useState('');
  const invalidate = () => qc.invalidateQueries({ queryKey: ['student', studentId] });

  const add = useMutation({
    mutationFn: () => addDocument(studentId, { name }),
    onSuccess: () => {
      setName('');
      invalidate();
    },
  });

  const verify = useMutation({
    mutationFn: ({ docId, verified }: { docId: string; verified: boolean }) =>
      verifyDocument(studentId, docId, verified),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (docId: string) => removeDocument(studentId, docId),
    onSuccess: invalidate,
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Attach document</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center gap-2">
          <Input
            placeholder="Document name (e.g. Birth Certificate)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button disabled={!name || add.isPending} onClick={() => add.mutate()}>
            <Plus /> Add
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {!data?.documents?.length ? (
            <p className="p-6 text-sm text-muted-foreground">No documents attached.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Document</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Verification</TableHead>
                  <TableHead>Uploaded</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.documents.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="flex items-center gap-2 font-medium">
                      <FileText className="h-4 w-4 text-muted-foreground" /> {d.name}
                      {d.url ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1 text-primary"
                          onClick={() => downloadStudentDocument(d.url!, d.name).catch((e: Error) => toast.error(e.message))}
                        >
                          <Download className="h-3.5 w-3.5" /> File
                        </Button>
                      ) : null}
                    </TableCell>
                    <TableCell>{d.category}</TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        className={`gap-1 ${d.verified ? 'text-primary' : 'text-muted-foreground'}`}
                        onClick={() => verify.mutate({ docId: d.id, verified: !d.verified })}
                      >
                        {d.verified ? <CheckCircle2 className="h-4 w-4" /> : <CircleX className="h-4 w-4" />}
                        {d.verified ? 'Verified' : 'Unverified'}
                      </Button>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(d.uploadedAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => remove.mutate(d.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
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