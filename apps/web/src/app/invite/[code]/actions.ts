'use server';

import { redeemInvite } from '@libresca/data';
import { type RedeemOutcome, isInviteCode, redeemWorked } from '@libresca/domain';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { createSupabaseServerClient } from '@/lib/supabase/server';

/** Joins with the invite; on success the Bosco opens with a welcome, otherwise the page explains. */
export async function joinWithInvite(code: string): Promise<RedeemOutcome | 'failed'> {
  if (!isInviteCode(code)) return 'unknown';
  const outcome = await redeemInvite(await createSupabaseServerClient(), code);
  if (outcome !== 'failed' && redeemWorked(outcome)) {
    revalidatePath('/', 'layout');
    redirect('/friends?joined=1');
  }
  return outcome;
}
