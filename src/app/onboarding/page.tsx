import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PAGE_COLUMN } from '@/components/form-bits';
import { requireUser } from '@/lib/auth/session';
import { safeNextPath } from '@/lib/safe-next';
import { NameForm } from './name-form';

async function OnboardingContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  const nextPath = safeNextPath(Array.isArray(next) ? next[0] : next);
  await requireUser({ allowNoName: true, next: nextPath });
  return <NameForm next={nextPath} />;
}

export const metadata: Metadata = { title: 'Welcome' };

export default function OnboardingPage({ searchParams }: PageProps<'/onboarding'>) {
  return (
    <main className={PAGE_COLUMN}>
      <Suspense>
        <OnboardingContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
