import { type CoverSource, coverUrl } from './catalog';
import { coverPhotoUrl } from './cover-photo';
import { type ReadingStatus, sortReadings } from './readings';

/**
 * The Tana (F1.7): every work the person owns a copy of, has read or wants to read, or
 * has put on a shelf, as one entry. Owning and reading stay separate facts on the entry
 * (DATA_MODEL.md): the Tana only puts them side by side.
 */

/** The cover columns of an edition. */
export interface CoverEdition {
  id: string;
  cover_source: CoverSource | null;
  cover_id: string | null;
  cover_path: string | null;
}

export interface TanaWork {
  id: string;
  title: string;
  /** In order of position. */
  authors: { name: string; sort_name: string | null }[];
  editions: CoverEdition[];
}

export interface TanaCopyRow {
  edition_id: string;
  is_lendable: boolean;
  created_at: string;
  work: TanaWork;
}

export interface TanaReadingRow {
  status: ReadingStatus;
  started_on: string | null;
  finished_on: string | null;
  rating_quarter: number | null;
  edition_id: string | null;
  created_at: string;
  work: TanaWork;
}

export interface TanaShelfRow {
  shelf_id: string;
  created_at: string;
  work: TanaWork;
}

export interface TanaWishRow {
  created_at: string;
  work: TanaWork;
}

export interface TanaBook {
  workId: string;
  title: string;
  authors: string[];
  /** The first author's sort name ("Calvino, Italo"), for sorting by author. */
  authorSort: string;
  /** The edition whose cover stands for the book: the copy's, then the reading's, then any. */
  coverEdition: CoverEdition | null;
  copies: number;
  /** At least one copy may be lent. */
  lendable: boolean;
  /** The status of the most recent reading, `null` without readings. */
  status: ReadingStatus | null;
  /** Finished readings: "Letto 2 volte". */
  readCount: number;
  /** The rating of the most recent reading that has one. */
  ratingQuarter: number | null;
  /** The end of the most recent finished reading, when known. */
  lastFinishedOn: string | null;
  /** When the book first entered the Tana. */
  addedAt: string;
  shelfIds: string[];
  /** Among the wishes: "Lo vorrei" (F2.7). */
  wished: boolean;
}

/**
 * Builds the Tana from the person's copies, readings and shelf items. Rows of the same
 * work become one book; readings are ordered as on the book page (`sortReadings`).
 */
export function buildTana(
  copies: TanaCopyRow[],
  readings: TanaReadingRow[],
  shelfItems: TanaShelfRow[] = [],
  wishes: TanaWishRow[] = [],
): TanaBook[] {
  const works = new Map<
    string,
    {
      work: TanaWork;
      copies: TanaCopyRow[];
      readings: TanaReadingRow[];
      shelves: TanaShelfRow[];
      wishes: TanaWishRow[];
    }
  >();
  const entry = (work: TanaWork) => {
    let found = works.get(work.id);
    if (!found) {
      found = { work, copies: [], readings: [], shelves: [], wishes: [] };
      works.set(work.id, found);
    }
    return found;
  };
  for (const copy of copies) entry(copy.work).copies.push(copy);
  for (const reading of readings) entry(reading.work).readings.push(reading);
  for (const item of shelfItems) entry(item.work).shelves.push(item);
  for (const wish of wishes) entry(wish.work).wishes.push(wish);

  return [...works.values()].map(({ work, copies: owned, readings: read, shelves, wishes: wished }) => {
    const sorted = sortReadings(read);
    const withCover = (editionId: string | null) =>
      work.editions.find((edition) => edition.id === editionId && edition.cover_source !== null);
    const coverEdition =
      owned.map((copy) => withCover(copy.edition_id)).find(Boolean) ??
      sorted.map((reading) => withCover(reading.edition_id)).find(Boolean) ??
      work.editions.find((edition) => edition.cover_source !== null) ??
      null;
    const finished = sorted.filter((reading) => reading.status === 'read');
    const first = work.authors[0];
    return {
      workId: work.id,
      title: work.title,
      authors: work.authors.map((author) => author.name),
      authorSort: first ? (first.sort_name ?? first.name) : '',
      coverEdition,
      copies: owned.length,
      lendable: owned.some((copy) => copy.is_lendable),
      status: sorted[0]?.status ?? null,
      readCount: finished.length,
      ratingQuarter: sorted.find((reading) => reading.rating_quarter !== null)?.rating_quarter ?? null,
      lastFinishedOn: finished.find((reading) => reading.finished_on !== null)?.finished_on ?? null,
      addedAt: [...owned, ...read, ...shelves, ...wished].map((row) => row.created_at).sort()[0] ?? '',
      shelfIds: [...new Set(shelves.map((item) => item.shelf_id))],
      wished: wished.length > 0,
    };
  });
}

/**
 * The editions worth a cover lookup: for each book of the Tana shown without a cover, the
 * editions of its copies, else of its readings, else every edition of the work. Sorted by
 * id, so a lookup can walk them in steps with the last id as cursor.
 */
export function editionsWithoutCover(
  copies: TanaCopyRow[],
  readings: TanaReadingRow[],
  shelfItems: TanaShelfRow[] = [],
): string[] {
  const works = new Map<string, { work: TanaWork; own: Set<string> }>();
  const entry = (work: TanaWork) => {
    let found = works.get(work.id);
    if (!found) {
      found = { work, own: new Set() };
      works.set(work.id, found);
    }
    return found;
  };
  for (const copy of copies) entry(copy.work).own.add(copy.edition_id);
  for (const reading of readings) {
    const found = entry(reading.work);
    if (reading.edition_id) found.own.add(reading.edition_id);
  }
  for (const item of shelfItems) entry(item.work);

  const ids = new Set<string>();
  for (const { work, own } of works.values()) {
    if (work.editions.some((edition) => edition.cover_source !== null)) continue;
    const known = new Set(work.editions.map((edition) => edition.id));
    const mine = [...own].filter((id) => known.has(id));
    for (const id of mine.length > 0 ? mine : [...known]) ids.add(id);
  }
  return [...ids].sort();
}

/** Where a cover comes from and the page to link next to it, as the sources ask; `null` for our own. */
export function coverOrigin(
  edition: Pick<CoverEdition, 'cover_source' | 'cover_id'> & { isbn13: string | null },
): { source: 'openlibrary' | 'googlebooks' | 'inventaire' | 'hardcover'; url: string } | null {
  const { cover_source: source, cover_id: id, isbn13 } = edition;
  if (!id) return null;
  switch (source) {
    case 'openlibrary':
      return { source, url: isbn13 ? `https://openlibrary.org/isbn/${isbn13}` : 'https://openlibrary.org' };
    case 'googlebooks':
      return { source, url: `https://books.google.com/books?id=${encodeURIComponent(id)}` };
    case 'inventaire':
      return { source, url: isbn13 ? `https://inventaire.io/entity/isbn:${isbn13}` : 'https://inventaire.io' };
    case 'hardcover':
      return { source, url: 'https://hardcover.app' };
    default:
      return null;
  }
}

/** The image of an edition: a photo from our bucket, or a cover loaded live from its source. */
export function editionCoverUrl(edition: Omit<CoverEdition, 'id'> | null, supabaseUrl: string): string | null {
  if (!edition) return null;
  const source = edition.cover_source;
  if (source === 'upload') return edition.cover_path ? coverPhotoUrl(supabaseUrl, edition.cover_path) : null;
  return source && edition.cover_id ? coverUrl(source, edition.cover_id) : null;
}

/**
 * Editions with those in the reader's language first, then the most recent: the first is
 * the likeliest to be the one in their hands. The catalog also has foreign editions.
 */
export function preferredEditions<T extends { language: string | null; published_year: number | null }>(
  editions: readonly T[],
  language: string,
): T[] {
  const foreign = (edition: T) => (edition.language === language ? 0 : 1);
  return [...editions].sort((a, b) => foreign(a) - foreign(b) || (b.published_year ?? 0) - (a.published_year ?? 0));
}

/** How many editions of a work are asked for a cover each time someone meets the work. */
const editionsPerCover = 2;

/**
 * The editions worth asking the sources for, when a work is shown without a proper cover:
 * those in the reader's language, or all of them when there are none. Empty when one of
 * them already has a cover: a foreign cover does not stand in for a missing Italian one.
 */
export function editionsToCover<
  T extends { language: string | null; published_year: number | null; isbn13: string | null } & Pick<
    CoverEdition,
    'cover_source'
  >,
>(editions: readonly T[], language: string): T[] {
  const own = editions.filter((edition) => edition.language === language);
  const wanted = own.length > 0 ? own : editions;
  if (wanted.some((edition) => edition.cover_source !== null)) return [];
  return preferredEditions(wanted, language)
    .filter((edition) => edition.isbn13 !== null)
    .slice(0, editionsPerCover);
}

/** Filter chips: four on readings, three on copies (SCHERMATE_TANA.md), wishes among them (F2.7). */
export const tanaReadingFilters = ['reading', 'read', 'want', 'abandoned'] as const;
export const tanaCopyFilters = ['owned', 'lendable', 'wished'] as const;
export const tanaFilters = [...tanaReadingFilters, ...tanaCopyFilters] as const;
export type TanaFilter = (typeof tanaFilters)[number];

export const tanaOrders = ['recent', 'title', 'author'] as const;
export type TanaOrder = (typeof tanaOrders)[number];

export const tanaViews = ['list', 'grid'] as const;
export type TanaViewMode = (typeof tanaViews)[number];

/** What narrows and arranges the Tana. It travels in the address, so going back finds it as it was. */
export interface TanaView {
  query: string;
  filters: TanaFilter[];
  order: TanaOrder;
  /** `null` until the person chooses: the screen decides. */
  mode: TanaViewMode | null;
}

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | null =>
  values.find((item) => item === value) ?? null;

/** Reads the view from the address; anything unknown is left out. */
export function parseTanaView(params: { get(name: string): string | null }): TanaView {
  const asked = (params.get('show') ?? '').split(',');
  return {
    query: params.get('q') ?? '',
    filters: tanaFilters.filter((filter) => asked.includes(filter)),
    order: oneOf(tanaOrders, params.get('sort')) ?? 'recent',
    mode: oneOf(tanaViews, params.get('view')),
  };
}

/** The query string of a view, empty when nothing was chosen. */
export function tanaViewQuery({ query, filters, order, mode }: TanaView): string {
  const params: [string, string][] = [];
  if (query.trim()) params.push(['q', query]);
  if (filters.length > 0) params.push(['show', filters.join(',')]);
  if (order !== 'recent') params.push(['sort', order]);
  if (mode) params.push(['view', mode]);
  return params.map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('&');
}

/** Where the caller stands with a work found by the search: "Ce l'hai", "Letto". */
export interface OwnWorkState {
  owned: boolean;
  status: ReadingStatus | null;
}

/** The state of each work the caller has a copy or a reading of, by work id. */
export function ownStatesByWork(
  ownedWorkIds: readonly string[],
  readings: readonly (Omit<TanaReadingRow, 'work' | 'rating_quarter' | 'edition_id'> & { work_id: string })[],
): Record<string, OwnWorkState> {
  const states: Record<string, OwnWorkState> = {};
  for (const id of ownedWorkIds) states[id] = { owned: true, status: null };
  for (const { work_id, status } of sortReadings([...readings])) {
    const state = (states[work_id] ??= { owned: false, status: null });
    state.status ??= status;
  }
  return states;
}

/** Lowercase without accents, so "citta" finds "Città". */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

function hasFilter(book: TanaBook, filter: TanaFilter): boolean {
  switch (filter) {
    case 'reading':
      return book.status === 'reading';
    case 'read':
      // Read at least once, even while a reread is in progress.
      return book.readCount > 0;
    case 'want':
      return book.status === 'want';
    case 'abandoned':
      return book.status === 'abandoned';
    case 'owned':
      return book.copies > 0;
    case 'lendable':
      return book.lendable;
    case 'wished':
      return book.wished;
  }
}

/**
 * Whether a book matches the search and the chips. Reading chips widen each other
 * ("In lettura" or "Dispensa"); copy chips narrow ("Ce l'ho" and "Si può prestare").
 */
export function matchesTana(book: TanaBook, query: string, filters: readonly TanaFilter[]): boolean {
  const folded = foldText(query);
  if (folded && !foldText([book.title, ...book.authors].join(' ')).includes(folded)) return false;
  const reading = filters.filter((filter) => (tanaReadingFilters as readonly string[]).includes(filter));
  if (reading.length > 0 && !reading.some((filter) => hasFilter(book, filter))) return false;
  return filters.every((filter) => reading.includes(filter) || hasFilter(book, filter));
}

/** How many books each chip would show on its own, for the counts on desktop. */
export function tanaCounts(books: TanaBook[]): Record<TanaFilter, number> {
  const counts = Object.fromEntries(tanaFilters.map((filter) => [filter, 0])) as Record<TanaFilter, number>;
  for (const book of books) for (const filter of tanaFilters) if (hasFilter(book, filter)) counts[filter] += 1;
  return counts;
}

/** Sorts a copy of the books: newest first, or by title or author in the user's language. */
export function sortTana<T extends TanaBook>(books: T[], order: TanaOrder, locale: string): T[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true });
  return [...books].sort((a, b) => {
    if (order === 'recent') return b.addedAt.localeCompare(a.addedAt) || collator.compare(a.title, b.title);
    if (order === 'author') return collator.compare(a.authorSort, b.authorSort) || collator.compare(a.title, b.title);
    return collator.compare(a.title, b.title);
  });
}
