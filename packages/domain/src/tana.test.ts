import { describe, expect, it } from 'vitest';

import {
  type TanaCopyRow,
  type TanaReadingRow,
  type TanaWork,
  buildTana,
  editionCoverUrl,
  coverOrigin,
  editionsToCover,
  editionsWithoutCover,
  foldText,
  matchesTana,
  ownStatesByWork,
  parseTanaView,
  preferredEditions,
  sortTana,
  tanaCounts,
  tanaViewQuery,
} from './tana';

const work = (id: string, title: string, author = 'Italo Calvino', sortName: string | null = null): TanaWork => ({
  id,
  title,
  authors: [{ name: author, sort_name: sortName }],
  editions: [
    { id: `${id}-a`, cover_source: null, cover_id: null, cover_path: null },
    { id: `${id}-b`, cover_source: 'openlibrary', cover_id: '42', cover_path: null },
  ],
});

const copy = (w: TanaWork, created: string, extra: Partial<TanaCopyRow> = {}): TanaCopyRow => ({
  edition_id: `${w.id}-a`,
  is_lendable: false,
  created_at: created,
  work: w,
  ...extra,
});

const reading = (w: TanaWork, created: string, extra: Partial<TanaReadingRow> = {}): TanaReadingRow => ({
  status: 'read',
  started_on: null,
  finished_on: null,
  rating_quarter: null,
  edition_id: null,
  created_at: created,
  work: w,
  ...extra,
});

const citta = work('w1', 'Le città invisibili', 'Italo Calvino', 'Calvino, Italo');
const rosa = work('w2', 'Il nome della rosa', 'Umberto Eco', 'Eco, Umberto');
const lezioni = work('w3', 'Lezioni americane', 'Italo Calvino', 'Calvino, Italo');

describe('buildTana', () => {
  it('puts copies and readings of the same work in one book, without merging them', () => {
    const [book, ...rest] = buildTana(
      [copy(citta, '2026-01-02T10:00:00Z', { is_lendable: true }), copy(citta, '2026-03-01T10:00:00Z')],
      [
        reading(citta, '2026-01-05T10:00:00Z', { finished_on: '2019-05-01', rating_quarter: 7 }),
        reading(citta, '2026-02-01T10:00:00Z', { finished_on: '2024-03-18', rating_quarter: 9 }),
        reading(citta, '2026-04-01T10:00:00Z', { status: 'reading', started_on: '2026-04-01' }),
      ],
    );
    expect(rest).toEqual([]);
    expect(book).toMatchObject({
      workId: 'w1',
      authors: ['Italo Calvino'],
      authorSort: 'Calvino, Italo',
      copies: 2,
      lendable: true,
      status: 'reading',
      readCount: 2,
      ratingQuarter: 9,
      lastFinishedOn: '2024-03-18',
      addedAt: '2026-01-02T10:00:00Z',
    });
  });

  it('keeps wishes as books of their own, marked as wished', () => {
    const books = buildTana(
      [copy(citta, '2026-01-01T00:00:00Z')],
      [],
      [],
      [{ created_at: '2026-02-01T00:00:00Z', work: rosa }],
    );
    expect(books.map((book) => [book.workId, book.copies, book.wished])).toEqual([
      ['w1', 1, false],
      [rosa.id, 0, true],
    ]);
    expect(books.filter((book) => matchesTana(book, '', ['wished'])).map((book) => book.workId)).toEqual([rosa.id]);
  });

  it('keeps books read but not owned, and books only on a shelf', () => {
    const books = buildTana(
      [],
      [reading(rosa, '2026-01-01T00:00:00Z')],
      [
        { shelf_id: 's1', created_at: '2026-02-01T00:00:00Z', work: lezioni },
        { shelf_id: 's2', created_at: '2026-02-02T00:00:00Z', work: lezioni },
      ],
    );
    expect(books.map((book) => [book.workId, book.copies, book.status, book.shelfIds])).toEqual([
      ['w2', 0, 'read', []],
      ['w3', 0, null, ['s1', 's2']],
    ]);
  });

  it("prefers the cover of the copy's edition, then the reading's, then any", () => {
    const withCovers: TanaWork = {
      ...citta,
      editions: [
        { id: 'own', cover_source: 'upload', cover_id: null, cover_path: 'a/b.jpg' },
        { id: 'read', cover_source: 'googlebooks', cover_id: 'g', cover_path: null },
        { id: 'any', cover_source: 'openlibrary', cover_id: '1', cover_path: null },
      ],
    };
    const owned = buildTana([copy(withCovers, '2026-01-01T00:00:00Z', { edition_id: 'own' })], []);
    expect(owned[0]?.coverEdition?.id).toBe('own');
    const read = buildTana([], [reading(withCovers, '2026-01-01T00:00:00Z', { edition_id: 'read' })]);
    expect(read[0]?.coverEdition?.id).toBe('read');
    expect(buildTana([copy(citta, '2026-01-01T00:00:00Z')], [])[0]?.coverEdition?.id).toBe('w1-b');
  });
});

describe('editionCoverUrl', () => {
  it('builds the URL of a photo or of a live cover, and nothing otherwise', () => {
    const base = { cover_id: null, cover_path: null };
    expect(editionCoverUrl({ ...base, cover_source: 'upload', cover_path: 'a/b.jpg' }, 'https://x.co/')).toBe(
      'https://x.co/storage/v1/object/public/covers/a/b.jpg',
    );
    expect(editionCoverUrl({ ...base, cover_source: 'openlibrary', cover_id: '42' }, '')).toContain('/b/id/42-M');
    expect(editionCoverUrl({ ...base, cover_source: 'generated' }, '')).toBeNull();
    expect(editionCoverUrl(null, '')).toBeNull();
  });
});

describe('matchesTana and tanaCounts', () => {
  const books = buildTana(
    [copy(citta, '2026-01-01T00:00:00Z', { is_lendable: true }), copy(rosa, '2026-01-02T00:00:00Z')],
    [
      reading(citta, '2026-01-01T00:00:00Z', { status: 'reading' }),
      reading(rosa, '2026-01-01T00:00:00Z'),
      reading(lezioni, '2026-01-01T00:00:00Z', { status: 'want' }),
    ],
  );
  const ids = (query: string, filters: Parameters<typeof matchesTana>[2]) =>
    books.filter((book) => matchesTana(book, query, filters)).map((book) => book.workId);

  it('searches titles and authors without accents or case', () => {
    expect(ids('CITTA', [])).toEqual(['w1']);
    expect(ids('calvino', [])).toEqual(['w1', 'w3']);
    expect(ids('  ', [])).toEqual(['w1', 'w2', 'w3']);
    expect(foldText('Àgata Funghétti')).toBe('agata funghetti');
  });

  it('widens with reading chips and narrows with copy chips', () => {
    expect(ids('', ['reading', 'want'])).toEqual(['w1', 'w3']);
    expect(ids('', ['owned'])).toEqual(['w1', 'w2']);
    expect(ids('', ['owned', 'lendable'])).toEqual(['w1']);
    expect(ids('', ['want', 'owned'])).toEqual([]);
    expect(ids('calvino', ['read'])).toEqual([]);
  });

  it('counts each chip on its own', () => {
    expect(tanaCounts(books)).toEqual({
      reading: 1,
      read: 1,
      want: 1,
      abandoned: 0,
      owned: 2,
      lendable: 1,
      wished: 0,
    });
  });
});

describe('sortTana', () => {
  const books = buildTana(
    [copy(rosa, '2026-03-01T00:00:00Z'), copy(citta, '2026-01-01T00:00:00Z'), copy(lezioni, '2026-02-01T00:00:00Z')],
    [],
  );
  const order = (o: Parameters<typeof sortTana>[1]) => sortTana(books, o, 'it').map((book) => book.title);

  it('sorts by date added, title or author', () => {
    expect(order('recent')).toEqual(['Il nome della rosa', 'Lezioni americane', 'Le città invisibili']);
    expect(order('title')).toEqual(['Il nome della rosa', 'Le città invisibili', 'Lezioni americane']);
    expect(order('author')).toEqual(['Le città invisibili', 'Lezioni americane', 'Il nome della rosa']);
  });
});

describe('editionsWithoutCover', () => {
  const bare = (id: string, editions: string[]): TanaWork => ({
    id,
    title: id,
    authors: [],
    editions: editions.map((edition) => ({ id: edition, cover_source: null, cover_id: null, cover_path: null })),
  });

  it('skips a book that already shows a cover', () => {
    expect(editionsWithoutCover([copy(citta, '2026-01-01')], [])).toEqual([]);
  });

  it('takes the editions of the copies and readings of a book without cover', () => {
    const w = bare('w9', ['e3', 'e1', 'e2']);
    const owned = { ...copy(w, '2026-01-01'), edition_id: 'e3' };
    expect(editionsWithoutCover([owned], [reading(w, '2026-01-02', { edition_id: 'e1' })])).toEqual(['e1', 'e3']);
  });

  it('falls back to every edition of the work, once, in id order', () => {
    const w = bare('w8', ['e5', 'e4']);
    const other = bare('w7', ['e0']);
    expect(
      editionsWithoutCover(
        [],
        [reading(w, '2026-01-01'), reading(w, '2026-01-02')],
        [{ shelf_id: 's1', created_at: '2026-01-03', work: other }],
      ),
    ).toEqual(['e0', 'e4', 'e5']);
  });
});

describe('preferredEditions', () => {
  it("puts the reader's language first, then the most recent", () => {
    const edition = (id: string, language: string | null, published_year: number | null) => ({
      id,
      language,
      published_year,
    });
    const editions = [edition('en', 'en', 2024), edition('old', 'it', null), edition('it', 'it', 2010)];
    expect(preferredEditions(editions, 'it').map(({ id }) => id)).toEqual(['it', 'old', 'en']);
    expect(editions[0]?.id).toBe('en');
  });
});

describe('the view in the address', () => {
  const read = (query: string) => {
    const params = new Map(query.split('&').map((pair) => pair.split('=') as [string, string]));
    return parseTanaView({ get: (name) => decodeURIComponent(params.get(name) ?? '') || null });
  };

  it('is empty when nothing was chosen', () => {
    const view = read('');
    expect(view).toEqual({ query: '', filters: [], order: 'recent', mode: null });
    expect(tanaViewQuery(view)).toBe('');
  });

  it('comes back as it was written', () => {
    const view = { query: 'città & co', filters: ['read', 'lendable'], order: 'author', mode: 'grid' } as const;
    expect(read(tanaViewQuery({ ...view, filters: [...view.filters] }))).toEqual(view);
  });

  it('leaves out what it does not know', () => {
    expect(read('show=read,stolen&sort=colour&view=map')).toEqual({
      query: '',
      filters: ['read'],
      order: 'recent',
      mode: null,
    });
  });
});

describe('ownStatesByWork', () => {
  it('keeps owning and reading apart, with the most recent reading', () => {
    const row = (work_id: string, status: 'read' | 'reading', finished_on: string | null) => ({
      work_id,
      status,
      started_on: null,
      finished_on,
      created_at: '2026-01-01T00:00:00Z',
    });
    expect(
      ownStatesByWork(
        ['w1', 'w2'],
        [row('w2', 'read', '2025-01-01'), row('w2', 'reading', null), row('w3', 'read', null)],
      ),
    ).toEqual({
      w1: { owned: true, status: null },
      w2: { owned: true, status: 'reading' },
      w3: { owned: false, status: 'read' },
    });
  });
});

describe('editionsToCover', () => {
  const edition = (
    isbn13: string | null,
    language: string | null,
    published_year: number,
    cover_source: 'openlibrary' | 'upload' | null = null,
  ) => ({ isbn13, language, published_year, cover_source });

  it('asks for the Italian editions even when a foreign one has a cover, newest first', () => {
    const old = edition('1', 'it', 1990);
    const recent = edition('2', 'it', 2020);
    expect(editionsToCover([edition('3', 'en', 2021, 'openlibrary'), old, recent], 'it')).toEqual([recent, old]);
  });

  it('asks for nothing when an edition in the language has a cover or a photo', () => {
    expect(editionsToCover([edition('1', 'it', 1990, 'upload'), edition('2', 'it', 2020)], 'it')).toEqual([]);
  });

  it('falls back to foreign editions, at most two and only with an ISBN', () => {
    const editions = [
      edition(null, 'en', 2024),
      edition('1', 'en', 2023),
      edition('2', 'fr', 2022),
      edition('3', 'en', 2021),
    ];
    expect(editionsToCover(editions, 'it').map(({ isbn13 }) => isbn13)).toEqual(['1', '2']);
    expect(editionsToCover([edition('1', 'en', 2023, 'openlibrary')], 'it')).toEqual([]);
  });
});

describe('coverOrigin', () => {
  const isbn13 = '9788806219451';
  it('names the source of a cover and links its page', () => {
    expect(coverOrigin({ cover_source: 'googlebooks', cover_id: 'ab_C-1', isbn13 })).toEqual({
      source: 'googlebooks',
      url: 'https://books.google.com/books?id=ab_C-1',
    });
    expect(coverOrigin({ cover_source: 'inventaire', cover_id: 'd4ae', isbn13 })?.url).toBe(
      'https://inventaire.io/entity/isbn:9788806219451',
    );
    expect(coverOrigin({ cover_source: 'openlibrary', cover_id: '12', isbn13: null })?.url).toBe(
      'https://openlibrary.org',
    );
  });

  it('says nothing of our own covers', () => {
    expect(coverOrigin({ cover_source: 'upload', cover_id: null, isbn13 })).toBeNull();
    expect(coverOrigin({ cover_source: null, cover_id: null, isbn13 })).toBeNull();
  });
});
