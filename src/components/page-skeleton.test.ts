import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PageSkeleton } from './page-skeleton';

describe('PageSkeleton', () => {
  it('labels the loading state on an element that may carry a label', () => {
    const html = renderToStaticMarkup(createElement(PageSkeleton));
    // aria-label is not allowed on a plain div; a status region may carry it.
    expect(html).toMatch(/^<div[^>]*role="status"[^>]*aria-label="Loading"/);
  });
});
