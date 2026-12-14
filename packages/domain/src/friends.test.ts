import { describe, expect, it } from 'vitest';

import {
  booksPerPerson,
  invitePath,
  isInviteCode,
  isOneOf,
  redeemOutcomes,
  redeemWorked,
  suggestHandle,
  validateHandle,
  viewFriendship,
} from './friends';

const ada = '11111111-1111-1111-1111-111111111111';
const bruno = '22222222-2222-2222-2222-222222222222';

describe('isInviteCode', () => {
  it('accepts the codes the database makes and nothing else', () => {
    expect(isInviteCode('Ab3_-xYz0123456789AbCdEf')).toBe(true);
    expect(isInviteCode('short')).toBe(false);
    expect(isInviteCode('has spaces in it 1234567')).toBe(false);
    expect(isInviteCode('../../etc/passwd/0000000')).toBe(false);
    expect(isInviteCode(undefined)).toBe(false);
  });

  it('builds the invite page path', () => {
    expect(invitePath('Ab3_-xYz0123456789AbCdEf')).toBe('/invite/Ab3_-xYz0123456789AbCdEf');
  });
});

describe('redeemWorked', () => {
  it('is true only when the two are friends afterwards', () => {
    expect(redeemOutcomes.filter(redeemWorked)).toEqual(['redeemed', 'already_friends']);
    expect(isOneOf(redeemOutcomes, 'expired')).toBe(true);
    expect(isOneOf(redeemOutcomes, 'bogus')).toBe(false);
  });
});

describe('viewFriendship', () => {
  const row = { user_low: ada, user_high: bruno, requested_by: ada };

  it('finds the other person on either side', () => {
    expect(viewFriendship({ ...row, status: 'accepted' }, ada)).toEqual({ other: bruno, kind: 'friend' });
    expect(viewFriendship({ ...row, status: 'accepted' }, bruno)).toEqual({ other: ada, kind: 'friend' });
  });

  it('tells a request made from one received', () => {
    expect(viewFriendship({ ...row, status: 'pending' }, ada)).toEqual({ other: bruno, kind: 'outgoing' });
    expect(viewFriendship({ ...row, status: 'pending' }, bruno)).toEqual({ other: ada, kind: 'incoming' });
  });
});

describe('validateHandle', () => {
  it('forgives spaces, a leading @ and capitals', () => {
    expect(validateHandle('  @Marta_R ')).toEqual({ ok: true, handle: 'marta_r' });
  });

  it('refuses what the database would refuse', () => {
    expect(validateHandle('ab')).toEqual({ ok: false, issue: 'too_short' });
    expect(validateHandle('a'.repeat(31))).toEqual({ ok: false, issue: 'too_long' });
    expect(validateHandle('marta.r')).toEqual({ ok: false, issue: 'invalid' });
    expect(validateHandle('martà')).toEqual({ ok: false, issue: 'invalid' });
  });
});

describe('suggestHandle', () => {
  it('folds accents and spaces', () => {
    expect(suggestHandle('Àgata Funghétti')).toBe('agata_funghetti');
    expect(suggestHandle("  D'Annunzio, Gabriele ")).toBe('d_annunzio_gabriele');
  });

  it('always proposes a valid handle', () => {
    for (const name of ['Al', '李', '', 'x'.repeat(80)]) {
      expect(validateHandle(suggestHandle(name)).ok).toBe(true);
    }
  });
});

describe('booksPerPerson', () => {
  it('counts each book once per person, whether owned, read or both', () => {
    const counts = booksPerPerson([
      { person: 'ada', work: 'citta' },
      { person: 'ada', work: 'citta' },
      { person: 'ada', work: 'rosa' },
      { person: 'bruno', work: 'citta' },
    ]);
    expect(Object.fromEntries(counts)).toEqual({ ada: 2, bruno: 1 });
    expect(booksPerPerson([]).size).toBe(0);
  });
});
