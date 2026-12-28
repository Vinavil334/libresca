/**
 * Signing up with email and password (F2.12, ADR-0013). Supabase Auth repeats the password
 * rules (`supabase/config.toml` and the dashboard) and is the one that decides.
 */

export const passwordMinLength = 8;
/** bcrypt reads no further than this many bytes, and Supabase refuses longer passwords. */
export const passwordMaxBytes = 72;
/** As in `profiles.display_name`. */
export const displayNameMaxLength = 80;

export type EmailIssue = 'required' | 'invalid';
export type PasswordIssue = 'required' | 'too_short' | 'too_long';
export type DisplayNameIssue = 'required' | 'too_long';

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
}

export interface SignUpIssues {
  name?: DisplayNameIssue;
  email?: EmailIssue;
  password?: PasswordIssue;
}

export type SignUpValidation = { ok: true; value: SignUpInput } | { ok: false; issues: SignUpIssues };

export function cleanEmail(input: string): string {
  return input.trim().toLowerCase();
}

/** Only catches slips of the finger: whether the address exists, the confirmation email tells. */
export function checkEmail(input: string): EmailIssue | null {
  const email = cleanEmail(input);
  if (email === '') return 'required';
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email) ? null : 'invalid';
}

function utf8Length(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/** Checks a password being chosen. It is never trimmed: spaces are part of it. */
export function checkNewPassword(password: string): PasswordIssue | null {
  if (password === '') return 'required';
  if ([...password].length < passwordMinLength) return 'too_short';
  if (utf8Length(password) > passwordMaxBytes) return 'too_long';
  return null;
}

export function validateSignUp(input: SignUpInput): SignUpValidation {
  const name = input.name.normalize('NFC').replace(/\s+/g, ' ').trim();
  const issues: SignUpIssues = {};
  if (name === '') issues.name = 'required';
  else if ([...name].length > displayNameMaxLength) issues.name = 'too_long';
  const email = checkEmail(input.email);
  if (email) issues.email = email;
  const password = checkNewPassword(input.password);
  if (password) issues.password = password;

  if (Object.keys(issues).length > 0) return { ok: false, issues };
  return { ok: true, value: { name, email: cleanEmail(input.email), password: input.password } };
}
