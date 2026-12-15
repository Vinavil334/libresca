/**
 * The Bosco, first slice (F2.1): invites, friend requests and the @handle of a profile.
 * Rules from docs/design/SCHERMATE_BOSCO.md: an invite is for one person and lasts
 * 7 days; whoever joins with it becomes the inviter's friend at once.
 */

/** How long an invite lasts, as the database sets it. */
export const inviteDays = 7;

/** The shape of an invite code: URL-safe base64, as `public.create_invite()` makes it. */
export function isInviteCode(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(value);
}

/** The path of the invite page for a code. */
export function invitePath(code: string): string {
  return `/invite/${encodeURIComponent(code)}`;
}

/** What `invite_preview` says about a code before signing in. */
export const inviteStates = ['valid', 'used', 'expired', 'unknown'] as const;
export type InviteState = (typeof inviteStates)[number];

/** What `redeem_invite` answers. */
export const redeemOutcomes = [
  'redeemed',
  'already_friends',
  'own',
  'used',
  'expired',
  'unknown',
  'suspended',
] as const;
export type RedeemOutcome = (typeof redeemOutcomes)[number];

/** Whether joining worked: the two are friends now, whether just now or before. */
export function redeemWorked(outcome: RedeemOutcome): boolean {
  return outcome === 'redeemed' || outcome === 'already_friends';
}

/** How someone found by "Cerca qualcuno" stands with the caller. */
export const friendRelations = ['friend', 'requested', 'asks_you', 'none'] as const;
export type FriendRelation = (typeof friendRelations)[number];

export function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

/** A row of `friendships` seen from the caller: who the other person is and where things stand. */
export interface FriendshipRow {
  user_low: string;
  user_high: string;
  status: 'pending' | 'accepted';
  requested_by: string;
}

export type FriendshipView =
  | { other: string; kind: 'friend' }
  /** They asked the caller: "Chi bussa". */
  | { other: string; kind: 'incoming' }
  /** The caller asked them and waits. */
  | { other: string; kind: 'outgoing' };

export function viewFriendship(row: FriendshipRow, caller: string): FriendshipView {
  const other = row.user_low === caller ? row.user_high : row.user_low;
  if (row.status === 'accepted') return { other, kind: 'friend' };
  return { other, kind: row.requested_by === caller ? 'outgoing' : 'incoming' };
}

/** Handles: 3-30 characters among lowercase letters, digits and `_`, as the database checks. */
export const handleMinLength = 3;
export const handleMaxLength = 30;

export type HandleIssue = 'too_short' | 'too_long' | 'invalid';
export type HandleValidation = { ok: true; handle: string } | { ok: false; issue: HandleIssue };

/** "  @Marta_R " → "marta_r": spaces, a leading @ and capitals are forgiven, anything else is an issue. */
export function validateHandle(input: string): HandleValidation {
  const handle = input.trim().replace(/^@/, '').toLowerCase();
  if (handle.length < handleMinLength) return { ok: false, issue: 'too_short' };
  if (handle.length > handleMaxLength) return { ok: false, issue: 'too_long' };
  if (!/^[a-z0-9_]+$/.test(handle)) return { ok: false, issue: 'invalid' };
  return { ok: true, handle };
}

/**
 * A first handle proposed from the display name: "Àgata Funghétti" → "agata_funghetti".
 * Only a proposal: the person changes it, and the database refuses a taken one.
 */
export function suggestHandle(displayName: string): string {
  const base = displayName
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, handleMaxLength);
  return base.length >= handleMinLength ? base : `${base}_lettore`.replace(/^_/, '').slice(0, handleMaxLength);
}

/**
 * How many different books each friend lets the caller see: copies and readings of the
 * same work count once, as in the Tana. Keys are the friends' ids.
 */
export function booksPerPerson(rows: readonly { person: string; work: string }[]): Map<string, number> {
  const works = new Map<string, Set<string>>();
  for (const { person, work } of rows) {
    const seen = works.get(person) ?? new Set<string>();
    seen.add(work);
    works.set(person, seen);
  }
  return new Map([...works].map(([person, seen]) => [person, seen.size]));
}
