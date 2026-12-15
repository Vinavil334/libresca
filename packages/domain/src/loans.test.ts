import { describe, expect, it } from 'vitest';

import { type LoanRow, addMonths, dueDate, groupLoans, isCalm, monthsBetween, validateManualLoan } from './loans';

const today = '2026-12-15';

describe('dates of a loan', () => {
  it('adds months, clamping to shorter months', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-15', 3)).toBe('2027-03-15');
  });

  it('counts whole months', () => {
    expect(monthsBetween('2026-09-15', today)).toBe(3);
    expect(monthsBetween('2026-09-16', today)).toBe(2);
    expect(monthsBetween(today, '2026-01-01')).toBe(0);
  });

  it('gives the return date of each choice', () => {
    expect(dueDate('none', today)).toEqual({ ok: true, due: null });
    expect(dueDate('month', today)).toEqual({ ok: true, due: '2027-01-15' });
    expect(dueDate('threeMonths', today)).toEqual({ ok: true, due: '2027-03-15' });
    expect(dueDate('date', today, '2027-02-01')).toEqual({ ok: true, due: '2027-02-01' });
    expect(dueDate('date', today, '2026-12-01')).toEqual({ ok: false, code: 'past_date' });
    expect(dueDate('date', today, '')).toEqual({ ok: false, code: 'invalid_date' });
  });
});

describe('isCalm', () => {
  it('after the return date, or three months without one', () => {
    expect(isCalm({ status: 'lent', lent_on: '2026-11-01', due_on: '2026-12-01' }, today)).toBe(true);
    expect(isCalm({ status: 'lent', lent_on: '2026-11-01', due_on: '2026-12-15' }, today)).toBe(false);
    expect(isCalm({ status: 'lent', lent_on: '2026-09-15', due_on: null }, today)).toBe(true);
    expect(isCalm({ status: 'lent', lent_on: '2026-10-01', due_on: null }, today)).toBe(false);
  });

  it('never for a loan without dates, or not travelling', () => {
    expect(isCalm({ status: 'lent', lent_on: null, due_on: null }, today)).toBe(false);
    expect(isCalm({ status: 'returned', lent_on: '2020-01-01', due_on: null }, today)).toBe(false);
  });
});

describe('validateManualLoan', () => {
  it('takes a friend, or the name of someone else', () => {
    expect(validateManualLoan({ borrowerId: 'u1', borrowerName: 'ignored' }, today)).toEqual({
      ok: true,
      loan: { borrowerId: 'u1', borrowerName: null, lentOn: null, dueOn: null },
    });
    expect(validateManualLoan({ borrowerName: '  Sara ', lentOn: '2026-12-01', dueOn: '2027-01-01' }, today)).toEqual({
      ok: true,
      loan: { borrowerId: null, borrowerName: 'Sara', lentOn: '2026-12-01', dueOn: '2027-01-01' },
    });
  });

  it('refuses no one, dates in the wrong order, and a loan given in the future', () => {
    expect(validateManualLoan({ borrowerName: ' ' }, today)).toEqual({
      ok: false,
      issues: [{ path: 'borrower', code: 'missing' }],
    });
    expect(validateManualLoan({ borrowerName: 'Sara', lentOn: '2026-12-10', dueOn: '2026-12-01' }, today)).toEqual({
      ok: false,
      issues: [{ path: 'dueOn', code: 'before_lent' }],
    });
    expect(validateManualLoan({ borrowerName: 'Sara', lentOn: '2026-12-16' }, today)).toEqual({
      ok: false,
      issues: [{ path: 'lentOn', code: 'future_date' }],
    });
  });
});

describe('groupLoans', () => {
  const loan = (id: string, overrides: Partial<LoanRow>): LoanRow => ({
    id,
    lender_id: 'me',
    borrower_id: 'luca',
    status: 'lent',
    lent_on: null,
    due_on: null,
    returned_on: null,
    requested_at: null,
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  });

  it('splits lent and borrowed loans into their sections', () => {
    const groups = groupLoans(
      [
        loan('r', { status: 'requested' }),
        loan('a', { status: 'accepted' }),
        loan('l2', { lent_on: '2026-06-01' }),
        loan('l1', { lent_on: '2026-03-01' }),
        loan('b', { lender_id: 'marta', borrower_id: 'me', status: 'lent' }),
        loan('q', { lender_id: 'marta', borrower_id: 'me', status: 'requested' }),
        loan('x', { lender_id: 'marta', borrower_id: 'luca' }),
      ],
      'me',
    );
    expect(groups.lent.requests.map((l) => l.id)).toEqual(['r']);
    expect(groups.lent.toHandOver.map((l) => l.id)).toEqual(['a']);
    expect(groups.lent.travelling.map((l) => l.id)).toEqual(['l1', 'l2']);
    expect(groups.borrowed.withYou.map((l) => l.id)).toEqual(['b']);
    expect(groups.borrowed.asked.map((l) => l.id)).toEqual(['q']);
  });
});
