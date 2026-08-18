'use client';

import { ShieldAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useAuth } from '@/lib/auth-context';

export default function AccessRequiredPage() {
  const { logout } = useAuth();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.replace('/login');
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5" /> Roles required
        </CardTitle>
        <CardDescription>Access is pending role assignment.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        <p>Your account has no roles assigned, and roles are required to access the system.</p>
        <p>Contact an administrator to request access. Once a role is assigned, sign in again to continue.</p>
      </CardContent>
      <CardFooter>
        <Button className="w-full" onClick={handleLogout}>
          Sign out
        </Button>
      </CardFooter>
    </Card>
  );
}