import Link from 'next/link';
import { Suspense } from 'react';
import { FlashToast } from '@/components/flash';
import { Logo } from '@/components/logo';
import { OfflineBanner } from '@/components/offline-banner';
import { PageSkeleton } from '@/components/page-skeleton';
import { requireUser } from '@/lib/auth/session';
import { SwBridge } from '@/lib/offline/sw-bridge';
import { AccountMenu } from './account-menu';
import { InstallPromptCapture } from './install-prompt-capture';
import { RefreshOnFocus } from './refresh-on-focus';
import { SessionRefresh } from './session-refresh';

function Header({ account }: { account?: React.ReactNode }) {
  return (
    <header className="mx-auto flex h-[52px] w-full max-w-[30rem] shrink-0 items-center justify-between px-4 sm:px-6">
      <Link href="/" className="rounded-control">
        <Logo />
      </Link>
      {account}
    </header>
  );
}

const MAIN = 'mx-auto flex w-full max-w-[30rem] flex-1 flex-col px-4 pt-1 sm:px-6';

async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <InstallPromptCapture />
      <SwBridge />
      <SessionRefresh />
      <RefreshOnFocus />
      <FlashToast />
      <OfflineBanner />
      <Header account={<AccountMenu name={user.name} email={user.email} />} />
      <main className={MAIN}>{children}</main>
    </>
  );
}

export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <Suspense
      fallback={
        <>
          <Header />
          <main className={MAIN}>
            <PageSkeleton />
          </main>
        </>
      }
    >
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
