import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PAGE_COLUMN } from '@/components/form-bits';
import { SignInForm } from './sign-in-form';

export const metadata: Metadata = { title: 'Sign in' };

export default function SignInPage() {
  return (
    <main className={PAGE_COLUMN}>
      <Suspense>
        <SignInForm />
      </Suspense>
    </main>
  );
}
