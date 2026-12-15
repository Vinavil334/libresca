import { checkPastDate, isCalendarDate } from './dates';

/**
 * Loans (F2.5; SCHERMATE_BOSCO.md, "Prestiti"): request → "Da consegnare" → "In viaggio"
 * → "È tornato". "Con calma" is computed here, never stored. Loans live on the copy.
 */

export const loanStatuses = ['requested', 'accepted', 'lent', 'returned', 'declined'] as const;
export type LoanStatus = (typeof loanStatuses)[number];

/** After this many months without a return date, a loan is "con calma". */
export const calmAfterMonths = 3;
export const loanNoteMaxLength = 500;
export const borrowerNameMaxLength = 60;

/** `YYYY-MM-DD` plus whole months, clamped to the end of shorter months (31 Jan + 1 = 28 Feb). */
export function addMonths(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}

/** Whole months from one date to another, 0 when the second comes first. */
export function monthsBetween(from: string, to: string): number {
  const [y1, m1, d1] = from.split('-').map(Number) as [number, number, number];
  const [y2, m2, d2] = to.split('-').map(Number) as [number, number, number];
  const months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  return Math.max(0, months);
}

export interface DatedLoan {
  status: LoanStatus;
  lent_on: string | null;
  due_on: string | null;
}

/**
 * "Con calma": a copy still travelling after its return date, or, without one, three
 * months after it left. A loan noted without dates never becomes "con calma".
 */
export function isCalm(loan: DatedLoan, today: string): boolean {
  if (loan.status !== 'lent') return false;
  if (loan.due_on) return today > loan.due_on;
  return loan.lent_on !== null && monthsBetween(loan.lent_on, today) >= calmAfterMonths;
}

/** "Quando dovrebbe tornare?": no hurry (the default), in a month, in three months, a date. */
export const dueChoices = ['none', 'month', 'threeMonths', 'date'] as const;
export type DueChoice = (typeof dueChoices)[number];

export type DueResult = { ok: true; due: string | null } | { ok: false; code: 'invalid_date' | 'past_date' };

/** The return date for a choice, counted from `today` (the user's day). */
export function dueDate(choice: DueChoice, today: string, date?: string): DueResult {
  switch (choice) {
    case 'none':
      return { ok: true, due: null };
    case 'month':
      return { ok: true, due: addMonths(today, 1) };
    case 'threeMonths':
      return { ok: true, due: addMonths(today, 3) };
    case 'date': {
      const clean = date?.trim() ?? '';
      if (!isCalendarDate(clean)) return { ok: false, code: 'invalid_date' };
      if (clean < today) return { ok: false, code: 'past_date' };
      return { ok: true, due: clean };
    }
  }
}

export interface ManualLoanInput {
  /** A friend in the app, or… */
  borrowerId?: string | null;
  /** …the name of someone outside it ("Qualcun altro"). */
  borrowerName?: string;
  /** `YYYY-MM-DD`, optional. */
  lentOn?: string;
  dueOn?: string;
}

export interface ManualLoan {
  borrowerId: string | null;
  borrowerName: string | null;
  lentOn: string | null;
  dueOn: string | null;
}

export type ManualLoanIssue =
  | { path: 'borrower'; code: 'missing' | 'too_long' }
  | { path: 'lentOn'; code: 'invalid_date' | 'future_date' }
  | { path: 'dueOn'; code: 'invalid_date' | 'before_lent' };

/** "Prestalo a qualcuno": who, and two optional dates that must make sense together. */
export function validateManualLoan(
  input: ManualLoanInput,
  today: string,
): { ok: true; loan: ManualLoan } | { ok: false; issues: ManualLoanIssue[] } {
  const issues: ManualLoanIssue[] = [];
  const borrowerId = input.borrowerId || null;
  const borrowerName = borrowerId ? null : input.borrowerName?.trim() || null;
  if (!borrowerId && !borrowerName) issues.push({ path: 'borrower', code: 'missing' });
  if (borrowerName && borrowerName.length > borrowerNameMaxLength) issues.push({ path: 'borrower', code: 'too_long' });

  const lent = checkPastDate(input.lentOn, today);
  if (lent === 'invalid_date' || lent === 'future_date') issues.push({ path: 'lentOn', code: lent });
  const lentOn = lent === 'invalid_date' || lent === 'future_date' ? null : lent;

  const dueClean = input.dueOn?.trim() || null;
  if (dueClean && !isCalendarDate(dueClean)) issues.push({ path: 'dueOn', code: 'invalid_date' });
  else if (dueClean && lentOn && dueClean < lentOn) issues.push({ path: 'dueOn', code: 'before_lent' });

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, loan: { borrowerId, borrowerName, lentOn, dueOn: dueClean } };
}

export interface LoanRow extends DatedLoan {
  id: string;
  lender_id: string;
  borrower_id: string | null;
  returned_on: string | null;
  requested_at: string | null;
  created_at: string;
}

export interface LoanGroups<T extends LoanRow> {
  /** Lent by the caller: requests to answer, to hand over, travelling, back home. */
  lent: { requests: T[]; toHandOver: T[]; travelling: T[]; back: T[] };
  /** Borrowed by the caller: requests sent, to pick up, with them, answered "non ora", given back. */
  borrowed: { asked: T[]; toPickUp: T[]; withYou: T[]; declined: T[]; back: T[] };
}

/** Sorts the caller's loans into the sections of the Prestiti page, oldest first where it waits. */
export function groupLoans<T extends LoanRow>(loans: readonly T[], userId: string): LoanGroups<T> {
  const oldest = (a: T, b: T) => a.created_at.localeCompare(b.created_at);
  const newest = (a: T, b: T) => (b.returned_on ?? b.created_at).localeCompare(a.returned_on ?? a.created_at);
  const mine = loans.filter((loan) => loan.lender_id === userId);
  const theirs = loans.filter((loan) => loan.borrower_id === userId);
  const pick = (rows: T[], status: LoanStatus) => rows.filter((loan) => loan.status === status);
  return {
    lent: {
      requests: pick(mine, 'requested').sort(oldest),
      toHandOver: pick(mine, 'accepted').sort(oldest),
      travelling: pick(mine, 'lent').sort((a, b) =>
        (a.lent_on ?? a.created_at).localeCompare(b.lent_on ?? b.created_at),
      ),
      back: pick(mine, 'returned').sort(newest),
    },
    borrowed: {
      asked: pick(theirs, 'requested').sort(oldest),
      toPickUp: pick(theirs, 'accepted').sort(oldest),
      withYou: pick(theirs, 'lent').sort(oldest),
      declined: pick(theirs, 'declined').sort(newest),
      back: pick(theirs, 'returned').sort(newest),
    },
  };
}
