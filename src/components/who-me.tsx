import { useId } from 'react';
import { WHOME_INNER } from './brand-art';

/** The sign-in "who, me?" drawing. Decorative: the wordmark beside it carries the meaning. */
export function WhoMe() {
  const filterId = `pen-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      viewBox="0 0 240 244"
      width={206}
      height={209}
      fill="none"
      stroke="var(--ink)"
      strokeWidth={3.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="mx-auto block"
      dangerouslySetInnerHTML={{ __html: WHOME_INNER.replaceAll('__PEN__', filterId) }}
    />
  );
}
