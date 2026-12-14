/**
 * The invite being used, kept across the Google round trip (F2.1): the invite page sets
 * it before sending the visitor to Google, the OAuth callback reads it and goes back to
 * the invite. A cookie, not a query parameter, so Supabase's redirect allow list is untouched.
 */
export const inviteCookie = 'libresca-invite';

export const inviteCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: 60 * 30,
};
