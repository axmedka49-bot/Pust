'use client';

import { useState } from 'react';
import { PageHeading } from '@/components/page-heading';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RolesTab } from '@/components/rbac/roles-tab';
import { UsersTab } from '@/components/rbac/users-tab';

export default function AdminPermissionsPage() {
  const [tab, setTab] = useState('roles');

  return (
    <div className="space-y-6">
      <PageHeading
        title="Roles & Permissions"
        description="Manage system roles, the permission matrix, and which roles each user holds."
        backHref="/dashboard"
        backLabel="Dashboard"
      />

      <Tabs value={tab} onValueChange={setTab}>
        <div className="overflow-x-auto rounded-lg border bg-muted p-1">
          <TabsList className="w-max">
            <TabsTrigger value="roles">Roles & Permissions</TabsTrigger>
            <TabsTrigger value="users">User Assignment</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="roles">
          <RolesTab />
        </TabsContent>
        <TabsContent value="users">
          <UsersTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
