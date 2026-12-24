import { cleanText, toIsbn13 } from '@libresca/domain';

import { asArray, asObject, asStrings, without } from './json';
import { roleFromLabel } from './roles';
import type { FoundVolume } from './search';
import { extractYear, invertName, languageCode, text } from './text';
import type { SourceContributor, SourceRecord } from './types';

// OPAC SBN mobile gateway: undocumented but used by SBN's own app (ADR-0008). CC0 data.
const base = 'https://opac.sbn.it/opacmobilegw';

/** Only Italian registration groups are worth asking SBN about. */
export function isItalianIsbn(isbn13: string): boolean {
  return isbn13.startsWith('97888') || isbn13.startsWith('97912');
}

export function sbnSearchUrl(isbn13: string): string {
  return `${base}/search.json?isbn=${isbn13}`;
}

/** Free text. SBN also looks into the notes, where some translations name their original title. */
export function sbnTextSearchUrl(query: string): string {
  return `${base}/search.json?any=${encodeURIComponent(query)}`;
}

export function sbnFullUrl(bid: string): string {
  return `${base}/full.json?bid=${encodeURIComponent(bid)}`;
}

/** The BID of the first printed text in a search response. */
export function sbnBidFromSearch(response: unknown): string | null {
  const record = asArray(asObject(response).briefRecords)
    .map(asObject)
    .find((brief) => typeof brief.tipo === 'string' && brief.tipo.toLowerCase().startsWith('testo'));
  return text(record?.codiceIdentificativo) ?? null;
}

/**
 * "Se questo è un uomo / Primo Levi ; postfazione di Cesare Segre": the title before
 * " / " (without the subtitle after " : "), and the statement of responsibility after it.
 */
function splitTitle(value: string): { title?: string; responsibility: string } {
  const slash = value.indexOf(' / ');
  const full = slash < 0 ? value : value.slice(0, slash);
  const responsibility = slash < 0 ? '' : value.slice(slash + 3);
  const colon = full.indexOf(' : ');
  // SBN leaves a space after an elided article: "L' amore bugiardo".
  const title = text(colon < 0 ? full : full.slice(0, colon))?.replace(
    /(?<!\p{L})(l|un|dell|all|nell|sull|dall|d)(['’]) (?=\p{L})/giu,
    '$1$2',
  );
  return { title, responsibility };
}

/** "edizione italiana a cura di Quirino Principe" gives an editor named Quirino Principe. */
function contributorsFrom(responsibility: string): SourceContributor[] {
  const found: SourceContributor[] = [];
  for (const segment of responsibility.split(' ; ')) {
    const at = segment.lastIndexOf(' di ');
    if (at < 0) continue;
    const role = roleFromLabel(segment.slice(0, at));
    if (!role) continue;
    for (const name of segment.slice(at + 4).split(/\s*,\s*|\s+e\s+/)) {
      const clean = cleanText(name.replace(/[.\]]+$/, ''));
      if (clean) found.push({ name: clean, role });
    }
  }
  return found;
}

/** "Torino : Einaudi, 2015" gives "Einaudi"; also "[2014]" and "c2019". */
function publisherFrom(publication: string): string | undefined {
  const first = publication.split(' ; ')[0] ?? '';
  const colon = first.indexOf(' : ');
  const rest = colon < 0 ? first : first.slice(colon + 3);
  return text(rest.replace(/,?\s*\[?c?\.?\s*\d{4}\]?.*$/, ''));
}

/**
 * The Italian editions of an SBN search, in its order of relevance: printed texts with an
 * Italian ISBN. A search does not say the language of each book, and Italian publishers print
 * foreign texts too: it is Italian when it names a translator, or when every book found is.
 */
export function parseSbnSearch(response: unknown): FoundVolume[] {
  const { briefRecords, facetRecords } = asObject(response);
  const languages = asArray(
    asArray(facetRecords)
      .map(asObject)
      .find((facet) => facet.facetName === 'lingua')?.facetValues,
  );
  const allItalian = languages.length > 0 && languages.every((value) => asArray(value)[1] === 'ita');

  return asArray(briefRecords).flatMap((item): FoundVolume[] => {
    const record = asObject(item);
    const bid = text(record.codiceIdentificativo);
    const isbn13 = typeof record.isbn === 'string' ? toIsbn13(record.isbn) : null;
    const { title, responsibility } = splitTitle(typeof record.titolo === 'string' ? record.titolo : '');
    const printed = typeof record.tipo === 'string' && record.tipo.toLowerCase().startsWith('testo');
    if (!printed || !bid || !title || !isbn13 || !isItalianIsbn(isbn13)) return [];

    const author =
      typeof record.autorePrincipale === 'string'
        ? invertName(record.autorePrincipale)
        : text(responsibility.split(/ ; |, /)[0]);
    const publication = typeof record.pubblicazione === 'string' ? record.pubblicazione : '';
    return [
      {
        title,
        authors: author ? [author] : [],
        edition: {
          source: 'sbn',
          editionId: bid,
          isbn13,
          title,
          publisher: publisherFrom(publication),
          publishedYear: extractYear(publication),
          language: allItalian || /\b(tradu|trad\.)/i.test(responsibility) ? 'it' : undefined,
        },
      },
    ];
  });
}

/** Normalises an SBN full record. */
export function parseSbn(response: unknown): SourceRecord | null {
  const record = asObject(response);
  const bid = text(record.codiceIdentificativo);
  if (!bid) return null;

  const { title, responsibility } = splitTitle(typeof record.titolo === 'string' ? record.titolo : '');
  const headings = asStrings(record.nomi)
    .filter((name) => name.startsWith('[Autore]'))
    .map(invertName);
  const main = typeof record.autorePrincipale === 'string' ? invertName(record.autorePrincipale) : '';
  const authors = (headings.length > 0 ? headings : [main]).filter(Boolean).map((name) => ({ name }));
  const pages = /(\d+)\s*p\b/.exec(typeof record.descrizioneFisica === 'string' ? record.descrizioneFisica : '');
  const publication = typeof record.pubblicazione === 'string' ? record.pubblicazione : '';

  return {
    source: 'sbn',
    editionId: bid,
    goodreadsIds: [],
    title,
    authors,
    publisher: publisherFrom(publication),
    publishedYear: extractYear(publication),
    pageCount: pages ? Number(pages[1]) : undefined,
    language: languageCode(text(record.linguaPubblicazione)),
    contributors: contributorsFrom(responsibility),
    // `copertina` embeds SBN's LibraryThing developer key: never stored. Holdings and
    // citations are bulky and add nothing to the catalog.
    raw: without(record, ['copertina', 'localizzazioni', 'citazioni']),
  };
}
