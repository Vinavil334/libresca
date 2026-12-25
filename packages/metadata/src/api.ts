import type { MatchedCandidate } from './catalog-match';
import type { SearchSource } from './search';
import type { EditionProposal, SourceName, SourceStatus } from './types';

/**
 * Body of `GET /api/v1/books/isbn/{isbn}`, shared by the web app and a future mobile app.
 * `Edition` is the catalog edition type of the caller (`EditionDetails` in `@libresca/data`).
 *
 * - `catalog` (200): the edition is already in the catalog; no source was asked.
 * - `proposal` (200): not in the catalog; the merged card from the sources. `catalogWork`:
 *   the catalog work with the same Open Library work id, which the new edition belongs to.
 * - `not_found` (404): no source has it; the client opens manual entry.
 */
export type IsbnLookupResponse<Edition = unknown> =
  | { status: 'catalog'; isbn13: string; edition: Edition }
  | {
      status: 'proposal';
      isbn13: string;
      sources: Record<SourceName, SourceStatus>;
      proposal: EditionProposal;
      catalogWork?: { id: string; title: string };
    }
  | { status: 'not_found'; isbn13: string; sources: Record<SourceName, SourceStatus> };

/**
 * Body of `GET /api/v1/books/search?q=[&scope=catalog]` (200). `Work` is the catalog work type of
 * the caller (`FoundWork` in `@libresca/data`).
 *
 * - `catalog`: works already in the catalog matching the query, best first.
 * - `answered`: the catalog alone answers the query (`catalogAnswers` in `@libresca/domain`):
 *   the client offers to search elsewhere instead of doing it at once.
 * - `candidates`: works found by Open Library and Google Books. `catalogMatch` points to the
 *   catalog work they are (`identifier`) or probably are (`title_author`): the client offers
 *   that work first instead of creating a duplicate.
 *   With `scope=catalog` the sources are not asked: they are all `skipped` and there are no candidates.
 * - `bosco`: the friends who have the catalog works above or the matched ones.
 * - `mine`: which of those works the caller owns or has a reading of.
 */
export interface BookSearchResponse<Work = unknown> {
  query: string;
  catalog: Work[];
  answered: boolean;
  sources: Record<SearchSource, SourceStatus>;
  candidates: MatchedCandidate[];
  /** Names of the friends who own or have read each catalog work found, by work id ("Nel tuo Bosco"). */
  bosco?: Record<string, string[]>;
  /** Where the caller stands with each catalog work found that they own or have a reading of, by work id. */
  mine?: Record<string, { owned: boolean; status: 'want' | 'reading' | 'read' | 'abandoned' | null }>;
}

/**
 * Error bodies: 400 `invalid_isbn`, `invalid_query`, `invalid_choice`, `invalid_format`,
 * `empty` or `not_goodreads`, 401 `unauthorized`, 403 `inactive` or `forbidden`, 404 `not_found`,
 * 413 `too_large`, 429 `rate_limited`, 500 `failed`.
 */
export interface ApiError {
  error:
    | 'invalid_isbn'
    | 'invalid_query'
    | 'invalid_choice'
    | 'invalid_format'
    | 'empty'
    | 'not_goodreads'
    | 'unauthorized'
    | 'inactive'
    | 'forbidden'
    | 'not_found'
    | 'too_large'
    | 'rate_limited'
    | 'failed';
}
