import type { BoscoCopy, BoscoReading } from './bosco';
import { type ShareableVisibility, isShareableVisibility } from './copies';

/**
 * Wishes (F2.7; SCHERMATE_BOSCO.md, "Desideri e regali"): the books a person would like to
 * own, apart from the Dispensa, which is about reading. A note and "ci tiene molto".
 */

export const wishNoteMaxLength = 500;
/** 0: a wish; 1: "ci tiene molto". */
export const wishPriorities = [0, 1] as const;
export type WishPriority = (typeof wishPriorities)[number];

export interface WishInput {
  note: string;
  dear: boolean;
  visibility: string;
}

export interface WishPayload {
  note: string | null;
  priority: WishPriority;
  visibility: ShareableVisibility;
}

export type WishIssue = 'note_too_long' | 'visibility';

export function validateWish(input: WishInput): { ok: true; value: WishPayload } | { ok: false; issue: WishIssue } {
  const note = input.note.trim();
  if (note.length > wishNoteMaxLength) return { ok: false, issue: 'note_too_long' };
  if (!isShareableVisibility(input.visibility)) return { ok: false, issue: 'visibility' };
  return { ok: true, value: { note: note || null, priority: input.dear ? 1 : 0, visibility: input.visibility } };
}

export interface FriendWish {
  id: string;
  user_id: string;
  work_id: string;
  note: string | null;
  priority: number;
  created_at: string;
}

/**
 * "Un regalo per Sara": her wishes, without the books she owns or has read among those she
 * shows to friends. What she cares most about first, then the newest.
 */
export function giftIdeas<T extends FriendWish>(
  friendId: string,
  wishes: readonly T[],
  copies: readonly Pick<BoscoCopy, 'owner_id' | 'work_id'>[],
  readings: readonly Pick<BoscoReading, 'user_id' | 'work_id' | 'status'>[],
): T[] {
  const has = new Set([
    ...copies.filter((copy) => copy.owner_id === friendId).map((copy) => copy.work_id),
    ...readings
      .filter((reading) => reading.user_id === friendId && reading.status === 'read')
      .map((reading) => reading.work_id),
  ]);
  return wishes
    .filter((wish) => wish.user_id === friendId && !has.has(wish.work_id))
    .sort((a, b) => b.priority - a.priority || b.created_at.localeCompare(a.created_at));
}
