import { describe, expect, it } from 'vitest';

import type { BoscoEntry } from './bosco';
import { type SporeRow, groupSpores, receivedSporesOf, recipientHint, sporeStepIndex, validateSpore } from './spores';

const me = 'me';
const spore = (id: string, over: Partial<SporeRow & { work_id: string }> = {}) => ({
  id,
  from_user: 'anna',
  to_user: me,
  work_id: 'w1',
  status: 'received' as const,
  created_at: `2026-12-0${id.length}T10:00:00Z`,
  updated_at: `2026-12-0${id.length}T10:00:00Z`,
  ...over,
});

const entry = (over: Partial<BoscoEntry>): BoscoEntry => ({
  friend: { id: 'luca', name: 'Luca' },
  copies: 0,
  lendable: false,
  askableCopyId: null,
  status: null,
  readCount: 0,
  ratingQuarter: null,
  review: null,
  wishes: false,
  ...over,
});

describe('groupSpores', () => {
  it('splits received spores by step and leaves out the dismissed ones', () => {
    const groups = groupSpores(
      [
        spore('a'),
        spore('bb', { status: 'saved' }),
        spore('ccc', { status: 'read' }),
        spore('dddd', { status: 'thanked' }),
        spore('eeeee', { status: 'dismissed' }),
        spore('ffffff', { from_user: me, to_user: 'luca' }),
      ],
      me,
    );
    expect(groups.received.fresh.map((s) => s.id)).toEqual(['a']);
    expect(groups.received.saved.map((s) => s.id)).toEqual(['bb']);
    expect(groups.received.toThank.map((s) => s.id)).toEqual(['ccc']);
    expect(groups.received.done.map((s) => s.id)).toEqual(['dddd']);
    expect(groups.sent.map((s) => s.id)).toEqual(['ffffff']);
  });

  it('puts the newest first', () => {
    const groups = groupSpores([spore('a'), spore('bbb'), spore('bb')], me);
    expect(groups.received.fresh.map((s) => s.id)).toEqual(['bbb', 'bb', 'a']);
  });
});

describe('receivedSporesOf', () => {
  it('keeps the spores of one work received by the caller, dismissed too', () => {
    const rows = [
      spore('a'),
      spore('bb', { work_id: 'w2' }),
      spore('ccc', { status: 'dismissed' }),
      spore('dddd', { from_user: me, to_user: 'luca' }),
    ];
    expect(receivedSporesOf(rows, 'w1', me).map((s) => s.id)).toEqual(['ccc', 'a']);
  });
});

describe('sporeStepIndex', () => {
  it('counts the steps, and dismissed is none', () => {
    expect(sporeStepIndex('received')).toBe(0);
    expect(sporeStepIndex('thanked')).toBe(3);
    expect(sporeStepIndex('dismissed')).toBe(-1);
  });
});

describe('recipientHint', () => {
  it('says what the friend has to do with the book', () => {
    expect(recipientHint(undefined, false)).toBeNull();
    expect(recipientHint(undefined, true)).toBe('sent');
    expect(recipientHint(entry({ readCount: 1, copies: 1 }), false)).toBe('read');
    expect(recipientHint(entry({ status: 'reading' }), false)).toBe('reading');
    expect(recipientHint(entry({ copies: 2 }), false)).toBe('owns');
    expect(recipientHint(entry({ status: 'want' }), false)).toBeNull();
  });
});

describe('validateSpore', () => {
  it('trims the note and drops repeated friends', () => {
    expect(validateSpore('  Ti piacerà.  ', ['a', 'b', 'a'])).toEqual({
      ok: true,
      note: 'Ti piacerà.',
      recipients: ['a', 'b'],
    });
    expect(validateSpore('   ', ['a'])).toEqual({ ok: true, note: null, recipients: ['a'] });
  });

  it('needs someone and a short note', () => {
    expect(validateSpore('ciao', [])).toEqual({ ok: false, issue: 'no_recipients' });
    expect(validateSpore('x'.repeat(1001), ['a'])).toEqual({ ok: false, issue: 'too_long' });
    expect(
      validateSpore(
        '',
        Array.from({ length: 51 }, (_, i) => `f${i}`),
      ),
    ).toEqual({
      ok: false,
      issue: 'too_many',
    });
  });
});
