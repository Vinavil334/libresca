import { coverUrl, toIsbn13 } from '@libresca/domain';

import type { CachePolicy, HttpClient } from './http';
import { asArray, asObject, asStrings, keyId } from './json';
import { extractYear, languageCode, matchKey, positiveInt, surnameKey, text } from './text';
import { parseSbnSearch, sbnTextSearchUrl } from './sbn';
import type { SourceStatus } from './types';

/** The sources asked by a title search. */
export type SearchSource = 'openlibrary' | 'googlebooks' | 'sbn';

export interface CandidateCover {
  /** SBN has no covers. */
  source: Exclude<SearchSource, 'sbn'>;
  id: string;
  url: string;
}

/** An edition found by a search: enough to recognise it and to look it up by ISBN. */
export interface CandidateEdition {
  source: SearchSource;
  /** Open Library edition key, Google Books volume id or SBN BID. */
  editionId: string;
  /** Missing for editions without an ISBN: the client offers manual entry instead. */
  isbn13?: string;
  title?: string;
  publisher?: string;
  publishedYear?: number;
  language?: string;
  cover?: CandidateCover;
}

/**
 * A work found by the sources, with the editions this search turned up. Choosing an
 * edition with an ISBN leads to `GET /api/v1/books/isbn/{isbn}` for the full card.
 */
export interface WorkCandidate {
  /** Unique within a response, for list keys: `openlibrary:OL15W`, `googlebooks:<volume id>`, `sbn:<BID>`. */
  key: string;
  title: string;
  authors: string[];
  firstPublishedYear?: number;
  /** The Open Library work key: the only work-level identifier the sources give. */
  openLibraryWorkId?: string;
  /** Editions Open Library knows for the work; `editions` holds only those found here. */
  editionCount?: number;
  cover?: CandidateCover;
  editions: CandidateEdition[];
  sources: SearchSource[];
}

/** A candidate with every ISBN known for its work, used to recognise it in the catalog. */
export interface SearchHit extends WorkCandidate {
  isbns: string[];
}

export interface BookSearch {
  sources: Record<SearchSource, SourceStatus>;
  hits: SearchHit[];
}

const openLibraryLimit = 10;
const googleBooksLimit = 20;
/** Most candidates returned by one search. */
export const maxCandidates = 20;

const openLibraryFields = [
  'key',
  'title',
  'author_name',
  'first_publish_year',
  'edition_count',
  'cover_i',
  'isbn',
  'editions',
  'editions.key',
  'editions.title',
  'editions.isbn',
  'editions.publisher',
  'editions.publish_year',
  'editions.language',
  'editions.cover_i',
].join(',');

/** `lang` makes Open Library put its best edition in that language of each work under `editions`. */
export function openLibrarySearchUrl(query: string, language = 'it'): string {
  const params = new URLSearchParams({
    q: query,
    fields: openLibraryFields,
    limit: String(openLibraryLimit),
    lang: language,
  });
  return `https://openlibrary.org/search.json?${params.toString()}`;
}

export function googleBooksSearchUrl(
  query: string,
  { apiKey, quotaUser }: { apiKey: string; quotaUser?: string },
): string {
  const params = new URLSearchParams({
    q: query,
    country: 'IT',
    printType: 'books',
    maxResults: String(googleBooksLimit),
    fields: 'items(id,volumeInfo(title,authors,publisher,publishedDate,industryIdentifiers,language,imageLinks))',
    key: apiKey,
  });
  if (quotaUser) params.set('quotaUser', quotaUser);
  return `https://www.googleapis.com/books/v1/volumes?${params.toString()}`;
}

function isbnsOf(values: unknown): string[] {
  const found = asStrings(values).flatMap((value) => {
    const isbn13 = toIsbn13(value);
    return isbn13 ? [isbn13] : [];
  });
  return [...new Set(found)];
}

function cover(source: CandidateCover['source'], id: string | undefined): CandidateCover | undefined {
  const url = id ? coverUrl(source, id) : null;
  return id && url ? { source, id, url } : undefined;
}

function openLibraryCoverId(value: unknown): string | undefined {
  return typeof value === 'number' && value > 0 ? String(value) : undefined;
}

function names(values: unknown): string[] {
  return asStrings(values).flatMap((name) => {
    const clean = text(name);
    return clean ? [clean] : [];
  });
}

/** Works from an Open Library search, in its order of relevance. */
export function parseOpenLibrarySearch(response: unknown): SearchHit[] {
  return asArray(asObject(response).docs).flatMap((item): SearchHit[] => {
    const doc = asObject(item);
    const workId = keyId(doc.key);
    const title = text(doc.title);
    if (!workId || !title) return [];

    const editionDoc = asObject(asArray(asObject(doc.editions).docs)[0]);
    const editionId = keyId(editionDoc.key);
    const editionCover = cover('openlibrary', openLibraryCoverId(editionDoc.cover_i));
    const editions: CandidateEdition[] = editionId
      ? [
          {
            source: 'openlibrary',
            editionId,
            isbn13: isbnsOf(editionDoc.isbn)[0],
            title: text(editionDoc.title),
            publisher: text(asStrings(editionDoc.publisher)[0]),
            publishedYear: positiveInt(asArray(editionDoc.publish_year)[0]),
            language: languageCode(text(asStrings(editionDoc.language)[0])),
            cover: editionCover,
          },
        ]
      : [];

    return [
      {
        key: `openlibrary:${workId}`,
        title,
        authors: names(doc.author_name),
        firstPublishedYear: positiveInt(doc.first_publish_year),
        openLibraryWorkId: workId,
        editionCount: positiveInt(doc.edition_count),
        cover: cover('openlibrary', openLibraryCoverId(doc.cover_i)) ?? editionCover,
        editions,
        sources: ['openlibrary'],
        isbns: [...new Set([...isbnsOf(doc.isbn), ...editions.flatMap((e) => (e.isbn13 ? [e.isbn13] : []))])],
      },
    ];
  });
}

/** One edition found by Google Books or SBN, with the title and authors it was published under. */
export interface FoundVolume {
  edition: CandidateEdition;
  title: string;
  authors: string[];
}

/** Volumes from a Google Books search, in its order of relevance. Nothing is kept as payload. */
export function parseGoogleBooksSearch(response: unknown): FoundVolume[] {
  return asArray(asObject(response).items).flatMap((item): FoundVolume[] => {
    const volume = asObject(item);
    const id = text(volume.id);
    const info = asObject(volume.volumeInfo);
    const title = text(info.title);
    if (!id || !title) return [];

    const identifiers = asArray(info.industryIdentifiers).map((entry) => asObject(entry).identifier);
    const hasImage = Object.keys(asObject(info.imageLinks)).length > 0;
    return [
      {
        title,
        authors: names(info.authors),
        edition: {
          source: 'googlebooks',
          editionId: id,
          isbn13: isbnsOf(identifiers)[0],
          title,
          publisher: text(info.publisher),
          publishedYear: extractYear(text(info.publishedDate)),
          language: languageCode(text(info.language)),
          cover: hasImage ? cover('googlebooks', id) : undefined,
        },
      },
    ];
  });
}

/** Places gained by a candidate in the reader's language: enough to pass its original, not to ignore relevance. */
const languageBonus = 5;

/** Same title and same first-author surname: how the volumes are grouped. */
function groupKey(title: string, authors: string[]): string {
  return `${matchKey(title)}|${surnameKey(authors[0] ?? '')}`;
}

/**
 * Joins the result lists into works. A volume of Google Books or SBN joins an Open Library work
 * only through a shared ISBN, so no work identity is ever claimed from a title alone.
 * Volumes left over are grouped by title and first author; they carry no work id.
 * Candidates keep the relevance order of their sources, Open Library first on a tie, but one
 * with an edition in the reader's language moves up a few places, and shows that edition first.
 */
export function mergeSearchResults(
  openLibrary: SearchHit[],
  googleBooks: FoundVolume[],
  { sbn = [], language = 'it' }: { sbn?: FoundVolume[]; language?: string } = {},
): SearchHit[] {
  const ranked = openLibrary.map((hit, rank) => ({ hit: structuredClone(hit), rank, tie: 0 }));
  const byGroup = new Map<string, (typeof ranked)[number]>();

  const join = (volume: FoundVolume, rank: number, tie: number) => {
    const { edition } = volume;
    const isbn13 = edition.isbn13;
    const work = isbn13 ? ranked.find((entry) => entry.tie === 0 && entry.hit.isbns.includes(isbn13)) : undefined;
    const key = groupKey(volume.title, volume.authors);
    const target = work ?? byGroup.get(key);

    if (target) {
      const { hit } = target;
      if (!isbn13 || !hit.editions.some((known) => known.isbn13 === isbn13)) hit.editions.push(edition);
      if (!hit.sources.includes(edition.source)) hit.sources.push(edition.source);
      if (isbn13 && !hit.isbns.includes(isbn13)) hit.isbns.push(isbn13);
      hit.cover ??= edition.cover;
      return;
    }

    const entry = {
      hit: {
        key: `${edition.source}:${edition.editionId}`,
        title: volume.title,
        authors: volume.authors,
        cover: edition.cover,
        editions: [edition],
        sources: [edition.source],
        isbns: isbn13 ? [isbn13] : [],
      },
      rank,
      tie,
    };
    ranked.push(entry);
    byGroup.set(key, entry);
  };
  googleBooks.forEach((volume, rank) => join(volume, rank, 1));
  sbn.forEach((volume, rank) => join(volume, rank, 2));

  const readable = (edition: CandidateEdition) => edition.language === language;
  return ranked
    .map(({ hit, rank, tie }) => {
      const own = hit.editions.filter(readable);
      if (own.length === 0) return { hit, rank, tie };
      const editions = [...own, ...hit.editions.filter((edition) => !readable(edition))];
      const cover = own.find((edition) => edition.cover)?.cover ?? hit.cover;
      return { hit: { ...hit, cover, editions }, rank: rank - languageBonus, tie };
    })
    .sort((a, b) => a.rank - b.rank || a.tie - b.tie)
    .slice(0, maxCandidates)
    .map((entry) => entry.hit);
}

/** Open search results may be kept for a while; Google Books only as long as its headers allow. */
const openData: CachePolicy = { kind: 'fixed', ttlMs: 10 * 60 * 1000 };
const googleData: CachePolicy = { kind: 'header' };

export interface SearchOptions {
  /** The reader's language, `it` when missing. */
  language?: string;
  http: HttpClient;
  /** Without a key Google Books is skipped. */
  googleBooksKey?: string;
  quotaUser?: string;
  /** Also ask SBN, which knows most Italian editions: for a person who searches, not for imports. */
  askSbn?: boolean;
}

function status(found: number): SourceStatus {
  return found > 0 ? 'found' : 'not_found';
}

async function searchOpenLibrary(query: string, { http, language }: SearchOptions) {
  const response = await http.getJson(openLibrarySearchUrl(query, language), openData);
  if (response.status !== 'ok') return { status: 'unavailable' as const, hits: [] };
  const hits = parseOpenLibrarySearch(response.data);
  return { status: status(hits.length), hits };
}

async function searchGoogleBooks(query: string, options: SearchOptions) {
  if (!options.googleBooksKey) return { status: 'skipped' as const, volumes: [] };
  const url = googleBooksSearchUrl(query, { apiKey: options.googleBooksKey, quotaUser: options.quotaUser });
  const response = await options.http.getJson(url, googleData);
  if (response.status !== 'ok') return { status: 'unavailable' as const, volumes: [] };
  const volumes = parseGoogleBooksSearch(response.data);
  return { status: status(volumes.length), volumes };
}

async function searchSbn(query: string, { http, askSbn }: SearchOptions) {
  if (!askSbn) return { status: 'skipped' as const, volumes: [] };
  const response = await http.getJson(sbnTextSearchUrl(query), openData);
  if (response.status !== 'ok') return { status: 'unavailable' as const, volumes: [] };
  const volumes = parseSbnSearch(response.data);
  return { status: status(volumes.length), volumes };
}

/**
 * Searches Open Library, Google Books and, when asked, SBN in parallel for free text (title, author or
 * both) and merges the results into works. A failing source never fails the search.
 * The query must already be validated with `searchQuery` from `@libresca/domain`.
 */
export async function searchBooks(query: string, options: SearchOptions): Promise<BookSearch> {
  const [openLibrary, googleBooks, sbn] = await Promise.all([
    searchOpenLibrary(query, options),
    searchGoogleBooks(query, options),
    searchSbn(query, options),
  ]);
  return {
    sources: { openlibrary: openLibrary.status, googlebooks: googleBooks.status, sbn: sbn.status },
    hits: mergeSearchResults(openLibrary.hits, googleBooks.volumes, { sbn: sbn.volumes, language: options.language }),
  };
}
