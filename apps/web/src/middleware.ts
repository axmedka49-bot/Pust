import { NextResponse, type NextRequest } from 'next/server';

const AUTH_COOKIE = 'erp_authed';

/** Prefixes that require an authenticated session. */
const PROTECTED_PREFIXES = [
  '/dashboard',
  '/lecturer',
  '/student',
  '/students',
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
  '/change-password',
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
    // The root page sends each person to the home page for their role.
    return NextResponse.redirect(new URL('/', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/lecturer/:path*',
    '/student/:path*',
    '/students/:path*',
    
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
    '/change-password',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
  ],
};