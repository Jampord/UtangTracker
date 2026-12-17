function Bar({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-sm bg-skeleton ${className}`} />;
}

const ROWS = [
  ['w-[130px]', 'w-20', 'w-20'],
  ['w-[110px]', 'w-[70px]', 'w-[90px]'],
  ['w-[150px]', 'w-[60px]', 'w-[70px]'],
];

export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-6 pb-6" role="status" aria-busy="true" aria-label="Loading">
      <Bar className="h-[26px] w-[150px]" />
      <div className="flex flex-col gap-5 rounded-panel bg-card p-4">
        {ROWS.map(([title, sub, amount], i) => (
          <div key={i} className="flex items-center gap-3">
            <Bar className="size-[42px] rounded-[13px]" />
            <div className="flex flex-1 flex-col gap-[7px]">
              <Bar className={`h-[15px] ${title}`} />
              <Bar className={`h-3 ${sub}`} />
            </div>
            <Bar className={`h-[18px] ${amount}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
