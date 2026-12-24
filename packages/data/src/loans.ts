import {
  type DueChoice,
  type ManualLoanInput,
  type ManualLoanIssue,
  type TanaWork,
  dueDate,
  isOneOf,
  loanNoteMaxLength,
  loanStatuses,
  validateManualLoan,
} from '@libresca/domain';

import type { LibrescaClient } from './client';
import type { Database } from './database.types';
import { readTanaWorks } from './tana';

type LoanListRow = Database['public']['Functions']['list_loans']['Returns'][number];

/** A loan with its book, as the Prestiti page and the book page show it. */
export type Loan = Omit<LoanListRow, 'status'> & {
  status: (typeof loanStatuses)[number];
  work: TanaWork | null;
};

/** Every loan of the caller, lent or borrowed, with its book. `null` when a query fails. */
export async function listLoans(client: LibrescaClient): Promise<Loan[] | null> {
  const { data, error } = await client.rpc('list_loans');
  if (error || !data) return null;
  const works = await readTanaWorks(
    client,
    data.map((row) => row.work_id),
  );
  if (!works) return null;
  return data.flatMap((row) =>
    isOneOf(loanStatuses, row.status) ? [{ ...row, status: row.status, work: works.get(row.work_id) ?? null }] : [],
  );
}

export type LoanRequestResult = 'requested' | 'already_asked' | 'travelling' | 'too_long' | 'not_found' | 'failed';

/** "Manda la richiesta": asks a friend for their copy, with an optional note. */
export async function requestLoan(client: LibrescaClient, copyId: string, note?: string): Promise<LoanRequestResult> {
  const clean = note?.trim() || null;
  if (clean && clean.length > loanNoteMaxLength) return 'too_long';
  const { error } = await client.rpc('request_loan', { copy: copyId, ...(clean ? { note: clean } : {}) });
  if (!error) return 'requested';
  if (error.code === '23505') return 'already_asked';
  if (error.code === '55000') return 'travelling';
  if (error.code === 'P0002') return 'not_found';
  return 'failed';
}

/** Withdraws a request nobody has answered. Returns whether there was one. */
export async function withdrawLoanRequest(client: LibrescaClient, loanId: string): Promise<boolean> {
  const { data, error } = await client.rpc('withdraw_loan_request', { loan: loanId });
  return !error && data === true;
}

export type LoanAnswerResult = 'done' | 'travelling' | 'invalid_date' | 'past_date' | 'not_found' | 'failed';

/** "Prestalo a…" with the chosen return date, or "Non ora". `today` is the user's day. */
export async function answerLoan(
  client: LibrescaClient,
  loanId: string,
  answer: { accept: false } | { accept: true; due: DueChoice; date?: string },
  today: string,
): Promise<LoanAnswerResult> {
  let due: string | null = null;
  if (answer.accept) {
    const result = dueDate(answer.due, today, answer.date);
    if (!result.ok) return result.code;
    due = result.due;
  }
  const { data, error } = await client.rpc('answer_loan', {
    loan: loanId,
    accept: answer.accept,
    ...(due ? { due } : {}),
  });
  // The owner lent the copy to someone else in the meantime: one trip at a time.
  if (error) return error.code === '23505' ? 'travelling' : 'failed';
  return data === true ? 'done' : 'not_found';
}

/** "L'ho dato": the copy leaves today (the user's day). */
export async function handOverLoan(client: LibrescaClient, loanId: string, today: string): Promise<boolean> {
  const { data, error } = await client.rpc('hand_over_loan', { loan: loanId, lent: today });
  return !error && data === true;
}

/** "È tornato": the copy is home today. */
export async function returnLoan(client: LibrescaClient, loanId: string, today: string): Promise<boolean> {
  const { data, error } = await client.rpc('return_loan', { loan: loanId, returned: today });
  return !error && data === true;
}

/** "Ricordalo a…": once per loan, with the fixed text. */
export async function remindLoan(client: LibrescaClient, loanId: string): Promise<boolean> {
  const { data, error } = await client.rpc('remind_loan', { loan: loanId });
  return !error && data === true;
}

export type LendResult =
  | { ok: true }
  | { ok: false; reason: 'invalid'; issues: ManualLoanIssue[] }
  | { ok: false; reason: 'travelling' | 'not_found' | 'failed' };

/** "Segna il prestito": the owner notes a loan of their copy, to a friend or to someone else. */
export async function lendCopy(
  client: LibrescaClient,
  copyId: string,
  input: ManualLoanInput,
  today: string,
): Promise<LendResult> {
  const validation = validateManualLoan(input, today);
  if (!validation.ok) return { ok: false, reason: 'invalid', issues: validation.issues };
  const { loan } = validation;
  const { error } = await client.rpc('lend_copy', {
    copy: copyId,
    ...(loan.borrowerId ? { borrower: loan.borrowerId } : {}),
    ...(loan.borrowerName ? { borrower_name: loan.borrowerName } : {}),
    ...(loan.lentOn ? { lent: loan.lentOn } : {}),
    ...(loan.dueOn ? { due: loan.dueOn } : {}),
  });
  if (!error) return { ok: true };
  if (error.code === '23505') return { ok: false, reason: 'travelling' };
  if (error.code === 'P0002') return { ok: false, reason: 'not_found' };
  return { ok: false, reason: 'failed' };
}
