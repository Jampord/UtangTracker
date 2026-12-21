'use client';

import { toast } from 'sonner';
import { Copy, Link2, Share } from 'lucide-react';
import { FieldHelp } from '@/components/form-bits';
import { Panel } from '@/components/panel';
import { Button } from '@/components/ui/button';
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
    <Panel title="Invite link">
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2.5 rounded-control bg-background px-3 py-2.5">
          <Link2 aria-hidden className="size-5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
          <span data-testid="invite-link" className="min-w-0 truncate text-[15px] tabular-nums">
            {url}
          </span>
        </div>
        <div className="flex gap-2">
          {hydrated && typeof navigator.share === 'function' && (
            <Button type="button" variant="outline" size="lg" className="flex-1" offlineOk onClick={share}>
              <Share aria-hidden strokeWidth={1.75} />
              Share
            </Button>
          )}
          <Button type="button" variant="outline" size="lg" className="flex-1" offlineOk disabled={!hydrated} onClick={copy}>
            <Copy aria-hidden strokeWidth={1.75} />
            Copy
          </Button>
        </div>
        <FieldHelp className="mt-0">Anyone with this link can join and see the group&apos;s expenses.</FieldHelp>
      </div>
    </Panel>
  );
}
