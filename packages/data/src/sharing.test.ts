import { describe, expect, it } from 'vitest';

import type { LibrescaClient } from './client';
import { countFriendBooks } from './sharing';

/** Answers a function's rows a page at a time, never more than PostgREST's 1000. */
function fakeClient(rows: Record<string, { id: string }[]>) {
  const rpc = (name: string) => {
    const query = {
      select: () => query,
      order: () => query,
      range: async (from: number, to: number) => ({
        data: (rows[name] ?? []).slice(from, Math.min(to + 1, from + 1000)),
        error: null,
      }),
    };
    return query;
  };
  return { rpc } as unknown as LibrescaClient;
}

describe('countFriendBooks', () => {
  it('counts every book, past the first page of rows', async () => {
    const copies = Array.from({ length: 2300 }, (_, i) => ({
      id: `c${i}`,
      owner_id: i < 1500 ? 'ada' : 'bruno',
      work_id: `w${i}`,
    }));
    const readings = [
      { id: 'r1', user_id: 'ada', work_id: 'w1' },
      { id: 'r2', user_id: 'bruno', work_id: 'only-read' },
    ];
    const counts = await countFriendBooks(fakeClient({ friend_copies: copies, friend_readings: readings }));
    expect(counts?.get('ada')).toBe(1500);
    expect(counts?.get('bruno')).toBe(801);
  });
});
