import { NextResponse, type NextRequest } from 'next/server';

const AUTH_COOKIE = 'erp_authed';

/** Prefixes that require an authenticated session. */
const PROTECTED_PREFIXES = [
  '/dashboard',
  '/lecturer',
  '/student',
  '/students',
  '/courses',
  '/timetable',
  '/exams',
  '/finance',
  '/hr',
  '/reports',
  '/certificates',
  '/search',
  '/admin',
  '/profile',
  '/settings',
  '/access-required',
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const authed = Boolean(request.cookies.get(AUTH_COOKIE)?.value);

  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  const isAuthRoute = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email'].includes(pathname);

  if (isProtected && !authed) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthRoute && authed) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/lecturer/:path*',
    '/student/:path*',
    '/students/:path*',
    '/courses/:path*',
    '/timetable/:path*',
    '/exams/:path*',
    '/finance/:path*',
    '/hr/:path*',
    '/reports/:path*',
    '/certificates/:path*',
    '/search/:path*',
    '/admin/:path*',
    '/profile/:path*',
    '/settings/:path*',
    '/access-required',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
  ],
};