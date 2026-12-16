'use client';

import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useHydrated } from '@/lib/use-hydrated';

export function InviteCard({ url, groupName }: { url: string; groupName: string }) {
  const hydrated = useHydrated();

  async function share() {
    try {
      await navigator.share({ title: groupName, url });
    } catch {
      // user dismissed the share sheet
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    } catch {
      toast.error('Could not copy the link');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite link</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p data-testid="invite-link" className="break-all rounded-lg bg-muted px-3 py-2 text-sm">
          {url}
        </p>
        <div className="flex gap-2">
          {hydrated && typeof navigator.share === 'function' && (
            <Button type="button" variant="outline" className="h-11 flex-1" onClick={share}>
              Share
            </Button>
          )}
          <Button type="button" className="h-11 flex-1" disabled={!hydrated} onClick={copy}>
            Copy
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
