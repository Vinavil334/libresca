import type { BoscoEntry } from './bosco';

/**
 * Spores (F2.6; SCHERMATE_BOSCO.md, "Spore"): a book recommended to one friend, with two lines.
 * Ricevuta → In Dispensa → Letta → Grazie. "Non fa per me" stays with the recipient:
 * the sender keeps seeing the spore as received.
 */

export const sporeStatuses = ['received', 'saved', 'read', 'thanked', 'dismissed'] as const;
export type SporeStatus = (typeof sporeStatuses)[number];

export const sporeActions = ['save', 'read', 'dismiss', 'thank'] as const;
export type SporeAction = (typeof sporeActions)[number];

export const sporeNoteMaxLength = 1000;
export const sporeThanksMaxLength = 500;
export const sporeRecipientsMax = 50;

/** The steps of the ticket, in order. "Non fa per me" is not a step. */
export const sporeSteps = ['received', 'saved', 'read', 'thanked'] as const;
export type SporeStep = (typeof sporeSteps)[number];

/** How far along the steps a spore is: 0 for received, 3 for thanked, -1 when dismissed. */
export function sporeStepIndex(status: SporeStatus): number {
  return status === 'dismissed' ? -1 : sporeSteps.indexOf(status);
}

export interface SporeRow {
  id: string;
  from_user: string;
  to_user: string;
  status: SporeStatus;
  created_at: string;
  updated_at: string;
}

export interface SporeGroups<T> {
  received: {
    /** Still to look at: "Nuove". */
    fresh: T[];
    /** In the Dispensa. */
    saved: T[];
    /** Read, to thank first: "Hai finito «…» · Era una spora di Anna". */
    toThank: T[];
    /** Read and thanked. */
    done: T[];
  };
  /** What the caller sent, newest first. */
  sent: T[];
}

/** The Spore page: received by step, sent by date. Dismissed spores leave the received side. */
export function groupSpores<T extends SporeRow>(spores: readonly T[], userId: string): SporeGroups<T> {
  const newest = (a: T, b: T) => b.updated_at.localeCompare(a.updated_at);
  const mine = spores.filter((spore) => spore.to_user === userId);
  const pick = (status: SporeStatus) => mine.filter((spore) => spore.status === status).sort(newest);
  return {
    received: {
      fresh: pick('received'),
      saved: pick('saved'),
      toThank: pick('read'),
      done: pick('thanked'),
    },
    sent: spores.filter((spore) => spore.from_user === userId).sort((a, b) => b.created_at.localeCompare(a.created_at)),
  };
}

/**
 * The spores of one work received by the caller, for the book page. Dismissed ones stay
 * there, quiet, so "Non fa per me" can be taken back.
 */
export function receivedSporesOf<T extends SporeRow & { work_id: string }>(
  spores: readonly T[],
  workId: string,
  userId: string,
): T[] {
  return spores
    .filter((spore) => spore.work_id === workId && spore.to_user === userId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export type RecipientHint = 'read' | 'reading' | 'owns' | 'sent';

/**
 * Beside each friend in "Manda una spora": "l'ha già letto", "lo sta leggendo", "ce l'ha",
 * or that a spore for this book already went to them. `null` when there is nothing to say.
 */
export function recipientHint(entry: BoscoEntry | undefined, alreadySent: boolean): RecipientHint | null {
  if (alreadySent) return 'sent';
  if (!entry) return null;
  if (entry.readCount > 0) return 'read';
  if (entry.status === 'reading') return 'reading';
  if (entry.copies > 0) return 'owns';
  return null;
}

export type SporeNoteIssue = 'too_long' | 'no_recipients' | 'too_many';

/** Checks a spore before sending. Returns the trimmed note, `null` when empty. */
export function validateSpore(
  note: string,
  recipients: readonly string[],
): { ok: true; note: string | null; recipients: string[] } | { ok: false; issue: SporeNoteIssue } {
  const unique = [...new Set(recipients)];
  if (unique.length === 0) return { ok: false, issue: 'no_recipients' };
  if (unique.length > sporeRecipientsMax) return { ok: false, issue: 'too_many' };
  const clean = note.trim();
  if (clean.length > sporeNoteMaxLength) return { ok: false, issue: 'too_long' };
  return { ok: true, note: clean || null, recipients: unique };
}
