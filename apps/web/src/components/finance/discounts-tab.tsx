'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgePercent, Plus } from 'lucide-react';
import { createDiscount, listDiscounts, updateDiscount, type Discount } from '@/lib/finance-api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Pager, usePaged } from './pager';
import { StatusBadge, CardShell, TableShell, TitleCase, fmt, selectCls } from './shared';
import { TableRow, TableCell } from '@/components/ui/table';

export function DiscountsTab() {
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [value, setValue] = useState('');
  const [applyTo, setApplyTo] = useState('ALL');

  const list = useQuery({ queryKey: ['finance-discounts'], queryFn: () => listDiscounts() });
  const { rows: discountRows, pager } = usePaged(list.data ?? [], 'discounts');
  const invalidate = () => qc.invalidateQueries({ queryKey: ['finance-discounts'] });

  const create = useMutation({
    mutationFn: () => createDiscount({ code, name, description: description || undefined, type, value: Number(value), applyTo: applyTo as 'ALL' }),
    onSuccess: () => {
      setCode('');
      setName('');
      setDescription('');
      setValue('');
      invalidate();
    },
  });

  const toggle = useMutation({
    mutationFn: (d: Discount) => updateDiscount(d.id, { active: !d.active }),
    onSuccess: invalidate,
  });

  return (
    <div className="space-y-6">
      <CardShell title="Create discount" description="Percentage or fixed-value discounts applied to tuition billing." icon={<Plus className="h-5 w-5" />}>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="space-y-1.5">
            <Label>Code</Label>
            <Input placeholder="SIBLING-10" value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Name</Label>
            <Input placeholder="Sibling Discount" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <select value={type} onChange={(e) => setType(e.target.value as 'PERCENTAGE' | 'FIXED')} className={selectCls}>
              <option value="PERCENTAGE">Percentage</option>
              <option value="FIXED">Fixed amount</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>{type === 'PERCENTAGE' ? 'Value (%)' : 'Value ($)'}</Label>
            <Input type="number" min="0" placeholder={type === 'PERCENTAGE' ? '10' : '200'} value={value} onChange={(e) => setValue(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Applies to</Label>
            <select value={applyTo} onChange={(e) => setApplyTo(e.target.value)} className={selectCls}>
              <option value="ALL">All students</option>
              <option value="PROGRAM">Program</option>
              <option value="FACULTY">Faculty</option>
              <option value="DEPARTMENT">Department</option>
            </select>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Input placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} className="max-w-md" />
          <Button size="sm" onClick={() => create.mutate()} disabled={create.isPending || !code || !name || !value}>
            {create.isPending ? 'Saving…' : 'Create discount'}
          </Button>
          {create.isError ? <span className="text-sm text-destructive">{(create.error as Error).message}</span> : null}
        </div>
      </CardShell>

      <CardShell title="Discounts" icon={<BadgePercent className="h-5 w-5" />}>
        <div className="overflow-x-auto">
          <TableShell loading={list.isLoading} error={list.error as Error} headers={['Code', 'Name', 'Type', 'Value', 'Scope', 'Status', '']}>
            {discountRows.map((d: Discount) => (
              <TableRow key={d.id}>
                <TableCell className="font-mono text-sm">{d.code}</TableCell>
                <TableCell>
                  <div className="text-sm font-medium">{d.name}</div>
                  {d.description && <div className="text-xs text-muted-foreground">{d.description}</div>}
                </TableCell>
                <TableCell className="text-sm">{TitleCase(d.type)}</TableCell>
                <TableCell className="text-sm font-medium">{d.type === 'PERCENTAGE' ? `${d.value}%` : fmt(d.value)}</TableCell>
                <TableCell className="text-sm">{TitleCase(d.applyTo)}</TableCell>
                <TableCell><StatusBadge status={d.active ? 'ACTIVE' : 'INACTIVE'} /></TableCell>
                <TableCell>
                  <Button variant="ghost" size="sm" onClick={() => toggle.mutate(d)}>
                    {d.active ? 'Disable' : 'Enable'}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableShell>
        </div>
        <Pager {...pager} />
      </CardShell>
    </div>
  );
}