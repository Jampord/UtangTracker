import { db } from '@/db/client';
import { getInvitePreview } from '@/features/invites/service';
import { OG_SIZE, renderCard } from '@/lib/og/card';

export const alt = 'Invite to a group on May Utang Ako?';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const preview = await getInvitePreview(db, token);
  return renderCard(preview && { name: preview.groupName, memberCount: preview.memberCount });
}
