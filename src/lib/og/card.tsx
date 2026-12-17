import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { ICON_SVG, WORDMARK_SVG } from '@/components/brand-art';

export const OG_SIZE = { width: 1200, height: 630 };

const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
const WORDMARK_RATIO = 681.9 / 153.6;

async function fonts() {
  const dir = join(process.cwd(), 'node_modules/@fontsource/hanken-grotesk/files');
  const [regular, bold] = await Promise.all([
    readFile(join(dir, 'hanken-grotesk-latin-400-normal.woff')),
    readFile(join(dir, 'hanken-grotesk-latin-700-normal.woff')),
  ]);
  return [
    { name: 'Hanken Grotesk', data: regular, weight: 400 as const, style: 'normal' as const },
    { name: 'Hanken Grotesk', data: bold, weight: 700 as const, style: 'normal' as const },
  ];
}

function Wordmark({ height }: { height: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={svgUri(WORDMARK_SVG)} height={height} width={Math.round(height * WORDMARK_RATIO)} alt="" />;
}

/** The default card, or the invite card when a group is given. No member names, ever. */
export async function renderCard(group: { name: string; memberCount: number } | null): Promise<ImageResponse> {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 64,
          padding: '0 96px',
          background: '#F6F7F9',
          color: '#1C2230',
          fontFamily: 'Hanken Grotesk',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={svgUri(ICON_SVG)} width={300} height={300} alt="" style={{ borderRadius: 68, flexShrink: 0 }} />
        {group ? (
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.1 }}>{group.name}</div>
            <div style={{ fontSize: 36, color: '#5D6677', marginTop: 20 }}>
              {`${group.memberCount} ${group.memberCount === 1 ? 'member already tracks' : 'members already track'} who owes what here.`}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 44, fontSize: 36, color: '#5D6677' }}>
              Join on <Wordmark height={54} />
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <Wordmark height={132} />
            <div style={{ fontSize: 40, color: '#5D6677', marginTop: 16 }}>Do I owe you?</div>
          </div>
        )}
      </div>
    ),
    { ...OG_SIZE, fonts: await fonts() },
  );
}
