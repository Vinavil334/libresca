import type { ContributorRole, EditionFormat, MetadataSource } from './catalog';
import type { Visibility } from './copies';
import type { ReadingStatus } from './readings';
import { foldText } from './tana';

/**
 * The personal export (F1.9, pillar 5 of `docs/PRODUCT.md`): everything that belongs to
 * the account, `private` data included (`docs/DATA_MODEL.md`). JSON is the complete copy,
 * grouped by book; CSV has one row per book with the Goodreads export columns, so other
 * apps can import it, plus a few `Libresca …` columns for what Goodreads cannot hold.
 */

export const exportFormats = ['json', 'csv'] as const;
export type ExportFormat = (typeof exportFormats)[number];

export function isExportFormat(value: unknown): value is ExportFormat {
  return typeof value === 'string' && (exportFormats as readonly string[]).includes(value);
}

/** Bumped when the JSON shape changes in a way a reader must know about. */
export const exportVersion = 1;

export interface ExportAuthor {
  name: string;
  sort_name: string | null;
}

export interface ExportWorkRow {
  id: string;
  title: string;
  original_title: string | null;
  original_language: string | null;
  first_published_year: number | null;
  description: string | null;
  /** In the order of the work, first author first. */
  authors: ExportAuthor[];
}

export interface ExportEditionRow {
  id: string;
  work_id: string;
  title: string;
  isbn13: string | null;
  language: string | null;
  publisher: string | null;
  published_year: number | null;
  format: EditionFormat | null;
  page_count: number | null;
  contributors: { name: string; role: ContributorRole }[];
  external_ids: { source: MetadataSource; value: string }[];
}

export interface ExportCopyRow {
  id: string;
  edition_id: string;
  is_lendable: boolean;
  acquired_on: string | null;
  visibility: Visibility;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExportReadingRow {
  id: string;
  work_id: string;
  edition_id: string | null;
  status: ReadingStatus;
  started_on: string | null;
  finished_on: string | null;
  rating_quarter: number | null;
  review: string | null;
  visibility: Visibility;
  created_at: string;
  updated_at: string;
}

export interface ExportShelfRow {
  id: string;
  name: string;
  visibility: Visibility;
  position: number;
  created_at: string;
}

export interface ExportShelfItemRow {
  shelf_id: string;
  work_id: string;
  position: number;
  created_at: string;
}

export interface ExportInput {
  account: { handle: string | null; display_name: string; locale: string | null };
  works: ExportWorkRow[];
  editions: ExportEditionRow[];
  copies: ExportCopyRow[];
  readings: ExportReadingRow[];
  shelves: ExportShelfRow[];
  shelfItems: ExportShelfItemRow[];
}

export interface ExportBook {
  work: ExportWorkRow;
  /** The editions of this work that the account owns or read. */
  editions: ExportEditionRow[];
  copies: ExportCopyRow[];
  /** Oldest first; the open one, if any, last. */
  readings: (Omit<ExportReadingRow, 'rating_quarter'> & {
    /** Mushrooms from 0.25 to 5, `null` without a rating (ADR-0009). */
    rating: number | null;
  })[];
  /** Names of the shelves holding the work, in the account's shelf order. */
  shelves: string[];
}

export interface LibraryExport {
  format: 'libresca-export';
  version: typeof exportVersion;
  exported_at: string;
  account: ExportInput['account'];
  shelves: Omit<ExportShelfRow, 'id'>[];
  books: ExportBook[];
}

function readingOrder(a: ExportReadingRow, b: ExportReadingRow): number {
  const open = (r: ExportReadingRow) => (r.status === 'want' || r.status === 'reading' ? 1 : 0);
  const day = (r: ExportReadingRow) => r.finished_on ?? r.started_on ?? r.created_at.slice(0, 10);
  return open(a) - open(b) || day(a).localeCompare(day(b)) || a.created_at.localeCompare(b.created_at);
}

function bookKey(book: ExportBook): string {
  const author = book.work.authors[0];
  return foldText(`${author?.sort_name ?? author?.name ?? ''}\u0000${book.work.title}`);
}

/** Groups the account's rows by book. Works and editions not referenced by its rows are left out. */
export function buildLibraryExport(input: ExportInput, exportedAt: Date): LibraryExport {
  const works = new Map(input.works.map((work) => [work.id, work]));
  const editions = new Map(input.editions.map((edition) => [edition.id, edition]));
  const shelves = [...input.shelves].sort(
    (a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
  const shelfOrder = new Map(shelves.map((shelf, index) => [shelf.id, index]));

  const books = new Map<string, ExportBook>();
  const bookOf = (workId: string): ExportBook | null => {
    const work = works.get(workId);
    if (!work) return null;
    let book = books.get(workId);
    if (!book) {
      book = { work, editions: [], copies: [], readings: [], shelves: [] };
      books.set(workId, book);
    }
    return book;
  };
  const addEdition = (book: ExportBook, editionId: string | null) => {
    const edition = editionId ? editions.get(editionId) : undefined;
    if (edition && !book.editions.includes(edition)) book.editions.push(edition);
  };

  for (const copy of input.copies) {
    const edition = editions.get(copy.edition_id);
    const book = edition && bookOf(edition.work_id);
    if (!book) continue;
    addEdition(book, copy.edition_id);
    book.copies.push(copy);
  }
  for (const reading of [...input.readings].sort(readingOrder)) {
    const book = bookOf(reading.work_id);
    if (!book) continue;
    addEdition(book, reading.edition_id);
    const { rating_quarter, ...rest } = reading;
    book.readings.push({ ...rest, rating: rating_quarter === null ? null : rating_quarter / 4 });
  }
  const items = [...input.shelfItems].sort(
    (a, b) => (shelfOrder.get(a.shelf_id) ?? 0) - (shelfOrder.get(b.shelf_id) ?? 0),
  );
  for (const item of items) {
    const shelf = shelves.find((s) => s.id === item.shelf_id);
    const book = shelf && bookOf(item.work_id);
    if (book && !book.shelves.includes(shelf.name)) book.shelves.push(shelf.name);
  }
  for (const book of books.values()) book.copies.sort((a, b) => a.created_at.localeCompare(b.created_at));

  return {
    format: 'libresca-export',
    version: exportVersion,
    exported_at: exportedAt.toISOString(),
    account: input.account,
    shelves: shelves.map(({ name, visibility, position, created_at }) => ({ name, visibility, position, created_at })),
    books: [...books.values()].sort(
      (a, b) => bookKey(a).localeCompare(bookKey(b)) || a.work.id.localeCompare(b.work.id),
    ),
  };
}

/** The Goodreads export header, in its order, then the columns only Libresca has. */
export const exportCsvColumns = [
  'Book Id',
  'Title',
  'Author',
  'Author l-f',
  'Additional Authors',
  'ISBN',
  'ISBN13',
  'My Rating',
  'Publisher',
  'Binding',
  'Number of Pages',
  'Year Published',
  'Original Publication Year',
  'Date Read',
  'Date Added',
  'Bookshelves',
  'Exclusive Shelf',
  'My Review',
  'Private Notes',
  'Read Count',
  'Owned Copies',
  'Libresca Rating',
  'Libresca Readings',
  'Libresca Original Title',
  'Libresca Language',
  'Libresca Translators',
  'Libresca Lendable Copies',
] as const;

const bindings: Record<EditionFormat, string> = {
  hardcover: 'Hardcover',
  paperback: 'Paperback',
  ebook: 'ebook',
  audiobook: 'Audiobook',
  other: '',
};

/** Goodreads writes dates as `2024/03/18`. */
const slashDate = (date: string | null | undefined) => (date ? date.slice(0, 10).replaceAll('-', '/') : '');

/** "Comodino da notte" → "comodino-da-notte", the way Goodreads names shelves. */
function shelfSlug(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, '-');
}

function exclusiveShelf(book: ExportBook): string {
  const open = book.readings.find((r) => r.status === 'want' || r.status === 'reading');
  if (open) return open.status === 'reading' ? 'currently-reading' : 'to-read';
  const last = book.readings.at(-1);
  if (!last) return '';
  return last.status === 'abandoned' ? 'did-not-finish' : 'read';
}

function describeReading(reading: ExportBook['readings'][number]): string {
  const dates =
    reading.started_on || reading.finished_on ? ` ${reading.started_on ?? '?'}..${reading.finished_on ?? '?'}` : '';
  const rating = reading.rating === null ? '' : ` ${reading.rating}`;
  return `${reading.status}${dates}${rating}`;
}

/** One CSV row per book, Goodreads columns first. */
export function exportCsvRows(doc: LibraryExport): string[][] {
  return doc.books.map((book) => {
    const { work } = book;
    const edition =
      book.editions.find((e) => book.copies.some((c) => c.edition_id === e.id)) ??
      book.editions.find((e) => e.id === book.readings.findLast((r) => r.edition_id)?.edition_id) ??
      book.editions[0];
    const finished = book.readings.filter((r) => r.status === 'read');
    const rated = book.readings.findLast((r) => r.rating !== null);
    const lastRead = finished.findLast((r) => r.finished_on);
    const added = [...book.copies, ...book.readings].map((row) => row.created_at).sort()[0];
    const [author, ...others] = work.authors;
    const notes = book.copies.flatMap((c) => (c.notes ? [c.notes] : []));
    const values: Record<(typeof exportCsvColumns)[number], string> = {
      'Book Id': edition?.external_ids.find((id) => id.source === 'goodreads')?.value ?? '',
      Title: edition?.title ?? work.title,
      Author: author?.name ?? '',
      'Author l-f': author?.sort_name ?? author?.name ?? '',
      'Additional Authors': others.map((a) => a.name).join(', '),
      ISBN: '',
      ISBN13: edition?.isbn13 ?? '',
      'My Rating': rated?.rating ? String(Math.round(rated.rating)) : '0',
      Publisher: edition?.publisher ?? '',
      Binding: edition?.format ? bindings[edition.format] : '',
      'Number of Pages': edition?.page_count?.toString() ?? '',
      'Year Published': edition?.published_year?.toString() ?? '',
      'Original Publication Year': work.first_published_year?.toString() ?? '',
      'Date Read': slashDate(lastRead?.finished_on),
      'Date Added': slashDate(added),
      Bookshelves: book.shelves.map(shelfSlug).join(', '),
      'Exclusive Shelf': exclusiveShelf(book),
      'My Review': book.readings.findLast((r) => r.review)?.review ?? '',
      'Private Notes': notes.join('\n\n'),
      'Read Count': String(finished.length),
      'Owned Copies': String(book.copies.length),
      'Libresca Rating': rated?.rating?.toString() ?? '',
      'Libresca Readings': book.readings.map(describeReading).join('; '),
      'Libresca Original Title': work.original_title ?? '',
      'Libresca Language': edition?.language ?? '',
      'Libresca Translators': (edition?.contributors ?? [])
        .filter((c) => c.role === 'translator')
        .map((c) => c.name)
        .join(', '),
      'Libresca Lendable Copies': String(book.copies.filter((c) => c.is_lendable).length),
    };
    return exportCsvColumns.map((column) => values[column]);
  });
}

/**
 * A spreadsheet must not run a catalog field as a formula: the catalog is shared, so a
 * title can come from someone else. Such a field gets a leading apostrophe (OWASP).
 */
function csvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** CSV with a BOM, so spreadsheets read accents right, and CRLF line ends (RFC 4180). */
export function exportToCsv(doc: LibraryExport): string {
  const lines = [[...exportCsvColumns], ...exportCsvRows(doc)].map((row) => row.map(csvField).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** `libresca-2026-12-14.csv`, from the export date. */
export function exportFileName(doc: LibraryExport, format: ExportFormat): string {
  return `libresca-${doc.exported_at.slice(0, 10)}.${format}`;
}
