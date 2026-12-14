import { describe, expect, it } from 'vitest';

import {
  type ExportInput,
  buildLibraryExport,
  exportCsvColumns,
  exportCsvRows,
  exportFileName,
  exportToCsv,
  isExportFormat,
} from './export';
import { parseCsv, parseGoodreadsExport } from './goodreads';

const at = (day: string) => `${day}T10:00:00Z`;
const now = new Date('2026-12-14T15:00:00Z');

function input(): ExportInput {
  return {
    account: { handle: 'giulio', display_name: 'Giulio', locale: 'it' },
    works: [
      {
        id: 'w-rosa',
        title: 'Il nome della rosa',
        original_title: null,
        original_language: 'it',
        first_published_year: 1980,
        description: null,
        authors: [{ name: 'Umberto Eco', sort_name: 'Eco, Umberto' }],
      },
      {
        id: 'w-dune',
        title: 'Dune',
        original_title: 'Dune',
        original_language: 'en',
        first_published_year: 1965,
        description: 'Arrakis.',
        authors: [{ name: 'Frank Herbert', sort_name: 'Herbert, Frank' }],
      },
      {
        id: 'w-shelf',
        title: 'Città invisibili, "Le"',
        original_title: null,
        original_language: null,
        first_published_year: null,
        description: null,
        authors: [],
      },
      {
        id: 'w-unused',
        title: 'Nobody reads this',
        original_title: null,
        original_language: null,
        first_published_year: null,
        description: null,
        authors: [],
      },
    ],
    editions: [
      {
        id: 'e-rosa',
        work_id: 'w-rosa',
        title: 'Il nome della rosa',
        isbn13: '9788845292613',
        language: 'it',
        publisher: 'Bompiani',
        published_year: 2012,
        format: 'paperback',
        page_count: 624,
        contributors: [],
        external_ids: [{ source: 'goodreads', value: '119073' }],
      },
      {
        id: 'e-dune',
        work_id: 'w-dune',
        title: 'Dune',
        isbn13: '9788834739679',
        language: 'it',
        publisher: 'Fanucci',
        published_year: 2019,
        format: 'hardcover',
        page_count: 704,
        contributors: [{ name: 'Giampaolo Cossato', role: 'translator' }],
        external_ids: [],
      },
    ],
    copies: [
      {
        id: 'c1',
        edition_id: 'e-rosa',
        is_lendable: true,
        acquired_on: null,
        visibility: 'private',
        notes: 'Dedica di nonna',
        created_at: at('2026-11-13'),
        updated_at: at('2026-11-13'),
      },
    ],
    readings: [
      {
        id: 'r2',
        work_id: 'w-rosa',
        edition_id: 'e-rosa',
        status: 'read',
        started_on: '2024-03-02',
        finished_on: '2024-03-18',
        rating_quarter: 18,
        review: 'Labirintico.',
        visibility: 'friends',
        created_at: at('2026-11-14'),
        updated_at: at('2026-11-14'),
      },
      {
        id: 'r1',
        work_id: 'w-rosa',
        edition_id: null,
        status: 'read',
        started_on: null,
        finished_on: '2010-07-01',
        rating_quarter: 16,
        review: null,
        visibility: 'friends',
        created_at: at('2026-11-12'),
        updated_at: at('2026-11-12'),
      },
      {
        id: 'r3',
        work_id: 'w-dune',
        edition_id: 'e-dune',
        status: 'reading',
        started_on: '2026-12-01',
        finished_on: null,
        rating_quarter: null,
        review: null,
        visibility: 'friends',
        created_at: at('2026-12-01'),
        updated_at: at('2026-12-01'),
      },
    ],
    shelves: [
      { id: 's2', name: 'Da regalare', visibility: 'private', position: 1, created_at: at('2026-11-02') },
      { id: 's1', name: 'Comodino di casa', visibility: 'private', position: 0, created_at: at('2026-11-01') },
    ],
    shelfItems: [
      { shelf_id: 's2', work_id: 'w-rosa', position: 0, created_at: at('2026-11-15') },
      { shelf_id: 's1', work_id: 'w-rosa', position: 0, created_at: at('2026-11-15') },
      { shelf_id: 's1', work_id: 'w-shelf', position: 1, created_at: at('2026-11-15') },
    ],
  };
}

describe('isExportFormat', () => {
  it('accepts only json and csv', () => {
    expect(isExportFormat('json')).toBe(true);
    expect(isExportFormat('csv')).toBe(true);
    expect(isExportFormat('xlsx')).toBe(false);
    expect(isExportFormat(null)).toBe(false);
  });
});

describe('buildLibraryExport', () => {
  const doc = buildLibraryExport(input(), now);

  it('describes itself and keeps private data', () => {
    expect(doc).toMatchObject({ format: 'libresca-export', version: 1, exported_at: '2026-12-14T15:00:00.000Z' });
    expect(doc.account.handle).toBe('giulio');
    expect(doc.books.find((b) => b.work.id === 'w-rosa')?.copies[0]).toMatchObject({
      visibility: 'private',
      notes: 'Dedica di nonna',
    });
  });

  it('has one book per work the account touches, by author then title', () => {
    expect(doc.books.map((b) => b.work.id)).toEqual(['w-shelf', 'w-rosa', 'w-dune']);
  });

  it('orders readings oldest first and turns quarters into mushrooms', () => {
    const rosa = doc.books.find((b) => b.work.id === 'w-rosa');
    expect(rosa?.readings.map((r) => [r.id, r.rating])).toEqual([
      ['r1', 4],
      ['r2', 4.5],
    ]);
    expect(rosa?.readings[0]).not.toHaveProperty('rating_quarter');
  });

  it('lists shelves in the account order', () => {
    expect(doc.shelves.map((s) => s.name)).toEqual(['Comodino di casa', 'Da regalare']);
    expect(doc.books.find((b) => b.work.id === 'w-rosa')?.shelves).toEqual(['Comodino di casa', 'Da regalare']);
  });

  it('keeps only the editions the account owns or read', () => {
    expect(doc.books.find((b) => b.work.id === 'w-dune')?.editions.map((e) => e.id)).toEqual(['e-dune']);
    expect(doc.books.find((b) => b.work.id === 'w-shelf')?.editions).toEqual([]);
  });

  it('round-trips through JSON', () => {
    expect(JSON.parse(JSON.stringify(doc))).toEqual(doc);
  });
});

describe('exportCsvRows', () => {
  const doc = buildLibraryExport(input(), now);
  const rows = exportCsvRows(doc).map((row) => Object.fromEntries(exportCsvColumns.map((c, i) => [c, row[i]])));
  const rosa = rows.find((r) => r.Title === 'Il nome della rosa');
  const dune = rows.find((r) => r.Title === 'Dune');

  it('fills the Goodreads columns', () => {
    expect(rosa).toMatchObject({
      'Book Id': '119073',
      Author: 'Umberto Eco',
      'Author l-f': 'Eco, Umberto',
      ISBN13: '9788845292613',
      'My Rating': '5',
      Publisher: 'Bompiani',
      Binding: 'Paperback',
      'Number of Pages': '624',
      'Year Published': '2012',
      'Original Publication Year': '1980',
      'Date Read': '2024/03/18',
      'Date Added': '2026/11/12',
      Bookshelves: 'comodino-di-casa, da-regalare',
      'Exclusive Shelf': 'read',
      'My Review': 'Labirintico.',
      'Private Notes': 'Dedica di nonna',
      'Read Count': '2',
      'Owned Copies': '1',
    });
  });

  it('keeps what Goodreads cannot hold in its own columns', () => {
    expect(rosa?.['Libresca Rating']).toBe('4.5');
    expect(rosa?.['Libresca Readings']).toBe('read ?..2010-07-01 4; read 2024-03-02..2024-03-18 4.5');
    expect(rosa?.['Libresca Lendable Copies']).toBe('1');
    expect(dune).toMatchObject({
      'Exclusive Shelf': 'currently-reading',
      'My Rating': '0',
      'Owned Copies': '0',
      'Libresca Translators': 'Giampaolo Cossato',
      'Libresca Original Title': 'Dune',
    });
  });

  it('leaves the shelf empty for a book only on a shelf', () => {
    expect(rows.find((r) => r.Title?.startsWith('Città'))?.['Exclusive Shelf']).toBe('');
  });
});

describe('exportToCsv', () => {
  it('quotes, neutralises formulas and parses back', () => {
    const data = input();
    data.works = data.works.map((w) => (w.id === 'w-shelf' ? { ...w, title: '=HYPERLINK("x")' } : w));
    const csv = exportToCsv(buildLibraryExport(data, now));
    expect(csv.startsWith('\uFEFFBook Id,Title,')).toBe(true);
    const parsed = parseCsv(csv);
    expect(parsed[0]).toEqual([...exportCsvColumns]);
    expect(parsed).toHaveLength(4);
    expect(parsed.some((row) => row[1] === `'=HYPERLINK("x")`)).toBe(true);
  });

  it('can be read back by the Goodreads import', () => {
    const parse = parseGoodreadsExport(exportToCsv(buildLibraryExport(input(), now)));
    expect(parse.ok).toBe(true);
  });
});

describe('exportFileName', () => {
  it('uses the export day', () => {
    expect(exportFileName(buildLibraryExport(input(), now), 'csv')).toBe('libresca-2026-12-14.csv');
  });
});
