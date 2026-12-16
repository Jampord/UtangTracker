'use client';

import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth/client';

export function SignOutButton() {
  return (
    <Button
      variant="outline"
      className="h-10"
      onClick={async () => {
        await authClient.signOut();
        window.location.replace('/sign-in');
      }}
    >
      Sign out
    </Button>
  );
}
