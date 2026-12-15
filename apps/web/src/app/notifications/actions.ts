'use server';

import { markNotificationsSeen } from '@libresca/data';
import { revalidatePath } from 'next/cache';

import { createSupabaseServerClient } from '@/lib/supabase/server';

/** "Segna come viste" (F2.8). */
export async function markSeen(): Promise<boolean> {
  const done = await markNotificationsSeen(await createSupabaseServerClient());
  if (done) revalidatePath('/', 'layout');
  return done;
}
