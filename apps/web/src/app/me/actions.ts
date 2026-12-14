'use server';

import { type HandleResult, setOwnHandle } from '@libresca/data';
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
