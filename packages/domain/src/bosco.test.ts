import { describe, expect, it } from 'vitest';

import { type BoscoReading, boscoForWork, boscoNamesByWork, noteLine } from './bosco';

const friends = [
  { id: 'luca', name: 'Luca' },
  { id: 'marta', name: 'Marta' },
  { id: 'elsa', name: 'Élsa' },
  { id: 'nina', name: 'Nina' },
];
const reading = (user_id: string, work_id: string, overrides: Partial<BoscoReading> = {}): BoscoReading => ({
  user_id,
  work_id,
  status: 'read',
  started_on: null,
  finished_on: '2025-01-01',
  rating_quarter: null,
  review: null,
  created_at: '2025-01-01T00:00:00Z',
  ...overrides,
});

const copies = [
  { id: 'c1', owner_id: 'luca', work_id: 'citta', is_lendable: false, on_loan: false },
  { id: 'c2', owner_id: 'marta', work_id: 'citta', is_lendable: true, on_loan: false },
  { id: 'c3', owner_id: 'nina', work_id: 'barone', is_lendable: true, on_loan: false },
  { id: 'c4', owner_id: 'nina', work_id: 'citta', is_lendable: true, on_loan: true },
];
const readings = [
  reading('elsa', 'citta', { rating_quarter: 18, review: 'Labirintico.\nDa rileggere.' }),
  reading('elsa', 'citta', { finished_on: '2026-02-01', created_at: '2026-02-01T00:00:00Z' }),
  reading('luca', 'citta', { status: 'reading', finished_on: null }),
];

describe('boscoForWork', () => {
  it('puts who can lend first, then owners, then readers', () => {
    const entries = boscoForWork('citta', copies, readings, friends);
    expect(entries.map((entry) => entry.friend.id)).toEqual(['marta', 'nina', 'luca', 'elsa']);
    expect(entries[0]).toMatchObject({ copies: 1, lendable: true, askableCopyId: 'c2', status: null });
    expect(entries[1]).toMatchObject({ lendable: true, askableCopyId: null });
    expect(entries[2]).toMatchObject({ copies: 1, lendable: false, status: 'reading' });
    expect(entries[3]).toMatchObject({
      copies: 0,
      readCount: 2,
      ratingQuarter: 18,
      review: 'Labirintico.\nDa rileggere.',
    });
  });

  it('adds who wishes for it, last', () => {
    const entries = boscoForWork('citta', copies, readings, friends, 'it', [
      { user_id: 'elsa', work_id: 'citta' },
      { user_id: 'nina', work_id: 'barone' },
      { user_id: 'luca', work_id: 'barone' },
    ]);
    expect(entries.map((entry) => [entry.friend.id, entry.wishes])).toEqual([
      ['marta', false],
      ['nina', false],
      ['luca', false],
      ['elsa', true],
    ]);
    const barone = boscoForWork('barone', copies, readings, friends, 'it', [{ user_id: 'luca', work_id: 'barone' }]);
    expect(barone.map((entry) => [entry.friend.id, entry.copies, entry.wishes])).toEqual([
      ['nina', 1, false],
      ['luca', 0, true],
    ]);
  });

  it('is empty when no friend has the book', () => {
    expect(boscoForWork('lezioni', copies, readings, friends)).toEqual([]);
  });
});

describe('boscoNamesByWork', () => {
  it('names the friends of each work, owners first', () => {
    expect(boscoNamesByWork(copies, readings, friends)).toEqual({
      citta: ['Marta', 'Nina', 'Luca', 'Élsa'],
      barone: ['Nina'],
    });
  });

  it('leaves out rows of people who are not among the friends', () => {
    expect(
      boscoNamesByWork([{ id: 'c9', owner_id: 'other', work_id: 'x', is_lendable: true, on_loan: false }], [], friends),
    ).toEqual({});
  });
});

describe('noteLine', () => {
  it('keeps the first line and cuts long ones at a word', () => {
    expect(noteLine('Labirintico.\nDa rileggere.')).toBe('Labirintico.');
    const long = 'parola '.repeat(30);
    const line = noteLine(long, 40);
    expect(line.endsWith('…')).toBe(true);
    expect(line.length).toBeLessThanOrEqual(41);
  });
});
