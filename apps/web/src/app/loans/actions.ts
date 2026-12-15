'use server';

import {
  type LoanAnswerResult,
  answerLoan,
  handOverLoan,
  remindLoan,
  returnLoan,
  withdrawLoanRequest,
} from '@libresca/data';
import type { DueChoice } from '@libresca/domain';
import { revalidatePath } from 'next/cache';

import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * Loan actions (F2.5). The database functions check who may do what; `today` is the
 * user's day (`YYYY-MM-DD`), so dates follow their calendar, not the server's.
 */
function refresh() {
  revalidatePath('/loans');
  revalidatePath('/friends');
  revalidatePath('/books/[id]', 'page');
}

export async function answerRequest(
  loanId: string,
  answer: { accept: false } | { accept: true; due: DueChoice; date?: string },
  today: string,
): Promise<LoanAnswerResult> {
  const result = await answerLoan(await createSupabaseServerClient(), loanId, answer, today);
  if (result === 'done') refresh();
  return result;
}

export async function handOver(loanId: string, today: string): Promise<boolean> {
  const done = await handOverLoan(await createSupabaseServerClient(), loanId, today);
  if (done) refresh();
  return done;
}

export async function markReturned(loanId: string, today: string): Promise<boolean> {
  const done = await returnLoan(await createSupabaseServerClient(), loanId, today);
  if (done) refresh();
  return done;
}

export async function remind(loanId: string): Promise<boolean> {
  const done = await remindLoan(await createSupabaseServerClient(), loanId);
  if (done) refresh();
  return done;
}

export async function withdrawRequest(loanId: string): Promise<boolean> {
  const done = await withdrawLoanRequest(await createSupabaseServerClient(), loanId);
  if (done) refresh();
  return done;
}
