'use server';

import {
  type CreateInviteResult,
  answerFriendship,
  createInvite,
  deleteInvite,
  removeFriendship,
  requestFriendship,
} from '@libresca/data';
import { revalidatePath } from 'next/cache';

import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * Bosco actions (F2.1). The database functions check who may do what; the actions only
 * call the data package and refresh the page.
 */
function refresh() {
  revalidatePath('/friends');
}

export async function createOwnInvite(): Promise<CreateInviteResult> {
  const result = await createInvite(await createSupabaseServerClient());
  if (result.ok) refresh();
  return result;
}

export async function withdrawInvite(code: string): Promise<boolean> {
  const done = await deleteInvite(await createSupabaseServerClient(), code);
  if (done) refresh();
  return done;
}

export async function answerRequest(requester: string, accept: boolean): Promise<void> {
  await answerFriendship(await createSupabaseServerClient(), requester, accept);
  refresh();
}

export async function askFriendship(target: string): Promise<void> {
  await requestFriendship(await createSupabaseServerClient(), target);
  refresh();
}

/** Ends a friendship or withdraws a request the caller made. */
export async function leaveFriendship(other: string): Promise<void> {
  await removeFriendship(await createSupabaseServerClient(), other);
  refresh();
}
