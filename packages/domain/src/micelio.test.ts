import { describe, expect, it } from 'vitest';

import {
  type MicelioCopy,
  type MicelioInput,
  type MicelioReading,
  freshCandidates,
  residualRatings,
  socialRecommendations,
  tasteAffinity,
} from './micelio';
import fixtures from './micelio.fixtures.json';

const me = 'me';
const read = (user_id: string, work_id: string, rating_quarter: number | null): MicelioReading => ({
  user_id,
  work_id,
  status: 'read',
  rating_quarter,
});
const copy = (owner_id: string, work_id: string, extra: Partial<MicelioCopy> = {}): MicelioCopy => ({
  owner_id,
  work_id,
  is_lendable: true,
  on_loan: false,
  ...extra,
});

function recommend(input: Partial<MicelioInput>) {
  return socialRecommendations({
    userId: me,
    ownReadings: [],
    friendReadings: [],
    friendCopies: [],
    helpingFriends: new Set(['ada', 'bruno', 'carla']),
    ...input,
  });
}

describe('residualRatings', () => {
  it('takes out the reader generosity, so a generous 5 counts less than a strict one', () => {
    const generous = ['a', 'b', 'c', 'd', 'e'].map((w) => read('ada', w, 20));
    const strict = [read('bruno', 'a', 20), ...['b', 'c', 'd', 'e'].map((w) => read('bruno', w, 8))];
    const residuals = residualRatings([...generous, ...strict]);
    expect(residuals.get('bruno')?.get('a')).toBeGreaterThan(residuals.get('ada')?.get('a') ?? Infinity);
  });

  it('averages rereads of the same book', () => {
    const residuals = residualRatings([read('ada', 'a', 12), read('ada', 'a', 16), read('ada', 'b', 14)]);
    expect(residuals.get('ada')?.get('a')).toBeCloseTo(residuals.get('ada')?.get('b') ?? NaN);
  });
});

describe('tasteAffinity', () => {
  it('is zero without books in common', () => {
    expect(tasteAffinity(new Map([['a', 1]]), new Map([['b', 1]]))).toBe(0);
  });

  it('grows with the books in common, and turns negative for opposite tastes', () => {
    const one = tasteAffinity(new Map([['a', 2]]), new Map([['a', 3]]));
    const three = tasteAffinity(
      new Map([
        ['a', 2],
        ['b', -1],
        ['c', 1],
      ]),
      new Map([
        ['a', 3],
        ['b', -2],
        ['c', 1],
      ]),
    );
    expect(one).toBeCloseTo(0.25);
    expect(three).toBeGreaterThan(one);
    expect(tasteAffinity(new Map([['a', 2]]), new Map([['a', -2]]))).toBeLessThan(0);
  });
});

describe('socialRecommendations', () => {
  it('recommends what a friend loved, with the reason', () => {
    const result = recommend({ friendReadings: [read('ada', 'seta', 18), read('ada', 'meh', 6)] });
    expect(result).toEqual([
      {
        workId: 'seta',
        score: expect.any(Number),
        reasons: [{ type: 'friend_loved', friend_id: 'ada', rating_quarter: 18, similar_taste: false }],
      },
    ]);
  });

  it('never recommends a book without a friend who loved it', () => {
    const result = recommend({
      friendReadings: [read('ada', 'meh', 10), { ...read('bruno', 'unrated', null), status: 'reading' }],
      friendCopies: [copy('bruno', 'meh')],
    });
    expect(result).toEqual([]);
  });

  it('leaves out what the user read, is reading or set aside, and what was excluded', () => {
    const friendReadings = ['a', 'b', 'c', 'd', 'e'].map((work) => read('ada', work, 19));
    const result = recommend({
      friendReadings,
      ownReadings: [
        { work_id: 'a', status: 'read', rating_quarter: null },
        { work_id: 'b', status: 'reading', rating_quarter: null },
        { work_id: 'c', status: 'abandoned', rating_quarter: null },
        { work_id: 'e', status: 'want', rating_quarter: null },
      ],
      excludedWorks: ['d'],
    });
    expect(result.map((r) => r.workId)).toEqual(['e']);
    expect(result[0]?.reasons).toContainEqual({ type: 'in_pantry' });
  });

  it('ignores friends who keep their books out of the recommendations, everywhere', () => {
    const result = recommend({
      helpingFriends: new Set(['ada']),
      friendReadings: [read('bruno', 'seta', 20), read('ada', 'stoner', 18)],
      friendCopies: [copy('bruno', 'stoner')],
    });
    expect(result.map((r) => r.workId)).toEqual(['stoner']);
    expect(result[0]?.reasons).toHaveLength(1);
  });

  it('says who can lend it, preferring the friend who loved it, never a copy on loan', () => {
    const result = recommend({
      friendReadings: [read('ada', 'seta', 18)],
      friendCopies: [copy('bruno', 'seta'), copy('ada', 'seta'), copy('carla', 'seta', { on_loan: true })],
    });
    expect(result[0]?.reasons[1]).toEqual({ type: 'available_from', friend_id: 'ada' });
    const onLoan = recommend({
      friendReadings: [read('ada', 'seta', 18)],
      friendCopies: [copy('carla', 'seta', { on_loan: true }), copy('bruno', 'seta', { is_lendable: false })],
    });
    expect(onLoan[0]?.reasons).toHaveLength(1);
  });

  it('trusts the friend with similar taste more, and says so', () => {
    // Ada agrees with the user on three books, Bruno disagrees; each loved a different new one.
    const shared = [
      ['x', 20, 20, 6],
      ['y', 6, 6, 20],
      ['z', 18, 18, 8],
    ] as const;
    const ownReadings = shared.map(([work_id, mine]) => ({ work_id, status: 'read' as const, rating_quarter: mine }));
    const friendReadings = [
      ...shared.flatMap(([work, , ada, bruno]) => [read('ada', work, ada), read('bruno', work, bruno)]),
      read('ada', 'seta', 18),
      read('bruno', 'stoner', 18),
    ];
    const result = recommend({ ownReadings, friendReadings });
    expect(result.map((r) => r.workId)).toEqual(['seta', 'stoner']);
    expect(result[0]?.reasons[0]).toMatchObject({ friend_id: 'ada', similar_taste: true });
    expect(result[1]?.reasons[0]).toMatchObject({ friend_id: 'bruno', similar_taste: false });
  });

  it('counts the other friends who loved it and keeps at most three reasons', () => {
    const result = recommend({
      ownReadings: [{ work_id: 'seta', status: 'want', rating_quarter: null }],
      friendReadings: [read('ada', 'seta', 20), read('bruno', 'seta', 18), read('carla', 'seta', 17)],
      friendCopies: [copy('carla', 'seta')],
    });
    expect(result[0]?.reasons).toEqual([
      expect.objectContaining({ type: 'friend_loved' }),
      { type: 'friends_loved', count: 2 },
      { type: 'available_from', friend_id: 'carla' },
    ]);
  });

  it('ranks a book many friends loved above one loved by a single friend, and respects the limit', () => {
    const result = recommend({
      friendReadings: [
        read('ada', 'solo', 18),
        read('ada', 'many', 18),
        read('bruno', 'many', 18),
        read('carla', 'many', 18),
      ],
      limit: 1,
    });
    expect(result.map((r) => r.workId)).toEqual(['many']);
  });
});

describe('shared fixtures', () => {
  // ml/ runs the same cases against the Python port of M0: both must give these lists.
  it.each(fixtures)('$name', ({ input, expected }) => {
    expect(
      socialRecommendations({
        ...input,
        helpingFriends: new Set(input.helpingFriends),
      } as unknown as MicelioInput),
    ).toEqual(expected);
  });
});

describe('freshCandidates', () => {
  const loved = (friend_id: string) => ({ type: 'friend_loved', friend_id, rating_quarter: 18, similar_taste: true });

  it('keeps the night list in order, with the reasons it understands', () => {
    const result = freshCandidates(
      [
        { work_id: 'b', score: 1, reasons: [loved('ada'), { type: 'mystery' }, { type: 'in_pantry' }] },
        { work_id: 'a', score: 2, reasons: [loved('ada')] },
      ],
      { ownReadings: [], friendIds: new Set(['ada']) },
    );
    expect(result).toEqual([
      { workId: 'a', score: 2, reasons: [loved('ada')] },
      { workId: 'b', score: 1, reasons: [loved('ada'), { type: 'in_pantry' }] },
    ]);
  });

  it('drops what was read or excluded since, and reasons about people who are no longer friends', () => {
    const result = freshCandidates(
      [
        { work_id: 'read', score: 3, reasons: [loved('ada')] },
        { work_id: 'spored', score: 3, reasons: [loved('ada')] },
        { work_id: 'gone', score: 3, reasons: [loved('bruno')] },
        { work_id: 'lend', score: 1, reasons: [loved('ada'), { type: 'available_from', friend_id: 'bruno' }] },
        { work_id: 'broken', score: 1, reasons: 'not a list' },
      ],
      {
        ownReadings: [{ work_id: 'read', status: 'reading' }],
        friendIds: new Set(['ada']),
        excludedWorks: ['spored'],
      },
    );
    expect(result).toEqual([{ workId: 'lend', score: 1, reasons: [loved('ada')] }]);
  });
});
