import type { SignUpInput } from '@libresca/domain';

import type { LibrescaClient } from './client';

/** `busy`: Supabase asks to slow down, on requests or on emails. */
export type SignUpResult = 'sent' | 'weak_password' | 'invalid_email' | 'busy' | 'failed';
export type PasswordSignInResult = 'signed_in' | 'wrong' | 'unconfirmed' | 'busy' | 'failed';
export type PasswordResetResult = 'sent' | 'busy' | 'failed';
export type NewPasswordResult = 'saved' | 'weak_password' | 'same_password' | 'expired' | 'failed';

/** The two emails that lead back to the app, as named in their links. */
export const emailLinkTypes = ['email', 'recovery'] as const;
export type EmailLinkType = (typeof emailLinkTypes)[number];
export type EmailLinkResult = { ok: true; invite: unknown } | { ok: false; reason: 'expired' | 'failed' };

const isBusy = (code: string | undefined) =>
  code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit';

/**
 * Creates an account that waits for its email to be confirmed. When the address already has
 * one Supabase answers the same and sends nothing, so nobody learns who is registered.
 * The invite travels with the account: the email may be opened on another device.
 */
export async function signUpWithPassword(
  client: LibrescaClient,
  { name, email, password }: SignUpInput,
  invite?: string,
): Promise<SignUpResult> {
  const { error } = await client.auth.signUp({
    email,
    password,
    options: { data: { full_name: name, ...(invite ? { invite } : {}) } },
  });
  if (!error) return 'sent';
  if (error.code === 'weak_password') return 'weak_password';
  if (error.code === 'email_address_invalid') return 'invalid_email';
  return isBusy(error.code) ? 'busy' : 'failed';
}

/**
 * Signs in. With the right password but an email never confirmed, it sends the confirmation
 * again: the first link lasts an hour, and may be long gone.
 */
export async function signInWithPassword(
  client: LibrescaClient,
  email: string,
  password: string,
): Promise<PasswordSignInResult> {
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (!error) return 'signed_in';
  if (error.code === 'invalid_credentials') return 'wrong';
  if (error.code === 'email_not_confirmed') {
    const { error: resendError } = await client.auth.resend({ type: 'signup', email });
    // Too soon after the previous one: that email is still good.
    return !resendError || isBusy(resendError.code) ? 'unconfirmed' : 'failed';
  }
  return isBusy(error.code) ? 'busy' : 'failed';
}

/** Emails a link to choose a new password; the answer is the same for an unknown address. */
export async function requestPasswordReset(client: LibrescaClient, email: string): Promise<PasswordResetResult> {
  const { error } = await client.auth.resetPasswordForEmail(email);
  if (!error) return 'sent';
  return isBusy(error.code) ? 'busy' : 'failed';
}

/**
 * Uses the link of an email, once, and opens the session. `invite` is what the account
 * brought at sign-up, written by the person's browser: check it before using it.
 */
export async function openEmailLink(
  client: LibrescaClient,
  type: EmailLinkType,
  tokenHash: string,
): Promise<EmailLinkResult> {
  const { data, error } = await client.auth.verifyOtp({ type, token_hash: tokenHash });
  if (!error) return { ok: true, invite: type === 'email' ? data.user?.user_metadata.invite : undefined };
  return { ok: false, reason: error.code === 'otp_expired' ? 'expired' : 'failed' };
}

/**
 * Saves a new password and closes the sessions open elsewhere: whoever knew the old one is
 * out. Supabase wants a recent sign-in, which the link of the email has just made.
 */
export async function setNewPassword(client: LibrescaClient, password: string): Promise<NewPasswordResult> {
  const { error } = await client.auth.updateUser({ password });
  if (!error) {
    await client.auth.signOut({ scope: 'others' });
    return 'saved';
  }
  switch (error.code) {
    case 'weak_password':
      return 'weak_password';
    case 'same_password':
      return 'same_password';
    case 'reauthentication_needed':
    case 'session_not_found':
    case 'session_expired':
      return 'expired';
    default:
      return error.name === 'AuthSessionMissingError' ? 'expired' : 'failed';
  }
}
