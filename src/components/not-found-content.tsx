import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { ActionBar } from '@/components/action-bar';
import { EmptyState } from '@/components/empty-state';
import { Panel } from '@/components/panel';
import { buttonVariants } from '@/components/ui/button-variants';

export function NotFoundContent() {
  return (
    <>
      <Panel className="mt-20">
        <EmptyState icon={SearchX} title="Page not found" text="The link may be old or mistyped, or you're not in this group." />
      </Panel>
      <ActionBar>
        <Link href="/" className={buttonVariants({ className: 'w-full' })}>
          Go to your groups
        </Link>
      </ActionBar>
    </>
  );
}
