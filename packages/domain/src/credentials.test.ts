import { describe, expect, it } from 'vitest';

import { checkEmail, checkNewPassword, validateSignUp } from './credentials';

describe('checkEmail', () => {
  it.each(['ada@example.com', '  Ada.Muschio+libri@posta.example.it '])('accepts %s', (email) => {
    expect(checkEmail(email)).toBeNull();
  });

  it.each(['ada', 'ada@example', 'ada@@example.com', 'ada@example..com', 'ada muschio@example.com', '@example.com'])(
    'refuses %s',
    (email) => {
      expect(checkEmail(email)).toBe('invalid');
    },
  );

  it('asks for a missing address', () => {
    expect(checkEmail('  ')).toBe('required');
  });
});

describe('checkNewPassword', () => {
  it('wants at least 8 characters', () => {
    expect(checkNewPassword('')).toBe('required');
    expect(checkNewPassword('funghi7')).toBe('too_short');
    expect(checkNewPassword('funghi78')).toBeNull();
    // Four emoji are eight UTF-16 units, but four characters.
    expect(checkNewPassword('🍄🍄🍄🍄')).toBe('too_short');
  });

  it('stops at 72 bytes, which accented letters reach sooner', () => {
    expect(checkNewPassword('a'.repeat(72))).toBeNull();
    expect(checkNewPassword('a'.repeat(73))).toBe('too_long');
    expect(checkNewPassword('è'.repeat(36))).toBeNull();
    expect(checkNewPassword('è'.repeat(37))).toBe('too_long');
  });
});

describe('validateSignUp', () => {
  it('cleans name and email, never the password', () => {
    expect(validateSignUp({ name: ' Ada   Muschio ', email: ' Ada@Example.com ', password: ' funghi 78 ' })).toEqual({
      ok: true,
      value: { name: 'Ada Muschio', email: 'ada@example.com', password: ' funghi 78 ' },
    });
  });

  it('reports every field at once', () => {
    expect(validateSignUp({ name: ' ', email: 'ada', password: 'x' })).toEqual({
      ok: false,
      issues: { name: 'required', email: 'invalid', password: 'too_short' },
    });
    expect(validateSignUp({ name: 'a'.repeat(81), email: 'a@b.it', password: 'funghi78' })).toEqual({
      ok: false,
      issues: { name: 'too_long' },
    });
  });
});
