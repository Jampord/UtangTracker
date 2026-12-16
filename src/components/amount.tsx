import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/money';

const SIZES = {
  hero: 'text-[40px] leading-[44px] font-bold tracking-[-0.5px]',
  row: 'text-[17px] leading-[22px] font-semibold',
  inline: '',
} as const;

const TONES = { owe: 'text-owe', owed: 'text-owed', neutral: '' } as const;

export function Amount({
  centavos,
  currency = 'PHP',
  tone = 'neutral',
  size = 'inline',
  className,
}: {
  centavos: number;
  currency?: string;
  tone?: keyof typeof TONES;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const text = formatMoney(centavos, currency);
  const firstDigit = text.search(/\d/);
  return (
    <span className={cn('whitespace-nowrap tabular-nums', SIZES[size], TONES[tone], className)}>
      <span className="mr-px text-[0.7em] font-medium">{text.slice(0, firstDigit)}</span>
      {text.slice(firstDigit)}
    </span>
  );
}
