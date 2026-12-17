'use client';

import Link from 'next/link';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { EmptyState } from '@/components/empty-state';
import { PAGE_COLUMN } from '@/components/form-bits';
import { Panel } from '@/components/panel';
import { Button, buttonVariants } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className={PAGE_COLUMN}>
      <Panel className="mt-20">
        <EmptyState
          icon={TriangleAlert}
          title="Something went wrong"
          text="This page didn't load. Try again, or go back to your groups."
          action={
            <Button type="button" variant="outline" size="lg" className="mt-1.5" onClick={reset}>
              <RefreshCw aria-hidden strokeWidth={1.75} />
              Try again
            </Button>
          }
        />
      </Panel>
      <ActionBar>
        <Link href="/" className={buttonVariants({ className: 'w-full' })}>
          Go to your groups
        </Link>
      </ActionBar>
    </main>
  );
}
