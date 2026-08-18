import {
  LayoutDashboard,
  Users,
  Building2,
  GraduationCap,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Award,
  Wallet,
  FileText,
  ShieldCheck,
  Settings,
  BadgeDollarSign,
  FileBadge,
  ClipboardList,
  TrendingUp,
  MessageSquare,
  type LucideIcon,
} from 'lucide-react';
import { RoleKey } from '@university-erp/shared';

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Roles allowed to see this item. Empty = everyone authenticated. */
  roles?: RoleKey[];
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

interface NavOptions {
  isAdmin: boolean;
  roles: RoleKey[];
}

function allowed(roles: RoleKey[], allowedRoles?: RoleKey[]): boolean {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  return allowedRoles.some((r) => roles.includes(r));
}

const ADMIN_ROLES = [RoleKey.SUPER_ADMIN, RoleKey.INSTITUTION_ADMIN];

/** Staff/system roles that can use shared operational tools (search, reports, certificates). */
const STAFF_ROLES = [
  RoleKey.SUPER_ADMIN,
  RoleKey.INSTITUTION_ADMIN,
  RoleKey.REGISTRAR,
  RoleKey.FACULTY_DEAN,
  RoleKey.FINANCE_OFFICER,
  RoleKey.HR_OFFICER,
];

/** Role-aware navigation tree for the sidebar. */
export function buildNavigation(options: NavOptions): NavSection[] {
  const { isAdmin, roles } = options;
  const isStudent = roles.includes(RoleKey.STUDENT);
  const isLecturer = roles.includes(RoleKey.LECTURER);
  const isSystemAdmin = allowed(roles, ADMIN_ROLES);

  const sections: NavSection[] = [];

  sections.push({
    label: 'Overview',
    items: [
      ...(isStudent
        ? [{ title: 'My Dashboard', href: '/student', icon: LayoutDashboard }]
        : isLecturer
          ? []
          : [{ title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }]),
    ],
  });

  if (isAdmin || allowed(roles, [RoleKey.REGISTRAR, RoleKey.INSTITUTION_ADMIN])) {
    sections.push({
      label: 'Academics',
      items: [
        { title: 'Students', href: '/students', icon: GraduationCap, roles: [RoleKey.REGISTRAR, RoleKey.INSTITUTION_ADMIN] },
        { title: 'Academic Admin', href: '/academics', icon: BookOpen, roles: [RoleKey.REGISTRAR, RoleKey.INSTITUTION_ADMIN] },
        { title: 'Registrar', href: '/registrar', icon: FileBadge, roles: [RoleKey.REGISTRAR, RoleKey.INSTITUTION_ADMIN] },
        { title: 'Courses', href: '/courses', icon: BookOpen, roles: [RoleKey.REGISTRAR, RoleKey.INSTITUTION_ADMIN] },
        { title: 'Timetable', href: '/timetable', icon: CalendarDays },
        { title: 'Assignments', href: '/assignments', icon: ClipboardCheck, roles: [RoleKey.SUPER_ADMIN, RoleKey.INSTITUTION_ADMIN] },
        { title: 'Examinations', href: '/exams', icon: ClipboardCheck, roles: [RoleKey.REGISTRAR, RoleKey.INSTITUTION_ADMIN] },
      ],
    });
  }

  sections.push({
    label: 'Operations',
    items: [
      { title: 'Finance', href: '/finance', icon: Wallet, roles: [RoleKey.FINANCE_OFFICER, RoleKey.INSTITUTION_ADMIN] },
      { title: 'HR & Payroll', href: '/hr', icon: BadgeDollarSign, roles: [RoleKey.HR_OFFICER, RoleKey.INSTITUTION_ADMIN] },
      { title: 'Reports', href: '/reports', icon: Award, roles: STAFF_ROLES },
      { title: 'Certificates', href: '/certificates', icon: FileBadge, roles: [RoleKey.SUPER_ADMIN, RoleKey.INSTITUTION_ADMIN, RoleKey.REGISTRAR, RoleKey.FACULTY_DEAN] },
    ],
  });

  if (isAdmin || isSystemAdmin) {
    sections.push({
      label: 'Administration',
      items: [
        { title: 'Users', href: '/admin/users', icon: Users },
        { title: 'Roles & Permissions', href: '/admin/permissions', icon: ShieldCheck },
        { title: 'Campuses', href: '/admin/campuses', icon: Building2 },
        { title: 'Audit Logs', href: '/admin/audit', icon: FileText },
        { title: 'Settings', href: '/settings', icon: Settings },
      ],
    });
  }

  if (isLecturer) {
    sections.push({
      label: 'Lecturer',
      items: [
        { title: 'Dashboard', href: '/lecturer', icon: LayoutDashboard },
        { title: 'My Courses', href: '/lecturer/courses', icon: BookOpen },
        { title: 'Timetable', href: '/lecturer/timetable', icon: CalendarDays },
        { title: 'Attendance', href: '/lecturer/attendance', icon: ClipboardCheck },
        { title: 'Assignments', href: '/lecturer/assignments', icon: FileText },
        { title: 'Grade Entry', href: '/lecturer/grade-entry', icon: ClipboardList },
        { title: 'Student Progress', href: '/lecturer/progress', icon: TrendingUp },
        { title: 'Messaging', href: '/lecturer/messaging', icon: MessageSquare },
      ],
    });
  }

  if (roles.includes(RoleKey.FACULTY_DEAN)) {
    sections.push({
      label: 'Faculty',
      items: [
        { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
        { title: 'Students', href: '/students', icon: GraduationCap },
        { title: 'Courses', href: '/courses', icon: BookOpen },
        { title: 'Timetable', href: '/timetable', icon: CalendarDays },
        { title: 'Reports', href: '/reports', icon: TrendingUp },
      ],
    });
  }

  if (isStudent) {
    sections.push({
      label: 'Student',
      items: [
        { title: 'Assignments', href: '/student/assignments', icon: ClipboardCheck },
        { title: 'Courses', href: '/student/courses', icon: BookOpen },
        { title: 'Attendance', href: '/student/attendance', icon: CalendarDays },
        { title: 'Results', href: '/student/results', icon: Award },
        { title: 'Transcript', href: '/student/transcript', icon: FileBadge },
        { title: 'Fees', href: '/student/fees', icon: Wallet },
        { title: 'Notifications', href: '/student/notifications', icon: FileText },
      ],
    });
  }

  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => allowed(roles, item.roles)),
    }))
    .filter((section) => section.items.length > 0);
}
