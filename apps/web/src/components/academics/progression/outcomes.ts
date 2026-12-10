export const OUTCOMES = ['PROMOTED', 'CONDITIONAL', 'PROBATION', 'REPEAT', 'PENDING'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const OUTCOME_LABEL: Record<Outcome, string> = {
  PROMOTED: 'Promoted',
  CONDITIONAL: 'Conditional promotion',
  PROBATION: 'Academic probation',
  REPEAT: 'Repeat semester',
  PENDING: 'Pending review',
};

export const RUN_STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Under review',
  SUBMITTED: 'Awaiting approval',
  APPROVED: 'Approved',
  EXECUTING: 'Executing',
  EXECUTED: 'Executed',
  CANCELLED: 'Cancelled',
};
