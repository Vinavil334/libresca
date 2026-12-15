/**
 * Lucciole (F2.8; SCHERMATE_BOSCO.md, "Lucciole"): in-app notifications. The database writes
 * them; here is where each one leads and how the page splits them.
 */

export const notificationKinds = [
  'friend_request',
  'friend_accepted',
  'friend_joined',
  'loan_request',
  'loan_accepted',
  'loan_lent',
  'loan_reminder',
  'loan_calm',
  'spore',
  'spore_thanks',
] as const;
export type NotificationKind = (typeof notificationKinds)[number];

export interface NotificationRow {
  kind: NotificationKind;
  actor_id: string | null;
  seen_at: string | null;
}

/** "Rispondi" when the lucciola asks for an answer, "Apri" otherwise; and where it goes. */
export function notificationTarget(row: Pick<NotificationRow, 'kind' | 'actor_id'>): {
  href: string;
  action: 'reply' | 'open';
} {
  switch (row.kind) {
    case 'friend_request':
      return { href: '/friends', action: 'reply' };
    case 'friend_accepted':
    case 'friend_joined':
      return { href: row.actor_id ? `/friends/${row.actor_id}` : '/friends', action: 'open' };
    case 'loan_request':
      return { href: '/loans', action: 'reply' };
    case 'loan_calm':
      return { href: '/loans', action: 'open' };
    case 'loan_accepted':
    case 'loan_lent':
    case 'loan_reminder':
      return { href: '/loans?side=borrowed', action: 'open' };
    case 'spore':
      return { href: '/spores', action: 'open' };
    case 'spore_thanks':
      return { href: '/spores?side=sent', action: 'open' };
  }
}

/** "Nuove" (not seen yet) and "Prima", each in the order given (newest first). */
export function splitNotifications<T extends NotificationRow>(rows: readonly T[]): { fresh: T[]; earlier: T[] } {
  return {
    fresh: rows.filter((row) => row.seen_at === null),
    earlier: rows.filter((row) => row.seen_at !== null),
  };
}
