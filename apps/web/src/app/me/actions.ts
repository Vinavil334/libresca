'use server';

import { type HandleResult, type OwnSharing, setOwnHandle, setOwnSharing } from '@libresca/data';
import { revalidatePath } from 'next/cache';

import { createSupabaseServerClient, currentUserId } from '@/lib/supabase/server';

export async function saveHandle(input: string): Promise<HandleResult> {
  const client = await createSupabaseServerClient();
  const userId = await currentUserId(client);
  if (!userId) return { ok: false, reason: 'failed' };
  const result = await setOwnHandle(client, userId, input);
  if (result.ok) revalidatePath('/me');
  return result;
}

/** "Chi vede cosa": saves the default for new books or the help to friends' recommendations. */
export async function saveSharing(change: Partial<OwnSharing>): Promise<boolean> {
  const client = await createSupabaseServerClient();
  const userId = await currentUserId(client);
  if (!userId) return false;
  const saved = await setOwnSharing(client, userId, change);
  if (saved) revalidatePath('/me');
  return saved;
}
