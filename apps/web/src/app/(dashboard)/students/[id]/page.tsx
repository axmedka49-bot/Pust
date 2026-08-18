'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  KeyRound,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { api } from '@/lib/api';
import { getStudent } from '@/lib/students-api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent } from '@/components/ui/card';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import { GuardiansTab } from './guardians-tab';
import { DocumentsTab } from './documents-tab';
import { MedicalTab } from './medical-tab';
import { AcademicTab } from './academic-tab';
import { ProfileTab } from './profile-tab';

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'ACTIVE':
      return 'default';
    case 'SUSPENDED':
    case 'INACTIVE':
      return 'destructive';
    case 'GRADUATED':
    case 'ALUMNI':
      return 'outline';
    default:
      return 'secondary';
  }
}

export default function StudentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [showResetPw, setShowResetPw] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['student', id],
    queryFn: () => getStudent(id),
  });

  const resetPw = useMutation({
    mutationFn: () =>
      api<{ reset: boolean }>(`/api/v1/users/${data?.user?.id}/reset-password`, {
        method: 'POST',
        body: { newPassword },
      }),
    onSuccess: () => {
      setResetMsg(`Password has been reset successfully.`);
      setNewPassword('');
      setShowResetPw(false);
    },
    onError: (e) => setResetMsg((e as Error).message),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return <p className="text-sm text-destructive">Failed to load student. {(error as Error)?.message}</p>;
  }

  return (
    <div className="space-y-6">
      <Link href="/students" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" /> Back to students
      </Link>

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary text-lg font-semibold text-primary-foreground">
              {data.user.firstName[0]}
              {data.user.lastName[0]}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">
                  {data.user.firstName} {data.user.lastName}
                </h1>
                <Badge variant={statusVariant(data.status)}>{data.status}</Badge>
              </div>
              <p className="font-mono text-sm text-muted-foreground">{data.studentId}</p>
            </div>
          </div>
<div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
              <div className="flex items-center gap-2 text-muted-foreground">
                <ShieldCheck className="h-4 w-4" />
                <span className="text-foreground">{data.program ?? '—'}</span>
              </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <MapPin className="h-4 w-4" />
              <span className="text-foreground">{data.campus?.name ?? '—'}</span>
            </div>
          </div>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => { setShowResetPw(!showResetPw); setResetMsg(null); }}>
              <KeyRound className="mr-1 h-4 w-4" /> Reset Password
            </Button>
          </div>
        </CardContent>
      </Card>

      {resetMsg && (
        <div className={`rounded-md border px-4 py-3 text-sm ${resetMsg.includes('success') ? 'border-green-200 bg-green-50 text-green-700' : 'border-destructive/40 bg-destructive/5 text-destructive'}`}>
          {resetMsg}
        </div>
      )}

      {showResetPw && (
        <Card>
          <CardContent className="p-4 space-y-3">
            <Label htmlFor="new-pw">New password for {data.user.firstName} {data.user.lastName}</Label>
            <div className="flex gap-2">
              <Input
                id="new-pw"
                type="text"
                placeholder="Enter new password (min 8 characters)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="max-w-sm"
              />
              <Button
                onClick={() => resetPw.mutate()}
                disabled={resetPw.isPending || newPassword.length < 8}
              >
                {resetPw.isPending ? 'Resetting…' : 'Set Password'}
              </Button>
              <Button variant="ghost" onClick={() => { setShowResetPw(false); setNewPassword(''); }}>
                Cancel
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              This will immediately change the student&apos;s login password. Share the new password with them securely.
            </p>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="guardians">Guardians ({data.guardians.length})</TabsTrigger>
          <TabsTrigger value="documents">Documents ({data.documents.length})</TabsTrigger>
          <TabsTrigger value="medical">Medical</TabsTrigger>
          <TabsTrigger value="academic">Transfers & Progress</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <ProfileTab studentId={id} />
        </TabsContent>

        <TabsContent value="guardians">
          <GuardiansTab studentId={id} />
        </TabsContent>
        <TabsContent value="documents">
          <DocumentsTab studentId={id} />
        </TabsContent>
        <TabsContent value="medical">
          <MedicalTab studentId={id} />
        </TabsContent>
        <TabsContent value="academic">
          <AcademicTab studentId={id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}