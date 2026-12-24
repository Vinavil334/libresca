import { describe, expect, it } from 'vitest';

import { type CatalogHit, catalogAnswers as answers } from './catalog-search';

const hit = (titles: string | string[], ...authorNames: string[]): CatalogHit => ({
  titles: [titles].flat(),
  authorNames,
  languages: ['en', 'it'],
});
const catalogAnswers = (query: string, hits: CatalogHit[]) => answers(query, hits, 'it');
const rose = hit(['Il nome della rosa', 'The Name of the Rose'], 'Umberto Eco');

describe('catalogAnswers', () => {
  it.each([
    ['the whole title', 'il nome della rosa'],
    ['without article, case and accents', 'NOME DELLA RÒSA'],
    ['the title of another edition', 'the name of the rose'],
    ['title and author, in any order', 'eco nome della rosa'],
    ['two telling words of the title', 'nome rosa'],
  ])('is answered by %s', (_, query) => {
    expect(catalogAnswers(query, [rose])).toBe(true);
  });

  it('knows a title without its subtitle', () => {
    expect(catalogAnswers('zorfo', [hit('Zorfo: storia di un fungo', 'Ada Muskio')])).toBe(true);
    expect(catalogAnswers('zorfo muskio', [hit('Zorfo - Una storia', 'Ada Muskio')])).toBe(true);
  });

  it('finds a title made of short words', () => {
    expect(catalogAnswers('it', [hit('It', 'Stephen King')])).toBe(true);
    expect(catalogAnswers('io e te', [hit('Io e te', 'Niccolò Ammaniti')])).toBe(true);
  });

  it('is not answered by a longer title, a sequel or a resemblance', () => {
    expect(catalogAnswers('dune', [hit('Dune Messiah', 'Frank Herbert')])).toBe(false);
    expect(catalogAnswers('dune messiah', [hit('Dune', 'Frank Herbert')])).toBe(false);
    expect(catalogAnswers('il nome della rsa', [rose])).toBe(false);
  });

  it('needs the words in one work, not spread over several', () => {
    expect(catalogAnswers('zorfo felce', [hit('Zorfo', 'Ada Muskio'), hit('Altro', 'Marta Felce')])).toBe(false);
  });

  it('needs a few works for an author alone or one common word', () => {
    const books = ['Uno', 'Due', 'Tre'].map((title) => hit(title, 'Elena Ferrante'));
    expect(catalogAnswers('elena ferrante', books.slice(0, 2))).toBe(false);
    expect(catalogAnswers('elena ferrante', books)).toBe(true);
  });

  it("is not answered by a book without an edition in the reader's language", () => {
    const foreign = { ...hit('Zorfo', 'Ada Muskio'), languages: ['en', null] };
    expect(answers('zorfo', [foreign], 'it')).toBe(false);
    expect(answers('zorfo', [foreign], 'en')).toBe(true);
    expect(answers('muskio', [foreign, foreign, foreign], 'it')).toBe(false);
  });

  it('is not answered by nothing', () => {
    expect(catalogAnswers('rosa', [])).toBe(false);
    expect(catalogAnswers('…', [rose])).toBe(false);
  });
});
