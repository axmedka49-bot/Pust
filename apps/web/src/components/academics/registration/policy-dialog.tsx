'use client';

import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { Field, Row } from '@/lib/academics';
import { FormDialog } from '@/components/data/form-dialog';

const FIELDS: Field[] = [
  { name: 'requireFinancialClearance', label: 'Require financial clearance', type: 'boolean' },
  { name: 'allowedBalance', label: 'Overdue balance still allowed', type: 'number' },
  { name: 'enforceRegistrationWindow', label: 'Only within registration dates', type: 'boolean' },
  { name: 'requireBatch', label: 'Student must be in a batch', type: 'boolean' },
  { name: 'retakeFlatFee', label: 'Retake fee per course', type: 'number' },
  { name: 'retakeFeePerCredit', label: 'Retake fee per credit (added to the above)', type: 'number' },
  { name: 'maxCourseAttempts', label: 'Attempts allowed per course (0 = no limit)', type: 'number' },
  { name: 'allowPassedRetake', label: 'Allow retaking passed courses', type: 'boolean' },
];
const URL = '/api/v1/academics/semester-registrations/policy';

export function PolicyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const policy = useQuery({ queryKey: ['registration-policy'], queryFn: () => api<Row>(URL), enabled: open });
  const save = useMutation({
    mutationFn: (v: Row) =>
      api(URL, {
        method: 'PUT',
        body: {
          requireFinancialClearance: v.requireFinancialClearance,
          allowedBalance: Number(v.allowedBalance) || 0,
          enforceRegistrationWindow: v.enforceRegistrationWindow,
          requireBatch: v.requireBatch,
          retakeFlatFee: Number(v.retakeFlatFee) || 0,
          retakeFeePerCredit: Number(v.retakeFeePerCredit) || 0,
          maxCourseAttempts: Number(v.maxCourseAttempts) || 0,
          allowPassedRetake: v.allowPassedRetake,
        },
      }),
    onSuccess: () => {
      toast.success('Registration policy saved');
      qc.invalidateQueries({ queryKey: ['registration-policy'] });
      qc.invalidateQueries({ queryKey: ['registration-candidates'] });
      onClose();
    },
  });
  useEffect(() => {
    if (open && policy.isError) toast.error((policy.error as Error).message);
  }, [open, policy.isError, policy.error]);

  return (
    <FormDialog
      // Opens once the current values are known, so defaults never overwrite them.
      open={open && Boolean(policy.data)}
      title="Registration policy"
      fields={FIELDS}
      record={policy.data ?? null}
      pending={save.isPending}
      error={save.isError ? (save.error as Error).message : null}
      onClose={onClose}
      onSubmit={(values) => save.mutate(values)}
    />
  );
}
