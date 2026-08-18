'use client';

import { PageHeading } from '@/components/page-heading';
import { UsersTab } from '@/components/rbac/users-tab';

export default function AdminUsersPage() {
  return (
    <div className="space-y-6">
      <PageHeading
        title="Users"
        description="Create accounts, edit user details, and assign roles."
        backHref="/dashboard"
        backLabel="Dashboard"
      />
      <UsersTab />
    </div>
  );
}