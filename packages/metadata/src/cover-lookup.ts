import { type LookupOptions, lookupIsbn } from './lookup';

/** A cover the catalog can point to: the image itself stays at its source. */
export interface FoundCover {
  source: 'openlibrary' | 'googlebooks';
  id: string;
}

/**
 * The cover of an edition already in the catalog: Open Library first (from the shared cache
 * when it was asked before), Google Books only when it has no cover and only when
 * `allowGoogle`. `failed`: a source did not answer, so a missing cover may still exist.
 */
export async function lookupCover(
  isbn13: string,
  allowGoogle: boolean,
  options: Omit<LookupOptions, 'googleOnlyForGaps' | 'skipSbn'>,
): Promise<{ cover: FoundCover | null; usedGoogle: boolean; failed: boolean }> {
  const lookup = await lookupIsbn(isbn13, {
    ...options,
    googleBooksKey: allowGoogle ? options.googleBooksKey : undefined,
    googleOnlyForGaps: true,
    skipSbn: true,
  });
  const usedGoogle = lookup !== null && lookup.sources.googlebooks !== 'skipped';
  const cover = lookup?.proposal?.cover;
  const failed = lookup !== null && Object.values(lookup.sources).includes('unavailable');
  return { cover: cover ? { source: cover.source, id: cover.id } : null, usedGoogle, failed };
}
