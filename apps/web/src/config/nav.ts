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
  Landmark,
  UsersRound,
  Clock,
  BarChart3,
  type LucideIcon,
} from 'lucide-react';
import { Permission, RoleKey, type PermissionKey } from '@university-erp/shared';

export interface NavLink {
  title: string;
  href: string;
}

export interface NavItem extends Partial<NavLink> {
  title: string;
  icon: LucideIcon;
  /** Sub-pages. An item has either an href or children. */
  children?: NavLink[];
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

interface NavOptions {
  roles: RoleKey[];
  permissions: PermissionKey[];
}

const link = (title: string, href: string): NavLink => ({ title, href });

/** The academic module's main sections. Shown by permission, not role name. */
function academicItems(can: (p: PermissionKey) => boolean): NavItem[] {
  // Deans and Heads of Department: what they may see and approve in their own area.
  if (!can(Permission.MANAGE_ACADEMIC)) {
    if (!can(Permission.APPROVE_RESULTS)) return [];
    return [
      { title: 'Result approval', icon: ClipboardCheck, href: '/exams' },
      { title: 'Student results', icon: Award, href: '/exams/results' },
      { title: 'Student records', icon: GraduationCap, href: '/registrar/academic-history' },
      { title: 'Academic Reports', icon: BarChart3, href: '/reports/academic' },
    ];
  }
  const items: NavItem[] = [
    { title: 'Academic Dashboard', icon: LayoutDashboard, href: '/academics' },
    {
      title: 'Academic Structure',
      icon: Landmark,
      children: [
        link('Faculties', '/academics/faculties'),
        link('Departments', '/academics/departments'),
        link('Programs', '/academics/programs'),
        link('Academic levels', '/academics/academic-levels'),
      ],
    },
    {
      title: 'Academic Calendar',
      icon: CalendarDays,
      children: [
        link('Academic years', '/academics/academic-years'),
        link('Semesters', '/academics/semesters'),
        link('Calendar events', '/academics/calendar-events'),
      ],
    },
    {
      title: 'Batch Management',
      icon: UsersRound,
      children: [
        link('Batches', '/academics/batches'),
        link('Classes', '/academics/classes'),
        link('Shifts', '/academics/shifts'),
        link('Student transfers', '/academics/student-transfers'),
      ],
    },
    {
      title: 'Curriculum Management',
      icon: BookOpen,
      children: [
        link('Courses', '/academics/courses'),
        link('Course categories', '/academics/categories'),
        link('Curricula', '/academics/curricula'),
        link('Course assignments', '/academics/course-assignments'),
      ],
    },
    {
      title: 'Student Progression',
      icon: TrendingUp,
      children: [
        link('Semester registration', '/academics/semester-registration'),
        link('Course registration', '/academics/registration'),
        link('Semester progression', '/academics/progression'),
        link('Carryover and retakes', '/academics/carryover'),
        link('Grading and rules', '/academics/grading'),
        link('Graduation audit', '/academics/graduation-audit'),
      ],
    },
  ];
  if (can(Permission.MANAGE_TIMETABLE)) {
    items.push({
      title: 'Timetable Management',
      icon: Clock,
      children: [
        link('Overview', '/timetable'),
        link('Weekly view', '/timetable/weekly'),
        link('Calendar view', '/timetable/calendar'),
        link('Scheduling', '/timetable/scheduling'),
        link('Classes', '/timetable/slots'),
        link('Rooms', '/timetable/rooms'),
        link('Conflicts', '/timetable/conflicts'),
      ],
    });
  }
  if (can(Permission.MANAGE_EXAMS)) {
    items.push({
      title: 'Examination Management',
      icon: ClipboardCheck,
      children: [
        link('Marks and results', '/exams'),
        link('Student results', '/exams/results'),
        link('Assignments', '/assignments'),
      ],
    });
  }
  if (can(Permission.VIEW_ACADEMIC_REPORTS)) {
    items.push({
      title: 'Academic Reports',
      icon: BarChart3,
      children: [link('Records and results', '/reports/academic'), link('Analytics', '/reports')],
    });
  }
  return items;
}

/** Permission and role aware navigation tree for the sidebar. */
export function buildNavigation({ roles, permissions }: NavOptions): NavSection[] {
  const can = (p: PermissionKey) => permissions.includes(p);
  const has = (...keys: RoleKey[]) => keys.some((r) => roles.includes(r));
  // Staff who also hold the Student role see the staff menu only, not the student portal.
  const isStudent = has(RoleKey.STUDENT) && !has(RoleKey.SUPER_ADMIN, RoleKey.INSTITUTION_ADMIN);
  const isLecturer = has(RoleKey.LECTURER);
  const sections: NavSection[] = [];
  const add = (label: string, items: NavItem[]) => items.length && sections.push({ label, items });
  const when = (condition: boolean, item: NavItem) => (condition ? [item] : []);

  // Administrators start from the Academic Dashboard (first item of the Academic section),
  // so the generic dashboard is only listed for the other office roles.
  const isAdmin = has(RoleKey.SUPER_ADMIN, RoleKey.INSTITUTION_ADMIN);
  add('Overview', [
    ...when(!isStudent && !isLecturer && !isAdmin, { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard }),
  ]);
  add('Academic', academicItems(can));
  // A lecturer works from the Lecturer section below, even if the role was given extra
  // student-record permissions. Staff who also hold an office role keep these entries.
  const teachingOnly = isLecturer && !has(
    RoleKey.SUPER_ADMIN,
    RoleKey.INSTITUTION_ADMIN,
    RoleKey.REGISTRAR,
    RoleKey.FACULTY_DEAN,
    RoleKey.DEPARTMENT_HEAD,
    RoleKey.EXAMINATION_OFFICER,
  );
  add('Students & registry', [
    ...when(!teachingOnly && can(Permission.MANAGE_STUDENT_RECORDS), { title: 'Students', href: '/students', icon: GraduationCap }),
    ...when(!teachingOnly && can(Permission.MANAGE_ADMISSIONS), { title: 'Registrar', href: '/registrar', icon: FileBadge }),
  ]);
  add('Operations', [
    ...when(can(Permission.MANAGE_FINANCE), { title: 'Finance', href: '/finance', icon: Wallet }),
    ...when(can(Permission.MANAGE_HR), { title: 'HR & Payroll', href: '/hr', icon: BadgeDollarSign }),
    ...when(can(Permission.VIEW_REPORTS) && !can(Permission.VIEW_ACADEMIC_REPORTS), {
      title: 'Reports',
      href: '/reports',
      icon: Award,
    }),
    ...when(has(RoleKey.SUPER_ADMIN, RoleKey.INSTITUTION_ADMIN, RoleKey.REGISTRAR), {
      title: 'Certificates',
      href: '/certificates',
      icon: FileBadge,
    }),
  ]);
  add('Administration', [
    ...when(can(Permission.MANAGE_USERS), { title: 'Users', href: '/admin/users', icon: Users }),
    ...when(can(Permission.MANAGE_ROLES), { title: 'Roles & Permissions', href: '/admin/permissions', icon: ShieldCheck }),
    ...when(can(Permission.MANAGE_CAMPUSES), { title: 'Campuses', href: '/admin/campuses', icon: Building2 }),
    ...when(can(Permission.VIEW_AUDIT_LOGS), { title: 'Audit Logs', href: '/admin/audit', icon: FileText }),
    ...when(can(Permission.MANAGE_SYSTEM_SETTINGS), { title: 'Settings', href: '/settings', icon: Settings }),
  ]);

  if (isLecturer) {
    add('Lecturer', [
      { title: 'Dashboard', href: '/lecturer', icon: LayoutDashboard },
      { title: 'My Courses', href: '/lecturer/courses', icon: BookOpen },
      { title: 'Timetable', href: '/lecturer/timetable', icon: CalendarDays },
      { title: 'Attendance', href: '/lecturer/attendance', icon: ClipboardCheck },
      { title: 'Assignments', href: '/lecturer/assignments', icon: FileText },
      { title: 'Grade Entry', href: '/lecturer/grade-entry', icon: ClipboardList },
      { title: 'Student Progress', href: '/lecturer/progress', icon: TrendingUp },
      { title: 'Messaging', href: '/lecturer/messaging', icon: MessageSquare },
    ]);
  }
  if (isStudent) {
    add('Student', [
      { title: 'My Dashboard', href: '/student', icon: LayoutDashboard },
      { title: 'Assignments', href: '/student/assignments', icon: ClipboardCheck },
      { title: 'Courses', href: '/student/courses', icon: BookOpen },
      { title: 'Timetable', href: '/student/timetable', icon: Clock },
      { title: 'Attendance', href: '/student/attendance', icon: CalendarDays },
      { title: 'Results', href: '/student/results', icon: Award },
      { title: 'Transcript', href: '/student/transcript', icon: FileBadge },
      { title: 'Fees', href: '/student/fees', icon: Wallet },
      { title: 'Notifications', href: '/student/notifications', icon: FileText },
    ]);
  }
  return sections;
}

/** Trail of titles leading to a path, taken from the navigation tree. */
export function breadcrumbs(sections: NavSection[], pathname: string): { title: string; href?: string }[] {
  let best: { href: string; trail: { title: string; href?: string }[] } | null = null;
  for (const section of sections) {
    for (const item of section.items) {
      const candidates = item.children
        ? item.children.map((c) => ({ href: c.href, trail: [{ title: item.title }, c] }))
        : [{ href: item.href!, trail: [{ title: item.title, href: item.href }] }];
      for (const c of candidates) {
        const match = pathname === c.href || pathname.startsWith(`${c.href}/`);
        if (match && (!best || c.href.length > best.href.length)) best = c;
      }
    }
  }
  if (!best) return [];
  return pathname === best.href ? best.trail : [...best.trail, { title: 'Details' }];
}
