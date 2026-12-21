import type { Metadata } from 'next';
import Link from 'next/link';
import { WifiOff } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { EmptyState } from '@/components/empty-state';
import { PAGE_COLUMN } from '@/components/form-bits';
import { Logo } from '@/components/logo';
import { Panel } from '@/components/panel';
import { buttonVariants } from '@/components/ui/button-variants';

export const metadata: Metadata = { title: "You're offline" };

/** Saved by the service worker when it installs; shown offline for a page that was never saved. No data. */
export default function OfflinePage() {
  return (
    <>
      <header className="mx-auto flex h-[52px] w-full max-w-[30rem] items-center px-4 sm:px-6">
        <Link href="/" className="rounded-control">
          <Logo />
        </Link>
      </header>
      <main className={PAGE_COLUMN}>
        <Panel className="mt-20">
          <EmptyState
            icon={WifiOff}
            title="You're offline"
            text="This page isn't saved on your phone yet. Open it once with a connection, and it will be here next time."
          />
        </Panel>
        <ActionBar>
          <Link href="/" className={buttonVariants({ className: 'w-full' })}>
            Go to your groups
          </Link>
        </ActionBar>
      </main>
    </>
  );
}
