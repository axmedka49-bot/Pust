'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, KeyRound, Plus, Save, Search, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { assignUserRoles, createUser, listRoles, listUsers, resetUserPassword, updateUser, RbacUser } from '@/lib/rbac-api';
import { RoleKey } from '@university-erp/shared';
import { cn } from '@/lib/utils';

const ROLE_LABELS: Record<string, string> = {
  [RoleKey.SUPER_ADMIN]: 'Super Admin',
  [RoleKey.INSTITUTION_ADMIN]: 'Institution Admin',
  [RoleKey.REGISTRAR]: 'Registrar',
  [RoleKey.FINANCE_OFFICER]: 'Finance Officer',
  [RoleKey.HR_OFFICER]: 'HR Officer',
  [RoleKey.LECTURER]: 'Lecturer',
  [RoleKey.STUDENT]: 'Student',
  [RoleKey.FACULTY_DEAN]: 'Faculty Dean',
  [RoleKey.DEPARTMENT_HEAD]: 'Head of Department',
  [RoleKey.EXAMINATION_OFFICER]: 'Examination Officer',
};

export function UsersTab() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<RbacUser | null>(null);
  const [draftRoles, setDraftRoles] = useState<string[]>([]);
  const [draftStatus, setDraftStatus] = useState('ACTIVE');
  const [newPassword, setNewPassword] = useState('');
  const [resetDone, setResetDone] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [cFirstName, setCFirstName] = useState('');
  const [cLastName, setCLastName] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPassword, setCPassword] = useState('');

  const usersQuery = useQuery({
    queryKey: ['rbac-users', search],
    queryFn: () => listUsers({ search: search || undefined, limit: 100, excludeStudents: true }),
  });
  const rolesQuery = useQuery({ queryKey: ['rbac-roles'], queryFn: listRoles });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['rbac-users'] });

  const users = useMemo(() => usersQuery.data?.data ?? [], [usersQuery.data]);

  const select = (u: RbacUser) => {
    setSelected(u);
    setDraftRoles(u.roles);
    setDraftStatus(u.status);
    setNewPassword('');
    setResetDone(null);
  };

  const generatePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const bytes = crypto.getRandomValues(new Uint32Array(12));
    setNewPassword(Array.from(bytes, (b) => chars[b % chars.length]).join('') + '!7');
    setResetDone(null);
  };

  const reset = useMutation({
    mutationFn: () => resetUserPassword(selected!.id, newPassword),
    onSuccess: () => setResetDone(newPassword),
  });

  const save = useMutation({
    mutationFn: () => Promise.all([
      updateUser(selected!.id, { status: draftStatus }),
      assignUserRoles(selected!.id, draftRoles as RoleKey[]),
    ]),
    onSuccess: () => {
      invalidate();
      setSelected(null);
    },
  });

  const create = useMutation({
    mutationFn: () =>
      createUser({
        email: cEmail,
        password: cPassword,
        firstName: cFirstName,
        lastName: cLastName,
      }),
    onSuccess: () => {
      setCFirstName('');
      setCLastName('');
      setCEmail('');
      setCPassword('');
      setShowCreate(false);
      invalidate();
    },
  });

  const loading = usersQuery.isLoading || rolesQuery.isLoading;
  const roleOptions = rolesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5" /> User role assignment
            </CardTitle>
            <CardDescription>
              Select an account to update its details, status and assigned roles. Student accounts are
              excluded — roles are not assigned to students.
            </CardDescription>
          </div>
          {!showCreate && (
            <Button size="sm" onClick={() => setShowCreate(true)}>
              <UserPlus /> Create account
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {showCreate && (
            <div className="mb-6 rounded-lg border p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold">Create account</h3>
                <Button variant="ghost" size="sm" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="u-first">First name</Label>
                  <Input id="u-first" value={cFirstName} onChange={(e) => setCFirstName(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="u-last">Last name</Label>
                  <Input id="u-last" value={cLastName} onChange={(e) => setCLastName(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="u-email">Email</Label>
                  <Input id="u-email" type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="u-pass">Password</Label>
                  <Input id="u-pass" type="password" value={cPassword} onChange={(e) => setCPassword(e.target.value)} />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <Button
                  size="sm"
                  disabled={!cFirstName || !cLastName || !cEmail || cPassword.length < 8 || create.isPending}
                  onClick={() => create.mutate()}
                >
                  {create.isPending ? 'Creating…' : <><Plus /> Create account</>}
                </Button>
                {create.isError && <p className="text-sm text-destructive">{(create.error as Error)?.message}</p>}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" /> Accounts
            </CardTitle>
            <CardDescription>
              {users.length} {users.length === 1 ? 'account' : 'accounts'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search by name or email…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {loading ? (
              <div className="space-y-2">
                {[...Array(6)].map((_, i) => (
                  <Skeleton key={i} className="h-12" />
                ))}
              </div>
            ) : usersQuery.isError ? (
              <p className="text-sm text-destructive">{(usersQuery.error as Error).message}</p>
            ) : users.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">No accounts found.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Roles</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Campus</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow
                      key={u.id}
                      onClick={() => select(u)}
                      className={cn(
                        'cursor-pointer',
                        selected?.id === u.id && 'bg-primary/5',
                      )}
                    >
                      <TableCell>
                        <p className="font-medium">
                          {u.firstName} {u.lastName}
                        </p>
                        <p className="text-xs text-muted-foreground">{u.email}</p>
                      </TableCell>
                      <TableCell>
                        <div className="flex max-w-56 flex-wrap gap-1">
                          {u.roles.length === 0 ? (
                            <span className="text-xs text-muted-foreground">None</span>
                          ) : (
                            u.roles.map((r) => (
                              <Badge key={r} variant="secondary">
                                {ROLE_LABELS[r] ?? r}
                              </Badge>
                            ))
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.status === 'ACTIVE' ? 'default' : 'destructive'}>{u.status}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{u.campus?.name ?? '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {selected && (
          <Card className="h-fit">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <KeyRound className="h-5 w-5" /> {selected.firstName} {selected.lastName}
              </CardTitle>
              <CardDescription>{selected.email}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="u-status">Status</Label>
                <select
                  id="u-status"
                  className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value)}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                  <option value="DEACTIVATED">DEACTIVATED</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label>Roles</Label>
                <div className="grid grid-cols-1 gap-2">
                  {roleOptions.map((role) => {
                    const checked = draftRoles.includes(role.key);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() =>
                          setDraftRoles((d) => (checked ? d.filter((k) => k !== role.key) : [...d, role.key]))
                        }
                        className={cn(
                          'flex items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors',
                          checked ? 'border-primary bg-primary/5' : 'hover:bg-accent',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-4 w-4 items-center justify-center rounded border',
                            checked ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
                          )}
                        >
                          {checked ? <Check className="h-3 w-3" /> : null}
                        </span>
                        {role.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 border-t pt-4">
                <Label htmlFor="u-newpass">Reset password</Label>
                <p className="text-xs text-muted-foreground">
                  Sets a new password for this account. Tell the person the new password, they can change it after
                  signing in.
                </p>
                <div className="flex gap-2">
                  <Input
                    id="u-newpass"
                    type="text"
                    autoComplete="off"
                    placeholder="At least 8 characters"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setResetDone(null);
                    }}
                  />
                  <Button type="button" variant="outline" onClick={generatePassword}>
                    Generate
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={newPassword.length < 8 || reset.isPending}
                  onClick={() => reset.mutate()}
                >
                  <KeyRound className="h-4 w-4" />
                  {reset.isPending ? 'Resetting…' : 'Reset password'}
                </Button>
                {resetDone && (
                  <p className="text-sm text-green-600">
                    Password reset for {selected.email}. New password: <span className="font-mono">{resetDone}</span>
                  </p>
                )}
                {reset.isError && <p className="text-sm text-destructive">{(reset.error as Error).message}</p>}
              </div>

              <div className="flex items-center gap-3 border-t pt-4">
                <Button onClick={() => save.mutate()} disabled={save.isPending}>
                  <Save className="h-4 w-4" />
                  {save.isPending ? 'Saving…' : 'Save'}
                </Button>
                <Button variant="ghost" onClick={() => setSelected(null)}>
                  Cancel
                </Button>
                {save.isError && <p className="text-sm text-destructive">{(save.error as Error).message}</p>}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}