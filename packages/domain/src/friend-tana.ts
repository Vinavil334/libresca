import { type TanaBook, foldText } from './tana';

/**
 * A friend's Tana (F2.3), read only: the books they let friends see, next to the caller's
 * own Tana. Nothing here knows about hidden books: the rows already leave them out.
 */

export interface FriendTanaBook extends TanaBook {
  /** The caller owns a copy too: "ce l'hai anche tu". */
  youOwn: boolean;
}

/** Chips of a friend's Tana (SCHERMATE_BOSCO.md): two on copies, two on readings. */
export const friendTanaFilters = ['lendable', 'notYours', 'read', 'reading'] as const;
export type FriendTanaFilter = (typeof friendTanaFilters)[number];

export interface FriendTanaComparison {
  books: FriendTanaBook[];
  /** Books both have read at least once: "23 libri li avete letti tutti e due". */
  readByBoth: number;
}

/** Puts the friend's books next to the caller's: what the caller owns, what both have read. */
export function compareTanas(friend: readonly TanaBook[], own: readonly TanaBook[]): FriendTanaComparison {
  const mine = new Map(own.map((book) => [book.workId, book]));
  let readByBoth = 0;
  const books = friend.map((book) => {
    const yours = mine.get(book.workId);
    if (book.readCount > 0 && yours && yours.readCount > 0) readByBoth += 1;
    return { ...book, youOwn: (yours?.copies ?? 0) > 0 };
  });
  return { books, readByBoth };
}

function hasFilter(book: FriendTanaBook, filter: FriendTanaFilter): boolean {
  switch (filter) {
    case 'lendable':
      return book.lendable;
    case 'notYours':
      return !book.youOwn;
    case 'read':
      return book.readCount > 0;
    case 'reading':
      return book.status === 'reading';
  }
}

/**
 * Whether a friend's book matches the search and the chips. "Letti" and "In lettura"
 * widen each other, as in the Tana; the copy chips narrow.
 */
export function matchesFriendTana(book: FriendTanaBook, query: string, filters: readonly FriendTanaFilter[]): boolean {
  const folded = foldText(query);
  if (folded && !foldText([book.title, ...book.authors].join(' ')).includes(folded)) return false;
  const reading: FriendTanaFilter[] = filters.filter((filter) => filter === 'read' || filter === 'reading');
  if (reading.length > 0 && !reading.some((filter) => hasFilter(book, filter))) return false;
  return filters.every((filter) => reading.includes(filter) || hasFilter(book, filter));
}
