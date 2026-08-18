'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import Link from 'next/link';
import { ApiError, api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const schema = z.object({ newPassword: z.string().min(8, 'At least 8 characters') });
type FormValues = z.infer<typeof schema>;

function ResetFormInner() {
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    try {
      await api('/api/v1/auth/password/reset', {
        method: 'POST',
        body: { token, newPassword: values.newPassword },
        isPublic: true,
        allowRefresh: false,
      });
      setDone(true);
      toast.success('Password updated. Sign in with your new password.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Reset failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return <CardDescription className="text-destructive">Invalid or missing reset token.</CardDescription>;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Set a new password</CardTitle>
        <CardDescription>{done ? 'Done!' : 'Your password must be at least 8 characters.'}</CardDescription>
      </CardHeader>
      {!done && (
        <form onSubmit={handleSubmit(onSubmit)}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="newPassword">New password</Label>
              <Input id="newPassword" type="password" {...register('newPassword')} />
              {errors.newPassword && <p className="text-xs text-destructive">{errors.newPassword.message}</p>}
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Resetting...' : 'Reset password'}
            </Button>
          </CardContent>
        </form>
      )}
    </Card>
  );
}

export function ResetPasswordForm() {
  return (
    <Suspense fallback={<CardDescription>Loading...</CardDescription>}>
      <ResetFormInner />
    </Suspense>
  );
}