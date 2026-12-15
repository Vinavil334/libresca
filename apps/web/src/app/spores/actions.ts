'use server';

import { type AnswerSporeResult, type SendSporesResult, answerSpore, sendSpores } from '@libresca/data';
import type { SporeAction } from '@libresca/domain';
import { revalidatePath } from 'next/cache';

import { createSupabaseServerClient } from '@/lib/supabase/server';

/** Spore actions (F2.6). The database functions check friendships and who may answer. */
function refresh() {
  revalidatePath('/spores');
  revalidatePath('/books/[id]', 'page');
}

export async function sendSpore(workId: string, recipients: string[], note: string): Promise<SendSporesResult> {
  const result = await sendSpores(await createSupabaseServerClient(), workId, recipients, note);
  if (result.ok) refresh();
  return result;
}

export async function answer(sporeId: string, action: SporeAction, thanks?: string): Promise<AnswerSporeResult> {
  const result = await answerSpore(await createSupabaseServerClient(), sporeId, action, thanks);
  if (result === 'done') {
    refresh();
    // "Mettilo in Dispensa" adds a reading to the Tana.
    if (action === 'save') revalidatePath('/');
  }
  return result;
}
