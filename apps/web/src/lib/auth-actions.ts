'use server';

import {
  type EmailLinkType,
  type LibrescaClient,
  type NewPasswordResult,
  type PasswordResetResult,
  type PasswordSignInResult,
  type SignUpResult,
  getAccess,
  openEmailLink,
  requestPasswordReset,
  setNewPassword,
  signInWithPassword,
  signUpWithPassword,
} from '@libresca/data';
import {
  type SignUpInput,
  areaEntry,
  areaFor,
  checkEmail,
  checkNewPassword,
  cleanEmail,
  invitePath,
  isInviteCode,
  validateSignUp,
} from '@libresca/domain';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { inviteCookie, inviteCookieOptions } from './invite-cookie';
import { createSupabaseServerClient, currentUserId } from './supabase/server';

/** From the invite page the form carries the code, kept in a cookie until the person is in. */
async function rememberInvite(form?: FormData): Promise<void> {
  const invite = form?.get('invite');
  if (isInviteCode(invite)) (await cookies()).set(inviteCookie, invite, inviteCookieOptions);
}

/** Opens the app after signing in: the invite that started it, if any, or the area this account may use. */
async function enter(supabase: LibrescaClient, accountInvite?: unknown): Promise<never> {
  const jar = await cookies();
  const invite = [accountInvite, jar.get(inviteCookie)?.value].find(isInviteCode);
  jar.delete(inviteCookie);
  if (invite) redirect(invitePath(invite));
  // Not just '/': when the proxy redirects the answer of an action, the address bar stays behind.
  redirect(areaEntry[areaFor(await getAccess(supabase, await currentUserId(supabase)))]);
}

/** Starts the Google sign-in through Supabase and sends the browser to Google. */
export async function signInWithGoogle(form?: FormData): Promise<void> {
  await rememberInvite(form);
  const origin = (await headers()).get('origin');
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) redirect('/login?error=start');
  redirect(data.url);
}

/** From the invite page to the email sign-up. */
export async function signUpFromInvite(form: FormData): Promise<void> {
  await rememberInvite(form);
  redirect('/login/new');
}

export async function signUpWithEmail(input: SignUpInput): Promise<SignUpResult> {
  const checked = validateSignUp(input);
  if (!checked.ok) return 'failed';
  const invite = (await cookies()).get(inviteCookie)?.value;
  return signUpWithPassword(
    await createSupabaseServerClient(),
    checked.value,
    isInviteCode(invite) ? invite : undefined,
  );
}

/** Answers only when the person stays out: otherwise the app opens. */
export async function signInWithEmail(
  email: string,
  password: string,
): Promise<Exclude<PasswordSignInResult, 'signed_in'>> {
  const supabase = await createSupabaseServerClient();
  const result = await signInWithPassword(supabase, cleanEmail(email), password);
  return result === 'signed_in' ? enter(supabase) : result;
}

export async function sendPasswordReset(email: string): Promise<PasswordResetResult> {
  if (checkEmail(email)) return 'failed';
  return requestPasswordReset(await createSupabaseServerClient(), cleanEmail(email));
}

/** The button of `/auth/confirm`. */
export async function confirmEmailLink(type: EmailLinkType, tokenHash: string): Promise<'expired' | 'failed'> {
  const supabase = await createSupabaseServerClient();
  const result = await openEmailLink(supabase, type, tokenHash);
  if (!result.ok) return result.reason;
  if (type === 'recovery') redirect('/auth/password');
  return enter(supabase, result.invite);
}

export async function saveNewPassword(password: string): Promise<Exclude<NewPasswordResult, 'saved'>> {
  if (checkNewPassword(password)) return 'failed';
  const supabase = await createSupabaseServerClient();
  const result = await setNewPassword(supabase, password);
  if (result === 'saved') return enter(supabase);
  // Asking for a new link happens outside the app, where a signed-in account cannot go.
  if (result === 'expired') await supabase.auth.signOut({ scope: 'local' });
  return result;
}

export async function signOut(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}
