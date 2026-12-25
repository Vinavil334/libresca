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
import { redirect } from 'next/navigation';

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

export async function answerRequest(requester: string, accept: boolean): Promise<boolean> {
  const done = await answerFriendship(await createSupabaseServerClient(), requester, accept);
  refresh();
  return done;
}

export async function askFriendship(target: string): Promise<boolean> {
  const result = await requestFriendship(await createSupabaseServerClient(), target);
  refresh();
  return result !== 'failed' && result !== 'not_found';
}

/** Ends a friendship or withdraws a request the caller made. */
export async function leaveFriendship(other: string): Promise<boolean> {
  const done = await removeFriendship(await createSupabaseServerClient(), other);
  refresh();
  return done;
}

/** "Togli dal Bosco", from the friend's Tana: it cannot be seen any more, so back to the Bosco. */
export async function removeFriend(friendId: string): Promise<boolean> {
  if (!(await leaveFriendship(friendId))) return false;
  redirect('/friends');
}
