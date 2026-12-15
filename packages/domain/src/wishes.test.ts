import { describe, expect, it } from 'vitest';

import { giftIdeas, validateWish } from './wishes';

describe('validateWish', () => {
  it('trims the note and turns "ci tiene molto" into a priority', () => {
    expect(validateWish({ note: '  rilegato  ', dear: true, visibility: 'friends' })).toEqual({
      ok: true,
      value: { note: 'rilegato', priority: 1, visibility: 'friends' },
    });
    expect(validateWish({ note: ' ', dear: false, visibility: 'private' })).toEqual({
      ok: true,
      value: { note: null, priority: 0, visibility: 'private' },
    });
  });

  it('refuses long notes and public wishes', () => {
    expect(validateWish({ note: 'x'.repeat(501), dear: false, visibility: 'friends' })).toEqual({
      ok: false,
      issue: 'note_too_long',
    });
    expect(validateWish({ note: '', dear: false, visibility: 'public' })).toEqual({ ok: false, issue: 'visibility' });
  });
});

describe('giftIdeas', () => {
  const wish = (work_id: string, priority = 0, created_at = '2026-12-01') => ({
    id: work_id,
    user_id: 'sara',
    work_id,
    note: null,
    priority,
    created_at,
  });

  it('leaves out what she owns or has read, dearest first', () => {
    const ideas = giftIdeas(
      'sara',
      [wish('a'), wish('b', 1), wish('c', 0, '2026-12-05'), wish('d'), wish('e'), { ...wish('f'), user_id: 'luca' }],
      [
        { owner_id: 'sara', work_id: 'd' },
        { owner_id: 'luca', work_id: 'a' },
      ],
      [
        { user_id: 'sara', work_id: 'e', status: 'read' },
        { user_id: 'sara', work_id: 'a', status: 'reading' },
      ],
    );
    expect(ideas.map((idea) => idea.work_id)).toEqual(['b', 'c', 'a']);
  });
});
