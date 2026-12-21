'use client';

import { useRef, useState } from 'react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type ConfirmCopy = {
  title: string;
  description: string;
  actionLabel: string;
  dismissLabel?: string;
  destructive?: boolean;
};

type ConfirmDialogProps = ConfirmCopy & {
  trigger: React.ReactElement;
  /** Runs the action and toasts its outcome. Return true to close the dialog, false to keep it open. */
  onConfirm: () => Promise<boolean>;
};

/** The one confirmation dialog: the title asks, the text states the cost, focus starts on dismiss. */
export function ConfirmDialog({
  trigger,
  title,
  description,
  actionLabel,
  dismissLabel = 'Cancel',
  destructive = false,
  onConfirm,
}: ConfirmDialogProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const dismissRef = useRef<HTMLButtonElement>(null);

  async function confirm() {
    setBusy(true);
    let close = false;
    try {
      close = await onConfirm();
    } finally {
      setBusy(false);
    }
    if (close) setOpen(false);
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <AlertDialogTrigger render={trigger} />
      <AlertDialogContent
        initialFocus={dismissRef}
        className="max-w-[22rem] gap-3 rounded-dialog p-6 data-[size=default]:max-w-[22rem] data-[size=default]:sm:max-w-[22rem]"
      >
        <AlertDialogTitle className="text-[19px] font-semibold">{title}</AlertDialogTitle>
        <AlertDialogDescription className="text-[15px] text-muted-foreground">{description}</AlertDialogDescription>
        <div className="mt-2 flex flex-col gap-2">
          <Button
            type="button"
            className={cn('w-full', destructive && 'bg-owe text-paper hover:bg-owe/90 active:bg-owe/80')}
            disabled={busy}
            aria-busy={busy || undefined}
            onClick={confirm}
          >
            {actionLabel}
          </Button>
          <AlertDialogCancel ref={dismissRef} variant="secondary" className="w-full" disabled={busy}>
            {dismissLabel}
          </AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
