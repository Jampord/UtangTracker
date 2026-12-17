import type { Metadata } from 'next';
import Link from 'next/link';
import { PAGE_COLUMN } from '@/components/form-bits';
import { Logo } from '@/components/logo';
import { NotFoundContent } from '@/components/not-found-content';

export const metadata: Metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <>
      <header className="mx-auto flex h-[52px] w-full max-w-[30rem] items-center px-4 sm:px-6">
        <Link href="/" className="rounded-control">
          <Logo />
        </Link>
      </header>
      <main className={PAGE_COLUMN}>
        <NotFoundContent />
      </main>
    </>
  );
}
