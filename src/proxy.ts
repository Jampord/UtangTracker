import { getSessionCookie } from 'better-auth/cookies';
import { NextResponse, type NextRequest } from 'next/server';
import { NEXT_PATH_HEADER } from '@/lib/next-path-header';

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const path = pathname + search;
  if (!getSessionCookie(request)) {
    const target = pathname === '/' ? '/sign-in' : `/sign-in?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(new URL(target, request.url), 307);
  }
  // Lets requireUser() send a first-time user to onboarding without losing where they were going.
  const headers = new Headers(request.headers);
  headers.set(NEXT_PATH_HEADER, path);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/((?!sign-in|verify|join/|api/|_next/|offline|.*\\.[^/]+$).*)'],
};
