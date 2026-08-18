'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, KeyRound, Plus, Save, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import {
  createRole,
  listRoles,
  permissionCatalog,
  updateRole,
  assignRolePermissions,
  RbacRole,
} from '@/lib/rbac-api';
import { PermissionKey } from '@university-erp/shared';
import { cn } from '@/lib/utils';

export function RolesTab() {
  const queryClient = useQueryClient();
  const { data: roles, isLoading, isError, error } = useQuery({
    queryKey: ['rbac-roles'],
    queryFn: listRoles,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [saved, setSaved] = useState(false);

  const selected = roles?.find((r) => r.id === selectedId) ?? null;
  const catalog = permissionCatalog();
  const allKeys = catalog.flatMap((g) => g.permissions.map((p) => p.key));

  const select = (role: RbacRole) => {
    setSelectedId(role.id);
    setDraft(role.permissions.map((p) => p.key));
    setEditName(role.name);
    setEditDesc(role.description ?? '');
    setCreating(false);
    setSaved(false);
  };

  const savePermissions = useMutation({
    mutationFn: () => assignRolePermissions(selectedId!, draft as PermissionKey[]),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rbac-roles'] });
      setSaved(true);
    },
  });

  const saveInfo = useMutation({
    mutationFn: () => updateRole(selectedId!, { name: editName, description: editDesc }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['rbac-roles'] });
      setSaved(true);
    },
  });

  const create = useMutation({
    mutationFn: () => createRole({ key: newKey, name: newName, description: newDesc }),
    onSuccess: (role) => {
      queryClient.invalidateQueries({ queryKey: ['rbac-roles'] });
      setCreating(false);
      setNewKey('');
      setNewName('');
      setNewDesc('');
      select(role);
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (isError || !roles) {
    return <p className="text-sm text-destructive">Failed to load roles. {(error as Error)?.message}</p>;
  }

  const hasDirty =
    selected && (draft.join(',') !== selected.permissions.map((p) => p.key).join(',') || editName !== selected.name || editDesc !== (selected.description ?? ''));

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5" /> System roles
            </CardTitle>
            <CardDescription>Select a role to edit its permissions.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1">
              {roles.map((role) => (
                <li key={role.id}>
                  <button
                    type="button"
                    onClick={() => select(role)}
                    className={cn(
                      'w-full rounded-md px-3 py-2 text-left text-sm font-medium transition-colors',
                      selectedId === role.id ? 'bg-primary text-primary-foreground' : 'hover:bg-accent',
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span>{role.name}</span>
                      <span className="text-xs opacity-70">{role.permissions.length}</span>
                    </span>
                    {role.system ? (
                      <span className="mt-0.5 block text-xs opacity-60">System role</span>
                    ) : (
                      <span className="mt-0.5 block text-xs opacity-60">Custom</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" /> Create role
            </CardTitle>
            <CardDescription>Add a custom role, then grant permissions below.</CardDescription>
          </CardHeader>
          <CardContent>
            {creating ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="role-key">Key</Label>
                  <Input id="role-key" value={newKey} placeholder="LIBRARIAN" onChange={(e) => setNewKey(e.target.value.toUpperCase())} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="role-name">Display name</Label>
                  <Input id="role-name" value={newName} placeholder="Librarian" onChange={(e) => setNewName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="role-desc">Description</Label>
                  <Input id="role-desc" value={newDesc} placeholder="Manages the library" onChange={(e) => setNewDesc(e.target.value)} />
                </div>
                <Button
                  className="w-full"
                  size="sm"
                  disabled={!newKey || !newName}
                  onClick={() => create.mutate()}
                >
                  {create.isPending ? 'Creating…' : 'Create'}
                </Button>
                <Button variant="ghost" size="sm" className="w-full" onClick={() => setCreating(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button variant="outline" size="sm" className="w-full" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> New role
              </Button>
            )}
            {create.isError ? <p className="mt-2 text-xs text-destructive">{(create.error as Error).message}</p> : null}
          </CardContent>
        </Card>
      </div>

      <div className="space-y-6">
        {!selected ? (
          <Card>
            <CardContent className="py-16 text-center text-sm text-muted-foreground">
              <KeyRound className="mx-auto mb-2 h-8 w-8" />
              Select a role to edit its permission matrix.
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5" /> {selected.name}
                  <Badge variant={selected.system ? 'default' : 'secondary'}>
                    {selected.system ? 'System' : 'Custom'}
                  </Badge>
                  {saved ? (
                    <span className="flex items-center gap-1 text-sm text-emerald-600">
                      <Check className="h-4 w-4" /> Saved
                    </span>
                  ) : null}
                </CardTitle>
                <CardDescription>{selected.description ?? 'No description'}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="edit-name">Display name</Label>
                  <Input id="edit-name" value={editName} onChange={(e) => setEditName(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-desc">Description</Label>
                  <Input id="edit-desc" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="h-5 w-5" /> Permission matrix
                </CardTitle>
                <CardDescription>
                  {draft.length} / {allKeys.length} permissions granted.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {catalog.map((group) => (
                  <div key={group.category}>
                    <p className="mb-2 text-sm font-semibold">{group.category}</p>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {group.permissions.map((p) => {
                        const checked = draft.includes(p.key);
                        return (
                          <button
                            key={p.key}
                            type="button"
                            onClick={() =>
                              setDraft((d) => (checked ? d.filter((k) => k !== p.key) : [...d, p.key]))
                            }
                            className={cn(
                              'flex items-start gap-2 rounded-md border p-2.5 text-left text-xs transition-colors',
                              checked ? 'border-primary bg-primary/5' : 'hover:bg-accent',
                            )}
                          >
                            <span
                              className={cn(
                                'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                                checked ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
                              )}
                            >
                              {checked ? <Check className="h-3 w-3" /> : null}
                            </span>
                            <span>
                              <span className="block font-medium">{p.name}</span>
                              <span className="block text-[11px] text-muted-foreground">{p.key}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="flex items-center gap-3 border-t pt-4">
                  <Button
                    onClick={() => savePermissions.mutate()}
                    disabled={savePermissions.isPending || !selected}
                  >
                    <Save className="h-4 w-4" />
                    {savePermissions.isPending ? 'Saving…' : 'Save permissions'}
                  </Button>
                  <Button variant="outline" onClick={() => saveInfo.mutate()} disabled={saveInfo.isPending || !hasDirty}>
                    {saveInfo.isPending ? 'Saving…' : 'Save details'}
                  </Button>
                  {savePermissions.isError ? (
                    <span className="text-sm text-destructive">{(savePermissions.error as Error).message}</span>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}