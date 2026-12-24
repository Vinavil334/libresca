import { foldText } from './tana';

/** A catalog work as far as judging a search needs it. */
export interface CatalogHit {
  /** The title of the work and those of its editions. */
  titles: string[];
  /** Every name of every author, alternate names included. */
  authorNames: string[];
  /** The languages of its editions, when known. */
  languages: (string | null)[];
}

/** Works that must match before a vague search ("Ferrante", "rosa") counts as answered. */
const enoughWorks = 3;
/** Shorter words ("il", "the", "una") say little about which book is wanted. */
const tellingLength = 4;

const articles = new Set(['il', 'lo', 'la', 'i', 'gli', 'le', 'l', 'un', 'uno', 'una', 'the', 'a', 'an']);

function wordsOf(text: string): string[] {
  return foldText(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Without the leading article: "nome della rosa" is "Il nome della rosa". */
function titleKey(words: string[]): string {
  return (words.length > 1 && articles.has(words[0] ?? '') ? words.slice(1) : words).join(' ');
}

/** The title as written and without its subtitle: "Sapiens: a brief history" is also "Sapiens". */
function titleKeys(title: string): string[] {
  return [title, title.split(/[:(]| [-–] /)[0] ?? ''].map((form) => titleKey(wordsOf(form))).filter(Boolean);
}

/**
 * Whether the catalog alone answers a search, so the external sources need not be asked
 * (they stay one tap away). It does when some work is clearly the book in the query: all
 * the words are in its title and authors, and they give the whole title or at least two
 * telling words of it. A vaguer query, such as a surname, needs a few works.
 *
 * Works without an edition in the reader's language do not count: that edition is what they
 * want, and the sources may have it.
 */
export function catalogAnswers(query: string, hits: CatalogHit[], language: string): boolean {
  const asked = wordsOf(query);
  if (asked.length === 0) return false;

  let covering = 0;
  for (const hit of hits.filter(({ languages }) => languages.includes(language))) {
    const authorWords = new Set(hit.authorNames.flatMap(wordsOf));
    for (const title of hit.titles) {
      const titleWords = new Set(wordsOf(title));
      if (!asked.every((word) => titleWords.has(word) || authorWords.has(word))) continue;

      const keys = titleKeys(title);
      const withoutAuthor = asked.filter((word) => !authorWords.has(word));
      if (keys.includes(titleKey(asked)) || keys.includes(titleKey(withoutAuthor))) return true;
      if (withoutAuthor.filter((word) => word.length >= tellingLength).length >= 2) return true;
      covering++;
      break;
    }
  }
  return covering >= enoughWorks;
}
