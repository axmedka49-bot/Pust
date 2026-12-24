import { Badge } from '@/components/ui/badge';
import type { ClearancePurpose, ClearanceStatus } from '@/lib/finance-api';

export const CLEARANCE_LABEL: Record<ClearanceStatus, string> = {
  CLEARED: 'Cleared',
  PARTIALLY_CLEARED: 'Partially cleared',
  NOT_CLEARED: 'Not cleared',
  EXEMPTED: 'Exempted',
  SPONSORED: 'Sponsored',
  UNDER_REVIEW: 'Under review',
};

export const PURPOSE_LABEL: Record<ClearancePurpose, string> = {
  REGISTRATION: 'Semester registration',
  EXAMINATION: 'Examinations',
  RESULTS: 'Receiving results',
  ATTENDANCE: 'Recording attendance',
  GRADUATION: 'Graduation',
};

const TONE: Record<ClearanceStatus, string> = {
  CLEARED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  PARTIALLY_CLEARED: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  NOT_CLEARED: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200',
  EXEMPTED: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  SPONSORED: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200',
  UNDER_REVIEW: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200',
};

export function ClearanceBadge({ status }: { status: ClearanceStatus }) {
  return <Badge variant="outline" className={`border-transparent ${TONE[status]}`}>{CLEARANCE_LABEL[status]}</Badge>;
}
