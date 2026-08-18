import type { ReactNode } from 'react';
import { BackButton } from '@/components/back-button';

interface PageHeadingProps {
  title: string;
  description?: string;
  /** Fallback destination when there is no browser history. */
  backHref?: string;
  backLabel?: string;
  actions?: ReactNode;
  /** Hide the back button entirely. @default false */
  hideBack?: boolean;
}

/** Consistent page title + optional actions + back navigation. */
export function PageHeading({ title, description, backHref, backLabel = 'Back', actions, hideBack }: PageHeadingProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        {!hideBack && (
          <div className="pt-1">
            <BackButton href={backHref} label={backLabel} />
          </div>
        )}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
          {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}