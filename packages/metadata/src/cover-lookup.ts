import { inventaireEditionUrl, parseInventaireCover } from './inventaire';
import { type LookupOptions, type SourceOutcome, fromGoogleBooks, lookupIsbn, openData } from './lookup';

/** A cover the catalog can point to: the image itself stays at its source. */
export interface FoundCover {
  source: 'openlibrary' | 'inventaire' | 'googlebooks';
  id: string;
}

export interface CoverLookup {
  cover: FoundCover | null;
  usedGoogle: boolean;
  /** A source did not answer, so a missing cover may still exist. */
  failed: boolean;
}

/**
 * The cover of an edition already in the catalog: the open sources first, Open Library and
 * Inventaire (from the shared cache when they were asked before), Google Books only when
 * they have none and only when `allowGoogle`.
 */
export async function lookupCover(
  isbn13: string,
  allowGoogle: boolean,
  options: Omit<LookupOptions, 'googleOnlyForGaps' | 'skipSbn'>,
): Promise<CoverLookup> {
  const openLibrary = await lookupIsbn(isbn13, { ...options, googleBooksKey: undefined, skipSbn: true });
  if (!openLibrary) return { cover: null, usedGoogle: false, failed: false };
  const cover = openLibrary.proposal?.cover;
  if (cover) return { cover: { source: cover.source, id: cover.id }, usedGoogle: false, failed: false };

  const inventaire = await options.http.getJson(inventaireEditionUrl(openLibrary.isbn13), openData, options.shared);
  const hash = inventaire.status === 'ok' ? parseInventaireCover(inventaire.data) : null;
  if (hash) return { cover: { source: 'inventaire', id: hash }, usedGoogle: false, failed: false };

  const google: SourceOutcome = allowGoogle
    ? await fromGoogleBooks(openLibrary.isbn13, options)
    : { status: 'skipped' };
  const id = google.record?.coverId;
  return {
    cover: id ? { source: 'googlebooks', id } : null,
    usedGoogle: google.status !== 'skipped',
    failed: [openLibrary.sources.openlibrary, inventaire.status, google.status].includes('unavailable'),
  };
}
