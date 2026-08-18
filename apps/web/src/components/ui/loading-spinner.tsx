import { cn } from '@/lib/utils';

export function LoadingSpinner({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center justify-center', className)}>
      <div className="relative">
        <div className="h-10 w-10 rounded-full border-4 border-muted" />
        <div className="absolute left-0 top-0 h-10 w-10 animate-spin rounded-full border-4 border-transparent border-t-primary" />
      </div>
    </div>
  );
}

export function PageLoader({ message }: { message?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
      <LoadingSpinner />
      {message && (
        <p className="text-sm text-muted-foreground animate-pulse">{message}</p>
      )}
    </div>
  );
}
