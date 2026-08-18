'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Star } from 'lucide-react';
import { getStudent, addGuardian, removeGuardian } from '@/lib/students-api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function GuardiansTab({ studentId }: { studentId: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['student', studentId], queryFn: () => getStudent(studentId) });

  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');

  const invalidate = () => qc.invalidateQueries({ queryKey: ['student', studentId] });

  const add = useMutation({
    mutationFn: () => addGuardian(studentId, { name, relationship, phone: phone || undefined }),
    onSuccess: () => {
      setName('');
      setRelationship('');
      setPhone('');
      invalidate();
    },
  });

  const remove = useMutation({
    mutationFn: (guardianId: string) => removeGuardian(studentId, guardianId),
    onSuccess: invalidate,
  });

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add guardian</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="g-name">Name</Label>
            <Input id="g-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-rel">Relationship</Label>
            <Input id="g-rel" placeholder="Mother, Guardian..." value={relationship} onChange={(e) => setRelationship(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-phone">Phone</Label>
            <Input id="g-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <Button className="w-full" disabled={!name || !relationship || add.isPending} onClick={() => add.mutate()}>
            <Plus /> Add guardian
          </Button>
          {add.isError && <p className="text-xs text-destructive">Could not add guardian.</p>}
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="text-base">Guardians</CardTitle>
        </CardHeader>
        <CardContent>
          {!data?.guardians?.length ? (
            <p className="text-sm text-muted-foreground">No guardians recorded.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Relationship</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.guardians.map((g) => (
                  <TableRow key={g.id}>
                    <TableCell className="flex items-center gap-2 font-medium">
                      {g.name}
                      {g.primaryContact && (
                        <Badge variant="secondary" className="gap-1">
                          <Star className="h-3 w-3" /> Primary
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{g.relationship}</TableCell>
                    <TableCell>{g.phone ?? '—'}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => remove.mutate(g.id)}>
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