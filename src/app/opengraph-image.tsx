import { OG_SIZE, renderCard } from '@/lib/og/card';

export const alt = 'May Utang Ako? Do I owe you?';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  return renderCard(null);
}
