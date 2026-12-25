import { asObject } from './json';
import { text } from './text';

/** Inventaire (CC0 data) knows editions by ISBN; here it is asked only for covers (ADR-0012). */
export function inventaireEditionUrl(isbn13: string): string {
  return `https://inventaire.io/api/entities?action=by-uris&uris=isbn:${isbn13}`;
}

/** The hash of the cover of the edition asked for, the only entity of the answer. */
export function parseInventaireCover(response: unknown): string | null {
  for (const entity of Object.values(asObject(asObject(response).entities))) {
    const url = text(asObject(asObject(entity).image).url);
    const hash = /^\/img\/entities\/([0-9a-f]{40})$/.exec(url ?? '')?.[1];
    if (hash) return hash;
  }
  return null;
}
