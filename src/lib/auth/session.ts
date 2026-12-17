import { cache } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { NEXT_PATH_HEADER } from '@/lib/next-path-header';
import { safeNextPath } from '@/lib/safe-next';

export type SessionUser = { id: string; name: string; email: string };

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const { id, name, email } = session.user;
  return { id, name, email };
});

function withNext(path: string, next: string | undefined): string {
  return next && next !== '/' ? `${path}?next=${encodeURIComponent(next)}` : path;
}

export async function requireUser(
  opts: { next?: string; allowNoName?: boolean } = {},
): Promise<SessionUser> {
  const user = await getSessionUser();
  const forwarded = (await headers()).get(NEXT_PATH_HEADER);
  const next = opts.next ?? (forwarded ? safeNextPath(forwarded) : undefined);
  if (!user) redirect(withNext('/sign-in', next));
  if (!user.name.trim() && !opts.allowNoName) redirect(withNext('/onboarding', next));
  return user;
}
