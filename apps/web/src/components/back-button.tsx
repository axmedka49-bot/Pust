'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/auth-context';
import { homeForRole } from '@/lib/home';

interface BackButtonProps {
  /** Fallback destination when there is no browser history to go back to. */
  href?: string;
  label?: string;
  className?: string;
}

/** A "Back" button that prefers browser history and falls back to href. */
export function BackButton({ href = '/dashboard', label = 'Back', className }: BackButtonProps) {
  const router = useRouter();
  const { user } = useAuth();

  const goBack = () => {
    if (window.history.length > 1) {
      router.back();
    } else {
      // "/dashboard" means "my home", which differs by role.
      router.push(href === '/dashboard' && user ? homeForRole(user.roles) : href);
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={goBack}
      className={cn('gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground', className)}
    >
      <ArrowLeft className="h-4 w-4" />
      {label}
    </Button>
  );
}