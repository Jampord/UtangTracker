import { Suspense } from 'react';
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

export default function OnboardingPage({ searchParams }: PageProps<'/onboarding'>) {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Suspense>
        <OnboardingContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
