'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { clearAuthedCookie } from '@/lib/auth-cookie';
import { homeForRole } from '@/lib/home';

/** Sends each person to the home page for their role, or to sign in. */
export default function Index() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (user) {
      router.replace(homeForRole(user.roles));
    } else {
      // No valid session: remove the marker so the sign-in page is not redirected away.
      clearAuthedCookie();
      router.replace('/login');
    }
  }, [user, isLoading, router]);

  return null;
}
