import { describe, expect, it } from 'vitest';

import { compareTanas, matchesFriendTana } from './friend-tana';
import type { TanaBook } from './tana';

const book = (workId: string, title: string, overrides: Partial<TanaBook> = {}): TanaBook => ({
  workId,
  title,
  authors: ['Italo Calvino'],
  authorSort: 'Calvino, Italo',
  coverEdition: null,
  copies: 0,
  lendable: false,
  status: null,
  readCount: 0,
  ratingQuarter: null,
  lastFinishedOn: null,
  addedAt: '2026-01-01T00:00:00Z',
  shelfIds: [],
  wished: false,
  ...overrides,
});

describe('compareTanas', () => {
  const friend = [
    book('citta', 'Le città invisibili', { copies: 1, lendable: true, status: 'read', readCount: 1 }),
    book('barone', 'Il barone rampante', { copies: 1, status: 'reading' }),
    book('lezioni', 'Lezioni americane', { status: 'read', readCount: 2 }),
  ];
  const own = [
    book('citta', 'Le città invisibili', { copies: 1, status: 'read', readCount: 1 }),
    book('lezioni', 'Lezioni americane', { status: 'want' }),
  ];

  it('marks what the caller owns and counts the books read by both', () => {
    const { books, readByBoth } = compareTanas(friend, own);
    expect(books.map((entry) => [entry.workId, entry.youOwn])).toEqual([
      ['citta', true],
      ['barone', false],
      ['lezioni', false],
    ]);
    expect(readByBoth).toBe(1);
  });

  it('works with an empty Tana on either side', () => {
    expect(compareTanas([], own)).toEqual({ books: [], readByBoth: 0 });
    expect(compareTanas(friend, []).readByBoth).toBe(0);
  });

  it('filters by search and chips', () => {
    const { books } = compareTanas(friend, own);
    const ids = (query: string, filters: Parameters<typeof matchesFriendTana>[2]) =>
      books.filter((entry) => matchesFriendTana(entry, query, filters)).map((entry) => entry.workId);
    expect(ids('citta', [])).toEqual(['citta']);
    expect(ids('', ['lendable'])).toEqual(['citta']);
    expect(ids('', ['notYours'])).toEqual(['barone', 'lezioni']);
    expect(ids('', ['read', 'reading'])).toEqual(['citta', 'barone', 'lezioni']);
    expect(ids('', ['read', 'notYours'])).toEqual(['lezioni']);
  });
});
