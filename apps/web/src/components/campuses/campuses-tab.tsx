'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, MapPin, Mail, Phone, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { listCampuses, createCampus, updateCampus, deleteCampus, Campus } from '@/lib/campuses';
import { cn } from '@/lib/utils';

export function CampusesTab() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [cName, setCName] = useState('');
  const [cShortName, setCShortName] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');

  const [eName, setEName] = useState('');
  const [eShortName, setEShortName] = useState('');
  const [eAddress, setEAddress] = useState('');
  const [ePhone, setEPhone] = useState('');
  const [eEmail, setEEmail] = useState('');
  const [eActive, setEActive] = useState(true);

  const campusesQuery = useQuery({ queryKey: ['campuses'], queryFn: listCampuses });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['campuses'] });

  const create = useMutation({
    mutationFn: () =>
      createCampus({
        name: cName,
        shortName: cShortName.trim() || undefined,
        address: cAddress.trim() || undefined,
        phone: cPhone.trim() || undefined,
        email: cEmail.trim() || undefined,
      }),
    onSuccess: () => {
      setCName('');
      setCShortName('');
      setCAddress('');
      setCPhone('');
      setCEmail('');
      setShowCreate(false);
      invalidate();
    },
  });

  const saveEdit = useMutation({
    mutationFn: (id: string) =>
      updateCampus(id, {
        name: eName,
        shortName: eShortName.trim() || undefined,
        address: eAddress.trim() || undefined,
        phone: ePhone.trim() || undefined,
        email: eEmail.trim() || undefined,
        active: eActive,
      }),
    onSuccess: () => {
      setEditingId(null);
      invalidate();
    },
  });

  const toggleActive = useMutation({
    mutationFn: (campus: Campus) => updateCampus(campus.id, { active: !campus.active }),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteCampus(id),
    onError: () => {
      invalidate();
    },
    onSuccess: invalidate,
  });

  const beginEdit = (campus: Campus) => {
    setEditingId(campus.id);
    setEName(campus.name);
    setEShortName(campus.shortName ?? '');
    setEAddress(campus.address ?? '');
    setEPhone(campus.phone ?? '');
    setEEmail(campus.email ?? '');
    setEActive(campus.active);
  };

  const campuses = campusesQuery.data ?? [];
  const activeCount = campuses.filter((c) => c.active).length;
  const totalUsers = campuses.reduce((n, c) => n + (c._count?.users ?? 0), 0);
  const totalStudents = campuses.reduce((n, c) => n + (c._count?.studentProfiles ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard icon={<Building2 className="h-5 w-5 text-primary" />} label="Campuses" value={`${activeCount} / ${campuses.length || 0}`} hint="active / total" />
        <SummaryCard icon={<Users className="h-5 w-5 text-primary" />} label="Accounts" value={totalUsers} hint="assigned to a campus" />
        <SummaryCard icon={<Users className="h-5 w-5 text-primary" />} label="Students" value={totalStudents} hint="across campuses" />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" /> Campuses
            </CardTitle>
            <CardDescription>Create and manage institution campuses, sites and facilities.</CardDescription>
          </div>
          {!showCreate && (
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <Plus /> New campus
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {showCreate && (
            <div className="mb-6 rounded-lg border p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Create campus</h3>
                <Button variant="ghost" size="sm" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="c-name">Name</Label>
                  <Input id="c-name" value={cName} onChange={(e) => setCName(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-short">Short name</Label>
                  <Input id="c-short" value={cShortName} onChange={(e) => setCShortName(e.target.value)} placeholder="e.g. MAIN" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-email">Email</Label>
                  <Input id="c-email" type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-phone">Phone</Label>
                  <Input id="c-phone" value={cPhone} onChange={(e) => setCPhone(e.target.value)} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="c-address">Address</Label>
                  <Input id="c-address" value={cAddress} onChange={(e) => setCAddress(e.target.value)} />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <Button size="sm" disabled={!cName || create.isPending} onClick={() => create.mutate()}>
                  {create.isPending ? 'Creating…' : 'Create campus'}
                </Button>
                {create.isError && <p className="text-sm text-destructive">{(create.error as Error)?.message}</p>}
              </div>
            </div>
          )}

          {campusesQuery.isLoading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : campusesQuery.isError ? (
            <p className="text-sm text-destructive">{(campusesQuery.error as Error).message}</p>
          ) : campuses.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No campuses yet. Create one to get started.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Campus</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead className="text-center">Users</TableHead>
                    <TableHead className="text-center">Students</TableHead>
                    <TableHead className="text-center">Staff</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-28">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {campuses.map((campus) => (
                    <FragmentRow
                      key={campus.id}
                      campus={campus}
                      isEditing={editingId === campus.id}
                      savePending={saveEdit.isPending}
                      saveError={saveEdit.isError ? (saveEdit.error as Error).message : null}
                      toggleActivePending={toggleActive.isPending}
                      onToggleActive={() =>
                        confirm(`Toggle campus "${campus.name}" ${campus.active ? 'inactive' : 'active'}?`) &&
                        toggleActive.mutate(campus)
                      }
                      onEdit={() => beginEdit(campus)}
                      onCancelEdit={() => setEditingId(null)}
                      onSaveEdit={() => saveEdit.mutate(campus.id)}
                      onDelete={() => {
                        if (confirm(`Delete campus "${campus.name}"? This only works while nothing is attached to it.`)) {
                          remove.mutate(campus.id);
                        }
                      }}
                      editName={eName}
                      editShortName={eShortName}
                      editAddress={eAddress}
                      editPhone={ePhone}
                      editEmail={eEmail}
                      editActive={eActive}
                      onEditName={setEName}
                      onEditShortName={setEShortName}
                      onEditAddress={setEAddress}
                      onEditPhone={setEPhone}
                      onEditEmail={setEEmail}
                      onEditActive={setEActive}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryCard({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint: string }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 pt-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">{icon}</div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-semibold">{value}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
      </CardContent>
    </Card>
  );
}

interface FragmentRowProps {
  campus: Campus;
  isEditing: boolean;
  savePending: boolean;
  saveError: string | null;
  toggleActivePending: boolean;
  onToggleActive: () => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onDelete: () => void;
  editName: string;
  editShortName: string;
  editAddress: string;
  editPhone: string;
  editEmail: string;
  editActive: boolean;
  onEditName: (v: string) => void;
  onEditShortName: (v: string) => void;
  onEditAddress: (v: string) => void;
  onEditPhone: (v: string) => void;
  onEditEmail: (v: string) => void;
  onEditActive: (v: boolean) => void;
}

function FragmentRow(props: FragmentRowProps) {
  const { campus, isEditing } = props;
  const counts = campus._count ?? { users: 0, studentProfiles: 0, employees: 0, feeStructures: 0, admissionApplications: 0 };
  return (
    <>
      <TableRow className={cn(!campus.active && 'opacity-60')}>
        <TableCell>
          <p className="font-medium">{campus.name}</p>
          <p className="text-xs text-muted-foreground">{campus.shortName ?? '—'}</p>
        </TableCell>
        <TableCell>
          <div className="space-y-0.5 text-sm">
            {campus.email && (
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <Mail className="h-3.5 w-3.5" /> {campus.email}
              </p>
            )}
            {campus.phone && (
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <Phone className="h-3.5 w-3.5" /> {campus.phone}
              </p>
            )}
            {campus.address && (
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <MapPin className="h-3.5 w-3.5" /> {campus.address}
              </p>
            )}
            {!campus.email && !campus.phone && !campus.address && <p className="text-muted-foreground">—</p>}
          </div>
        </TableCell>
        <TableCell className="text-center tabular-nums">{counts.users}</TableCell>
        <TableCell className="text-center tabular-nums">{counts.studentProfiles}</TableCell>
        <TableCell className="text-center tabular-nums">{counts.employees}</TableCell>
        <TableCell>
          <Badge variant={campus.active ? 'default' : 'secondary'}>{campus.active ? 'Active' : 'Inactive'}</Badge>
        </TableCell>
        <TableCell>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" disabled={isEditing} onClick={props.onToggleActive} title="Toggle active">
              <span className={cn('h-2.5 w-2.5 rounded-full', campus.active ? 'bg-green-500' : 'bg-muted-foreground/40')} />
            </Button>
            <Button variant="ghost" size="sm" onClick={props.onEdit} disabled={isEditing}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={props.onDelete} disabled={props.toggleActivePending}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </TableCell>
      </TableRow>
      {isEditing && (
        <TableRow className="bg-muted/40">
          <TableCell colSpan={7} className="p-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Name</Label>
                <Input value={props.editName} onChange={(e) => props.onEditName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Short name</Label>
                <Input value={props.editShortName} onChange={(e) => props.onEditShortName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input type="email" value={props.editEmail} onChange={(e) => props.onEditEmail(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input value={props.editPhone} onChange={(e) => props.onEditPhone(e.target.value)} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Address</Label>
                <Input value={props.editAddress} onChange={(e) => props.onEditAddress(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Status</Label>
                <select
                  value={props.editActive ? 'true' : 'false'}
                  onChange={(e) => props.onEditActive(e.target.value === 'true')}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </select>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Button size="sm" disabled={!props.editName || props.savePending} onClick={props.onSaveEdit}>
                {props.savePending ? 'Saving…' : 'Save'}
              </Button>
              <Button variant="ghost" size="sm" onClick={props.onCancelEdit}>
                Cancel
              </Button>
              {props.saveError && <p className="text-sm text-destructive">{props.saveError}</p>}
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}