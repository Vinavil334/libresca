import { describe, expect, it } from 'vitest';

import { bookHref, parseRecoSurface } from './reco-events';

describe('parseRecoSurface', () => {
  it('knows the surfaces and nothing else', () => {
    expect(parseRecoSurface('bosco_feed')).toBe('bosco_feed');
    expect(parseRecoSurface('nowhere')).toBeNull();
    expect(parseRecoSurface(['spore'])).toBeNull();
    expect(parseRecoSurface(undefined)).toBeNull();
  });
});

describe('bookHref', () => {
  it('carries the surface when there is one', () => {
    expect(bookHref('w1')).toBe('/books/w1');
    expect(bookHref('w1', 'gifts')).toBe('/books/w1?from=gifts');
  });
});
