'use client';

import dynamic from 'next/dynamic';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { homeForRole } from '@/lib/home';
import { useAuth } from '@/lib/auth-context';
import { RoleKey } from '@university-erp/shared';
import { Skeleton } from '@/components/ui/skeleton';
import { PageLoader } from '@/components/ui/loading-spinner';

const ExecutiveDashboard = dynamic(() => import('@/components/dashboard/executive-dashboard').then(m => ({ default: m.ExecutiveDashboard })), { loading: () => <PageLoader message="Loading dashboard..." /> });
const RegistrarDashboard = dynamic(() => import('@/components/dashboard/registrar-dashboard').then(m => ({ default: m.RegistrarDashboard })), { loading: () => <PageLoader message="Loading dashboard..." /> });
const FinanceDashboard = dynamic(() => import('@/components/dashboard/finance-dashboard').then(m => ({ default: m.FinanceDashboard })), { loading: () => <PageLoader message="Loading dashboard..." /> });
const HrDashboard = dynamic(() => import('@/components/dashboard/hr-dashboard').then(m => ({ default: m.HrDashboard })), { loading: () => <PageLoader message="Loading dashboard..." /> });
const AreaDashboard = dynamic(() => import('@/components/dashboard/area-dashboard').then(m => ({ default: m.AreaDashboard })), { loading: () => <PageLoader message="Loading dashboard..." /> });

function roleDashboard(roles: RoleKey[]): 'executive' | 'registrar' | 'finance' | 'hr' | 'dean' {
  if (roles.includes(RoleKey.FINANCE_OFFICER)) return 'finance';
  if (roles.includes(RoleKey.HR_OFFICER)) return 'hr';
  if (roles.includes(RoleKey.REGISTRAR)) return 'registrar';
  // An institution administrator who is also a Dean still sees the whole institution.
  const wide = roles.includes(RoleKey.SUPER_ADMIN) || roles.includes(RoleKey.INSTITUTION_ADMIN);
  if (!wide && (roles.includes(RoleKey.FACULTY_DEAN) || roles.includes(RoleKey.DEPARTMENT_HEAD))) return 'dean';
  return 'executive';
}

const SUBTITLES: Record<string, string> = {
  executive: 'Institution-wide performance at a glance.',
  registrar: 'Admissions, enrolment and academic performance.',
  finance: 'Invoices, collections and what students still owe.',
  hr: 'Workforce, leave and performance at a glance.',
  dean: 'Students and results in your faculty or department.',
};

export default function DashboardPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // This page is for administrators; everyone else belongs on their own home page.
  const home = user ? homeForRole(user.roles) : '/';
  const misplaced = mounted && !isLoading && home !== '/dashboard';
  useEffect(() => {
    if (misplaced) router.replace(home);
  }, [misplaced, home, router]);

  if (!mounted || isLoading || misplaced) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-4 md:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-80" />
      </div>
    );
  }

  const roles = user?.roles ?? [];
  const kind = roleDashboard(roles);

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          Welcome back, {user?.firstName} 👋
        </h1>
        <p className="text-sm text-muted-foreground">{SUBTITLES[kind]}</p>
      </div>

      {kind === 'executive' && <ExecutiveDashboard />}
      {kind === 'registrar' && <RegistrarDashboard />}
      {kind === 'finance' && <FinanceDashboard />}
      {kind === 'hr' && <HrDashboard />}
      {kind === 'dean' && <AreaDashboard />}
    </motion.div>
  );
}
