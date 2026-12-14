'use server';

import { isInviteCode } from '@libresca/domain';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { inviteCookie, inviteCookieOptions } from './invite-cookie';
import { createSupabaseServerClient } from './supabase/server';

/**
 * Starts the Google sign-in through Supabase and sends the browser to Google.
 * From the invite page the form carries the code, kept in a cookie until the callback.
 */
export async function signInWithGoogle(form?: FormData): Promise<void> {
  const invite = form?.get('invite');
  if (isInviteCode(invite)) (await cookies()).set(inviteCookie, invite, inviteCookieOptions);
  const origin = (await headers()).get('origin');
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) redirect('/login?error=start');
  redirect(data.url);
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}
