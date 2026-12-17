const MONTH = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });

export function DateTile({ iso }: { iso: string }) {
  const date = new Date(`${iso}T00:00:00Z`);
  return (
    <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-control bg-background leading-none">
      <span className="text-[13px] text-muted-foreground">{MONTH.format(date)}</span>
      <span className="mt-[3px] text-[17px] font-[650] tabular-nums">{date.getUTCDate()}</span>
    </span>
  );
}
