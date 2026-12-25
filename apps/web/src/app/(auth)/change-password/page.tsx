'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, ApiError, getAccessToken } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { homeForRole } from '@/lib/home';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const EMPTY = { current: '', next: '', again: '' };
const FIELDS = [
  { key: 'current', label: 'Current password', auto: 'current-password' },
  { key: 'next', label: 'New password (at least 8 characters)', auto: 'new-password' },
  { key: 'again', label: 'New password again', auto: 'new-password' },
] as const;

export default function ChangePasswordPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, logout } = useAuth();
  const [v, setV] = useState(EMPTY);

  useEffect(() => {
    if (getAccessToken()) return;
    logout();
    router.replace('/login');
  }, [logout, router]);

  const change = useMutation({
    mutationFn: () =>
      api('/api/v1/auth/password/change', {
        method: 'POST',
        body: { currentPassword: v.current, newPassword: v.next },
      }),
    onSuccess: () => {
      toast.success('Password changed');
      if (!user) return router.replace('/');
      queryClient.setQueryData(['me'], { ...user, mustChangePassword: false });
      router.replace(homeForRole(user.roles));
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not change the password'),
  });

  return (
    <Card>
      <CardHeader className="text-center">
        <CardTitle className="text-2xl">Choose your own password</CardTitle>
        <CardDescription>
          {user?.mustChangePassword
            ? 'You signed in with a starting password. Change it to continue.'
            : 'Change the password of your account.'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (v.next.length < 8) return toast.error('The new password needs at least 8 characters');
            if (v.next !== v.again) return toast.error('The two new passwords are not the same');
            if (!change.isPending) change.mutate();
          }}
        >
          {FIELDS.map((f) => (
            <div key={f.key} className="space-y-2">
              <Label htmlFor={f.key}>{f.label}</Label>
              <Input
                id={f.key}
                type="password"
                autoComplete={f.auto}
                required
                value={v[f.key]}
                onChange={(e) => setV((old) => ({ ...old, [f.key]: e.target.value }))}
              />
            </div>
          ))}
          <Button type="submit" className="w-full" disabled={change.isPending}>
            {change.isPending ? 'Saving...' : 'Change password'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            onClick={() => {
              logout();
              router.replace('/login');
            }}
          >
            Sign out
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
