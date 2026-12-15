import { type ReadingStatus, sortReadings } from './readings';

/**
 * "Nel tuo Bosco" (F2.4; SCHERMATE_BOSCO.md): which friends own a book or have read it.
 * The rows are already only what friends share, so nothing hidden can show here.
 */

export interface BoscoCopy {
  id: string;
  owner_id: string;
  work_id: string;
  is_lendable: boolean;
  /** Already travelling to someone: friends see that, never with whom. */
  on_loan: boolean;
}

export interface BoscoReading {
  user_id: string;
  work_id: string;
  status: ReadingStatus;
  started_on: string | null;
  finished_on: string | null;
  rating_quarter: number | null;
  review: string | null;
  created_at: string;
}

export interface BoscoFriend {
  id: string;
  name: string;
}

/** One friend and a book: what they own of it and where their reading stands. */
export interface BoscoEntry {
  friend: BoscoFriend;
  copies: number;
  lendable: boolean;
  /** A lendable copy at home, the one "Chiedilo a…" asks for; `null` when none is. */
  askableCopyId: string | null;
  /** The status of the friend's most recent reading, `null` without readings. */
  status: ReadingStatus | null;
  readCount: number;
  ratingQuarter: number | null;
  /** The most recent note of a reading, for "una riga delle sue note". */
  review: string | null;
  /** Among their wishes: "lo desidera · un'idea per un regalo" (F2.7). */
  wishes: boolean;
}

export interface BoscoWish {
  user_id: string;
  work_id: string;
}

/**
 * The friends who have a work, by the order of the block: first who can lend it now, then
 * who would lend it but has it out, then who owns it, then who has read it or is reading it,
 * then who wishes for it; by name within each group.
 */
export function boscoForWork(
  workId: string,
  copies: readonly BoscoCopy[],
  readings: readonly BoscoReading[],
  friends: readonly BoscoFriend[],
  locale = 'it',
  wishes: readonly BoscoWish[] = [],
): BoscoEntry[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base' });
  const entries = friends.flatMap((friend) => {
    const owned = copies.filter((copy) => copy.work_id === workId && copy.owner_id === friend.id);
    const read = sortReadings(
      readings.filter((reading) => reading.work_id === workId && reading.user_id === friend.id),
    );
    const wished = wishes.some((wish) => wish.work_id === workId && wish.user_id === friend.id);
    if (owned.length === 0 && read.length === 0 && !wished) return [];
    return [
      {
        friend,
        copies: owned.length,
        lendable: owned.some((copy) => copy.is_lendable),
        askableCopyId: owned.find((copy) => copy.is_lendable && !copy.on_loan)?.id ?? null,
        status: read[0]?.status ?? null,
        readCount: read.filter((reading) => reading.status === 'read').length,
        ratingQuarter: read.find((reading) => reading.rating_quarter !== null)?.rating_quarter ?? null,
        review: read.find((reading) => reading.review)?.review ?? null,
        wishes: wished,
      },
    ];
  });
  const rank = (entry: BoscoEntry) =>
    entry.askableCopyId ? 0 : entry.lendable ? 1 : entry.copies > 0 ? 2 : entry.status ? 3 : 4;
  return entries.sort((a, b) => rank(a) - rank(b) || collator.compare(a.friend.name, b.friend.name));
}

/**
 * For the search: for each work, the names of the friends who own it, then of those who
 * have read it, without repeats. Works no friend has are left out.
 */
export function boscoNamesByWork(
  copies: readonly BoscoCopy[],
  readings: readonly BoscoReading[],
  friends: readonly BoscoFriend[],
  locale = 'it',
): Record<string, string[]> {
  const works = new Set([...copies, ...readings].map((row) => row.work_id));
  const named: Record<string, string[]> = {};
  for (const workId of works) {
    const names = boscoForWork(workId, copies, readings, friends, locale).map((entry) => entry.friend.name);
    if (names.length > 0) named[workId] = names;
  }
  return named;
}

/** The first line of a note, cut at a word, for the block of the book page. */
export function noteLine(review: string, max = 120): string {
  const line = review.trim().split('\n')[0]?.trim() ?? '';
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max / 2)).trimEnd()}…`;
}
