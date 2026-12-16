import { Suspense } from 'react';
import { PageSkeleton } from '@/components/page-skeleton';
import { requireUser } from '@/lib/auth/session';
import { RefreshOnFocus } from './refresh-on-focus';
import { SessionRefresh } from './session-refresh';
import { SignOutButton } from './sign-out-button';

async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <SessionRefresh />
      <RefreshOnFocus />
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <p className="font-semibold">May Utang Ako?</p>
          <p className="truncate text-sm text-muted-foreground">Signed in as {user.name}</p>
        </div>
        <SignOutButton />
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 p-4">{children}</main>
    </>
  );
}

export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-2xl flex-1 p-4"><PageSkeleton /></main>}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
