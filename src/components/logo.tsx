import { MARK_INNER, WORDMARK_INNER, WORDMARK_VIEWBOX } from './brand-art';

const RATIO = 681.9 / 153.6;

function Wordmark({ height }: { height: number }) {
  return (
    <svg
      viewBox={WORDMARK_VIEWBOX}
      height={height}
      width={Math.round(height * RATIO)}
      role="img"
      aria-label="May Utang Ako?"
      className="block shrink-0 overflow-visible text-foreground"
      dangerouslySetInnerHTML={{ __html: WORDMARK_INNER }}
    />
  );
}

export function Logo({ variant = 'header' }: { variant?: 'header' | 'hero' }) {
  if (variant === 'hero') return <Wordmark height={66} />;
  return (
    <span className="inline-flex items-center gap-2">
      <svg
        viewBox="0 0 100 100"
        width={32}
        height={32}
        aria-hidden
        className="shrink-0"
        dangerouslySetInnerHTML={{ __html: MARK_INNER }}
      />
      <Wordmark height={32} />
    </span>
  );
}
