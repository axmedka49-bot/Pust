'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';

export default function ProfilePage() {
  const { user } = useAuth();
  const initials = [user?.firstName, user?.lastName].filter(Boolean).map((s) => s?.[0]).join('') || '?';

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const changePw = useMutation({
    mutationFn: () =>
      api<{ changed: boolean }>('/api/v1/auth/password/change', {
        method: 'POST',
        body: { currentPassword, newPassword },
      }),
    onSuccess: () => {
      setPwMsg({ text: 'Password changed successfully.', ok: true });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    },
    onError: (e) => setPwMsg({ text: (e as Error).message, ok: false }),
  });

  const pwMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;
  const canSubmit = currentPassword.length > 0 && newPassword.length >= 8 && newPassword === confirmPassword;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
      <Card>
        <CardHeader className="flex flex-row items-center gap-4">
          <Avatar className="h-16 w-16">
            <AvatarFallback className="bg-primary text-lg text-primary-foreground">{initials}</AvatarFallback>
          </Avatar>
          <div>
            <CardTitle>
              {user?.firstName} {user?.lastName}
            </CardTitle>
            <CardDescription>{user?.email}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Separator />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase text-muted-foreground">Roles</p>
              <div className="mt-2 flex flex-wrap gap-1">
                {user?.roles.map((role) => (
                  <Badge key={role} variant="secondary">
                    {role}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-muted-foreground">Account status</p>
              <div className="mt-2 flex gap-2">
                <Badge variant={user?.emailVerified ? 'default' : 'secondary'}>
                  {user?.emailVerified ? 'Email verified' : 'Email unverified'}
                </Badge>
                <Badge variant={user?.twoFactorEnabled ? 'default' : 'outline'}>
                  {user?.twoFactorEnabled ? '2FA enabled' : '2FA off'}
                </Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" /> Change Password
          </CardTitle>
          <CardDescription>Update your login password. You must enter your current password to confirm.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {pwMsg && (
            <div className={`rounded-md border px-4 py-3 text-sm ${pwMsg.ok ? 'border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-950 dark:text-green-300' : 'border-destructive/40 bg-destructive/5 text-destructive'}`}>
              {pwMsg.text}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 max-w-lg">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="cur-pw">Current password</Label>
              <Input
                id="cur-pw"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter your current password"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-pw">New password</Label>
              <Input
                id="new-pw"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-pw">Confirm new password</Label>
              <Input
                id="confirm-pw"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
              />
              {pwMismatch && (
                <p className="text-xs text-destructive">Passwords do not match</p>
              )}
            </div>
          </div>
          <Button
            onClick={() => changePw.mutate()}
            disabled={!canSubmit || changePw.isPending}
          >
            {changePw.isPending ? 'Changing…' : 'Change Password'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}