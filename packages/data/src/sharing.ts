import {
  type BoscoCopy,
  type BoscoEntry,
  type BoscoFriend,
  type BoscoReading,
  type BoscoWish,
  type ShareableVisibility,
  type TanaBook,
  type TanaCopyRow,
  type TanaReadingRow,
  booksPerPerson,
  boscoForWork,
  boscoNamesByWork,
  buildTana,
  isOneOf,
  isShareableVisibility,
  readingStatuses,
} from '@libresca/domain';

import type { LibrescaClient } from './client';
import type { Database } from './database.types';
import { readAll, readTanaWorks } from './tana';

/** "Chi vede cosa" on the "Tu" page: the default for new books and the help to friends' recommendations. */
export interface OwnSharing {
  defaultVisibility: ShareableVisibility;
  helpsFriendRecommendations: boolean;
}

/** The caller's sharing settings, or `null` when they cannot be read. */
export async function getOwnSharing(client: LibrescaClient, userId: string): Promise<OwnSharing | null> {
  const { data, error } = await client
    .from('profiles')
    .select('default_visibility, helps_friend_recommendations')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data || !isShareableVisibility(data.default_visibility)) return null;
  return { defaultVisibility: data.default_visibility, helpsFriendRecommendations: data.helps_friend_recommendations };
}

/**
 * Changes one or both sharing settings. The new default applies to books added from now
 * on: books already in the Tana keep the visibility they have. Returns whether it saved.
 */
export async function setOwnSharing(
  client: LibrescaClient,
  userId: string,
  change: Partial<OwnSharing>,
): Promise<boolean> {
  const update: Database['public']['Tables']['profiles']['Update'] = {};
  if (change.defaultVisibility !== undefined) {
    if (!isShareableVisibility(change.defaultVisibility)) return false;
    update.default_visibility = change.defaultVisibility;
  }
  if (change.helpsFriendRecommendations !== undefined) {
    if (typeof change.helpsFriendRecommendations !== 'boolean') return false;
    update.helps_friend_recommendations = change.helpsFriendRecommendations;
  }
  if (Object.keys(update).length === 0) return true;
  const { data, error } = await client.from('profiles').update(update).eq('id', userId).select('id');
  return !error && (data?.length ?? 0) === 1;
}

export type FriendCopy = Database['public']['Functions']['friend_copies']['Returns'][number];
export type FriendReading = Database['public']['Functions']['friend_readings']['Returns'][number];

/** The copies the caller's friends let them see, without the notes. Empty when the query fails. */
export async function listFriendCopies(client: LibrescaClient): Promise<FriendCopy[]> {
  const { data, error } = await client.rpc('friend_copies');
  return error || !data ? [] : data;
}

/** The readings the caller's friends let them see. Empty when the query fails. */
export async function listFriendReadings(client: LibrescaClient): Promise<FriendReading[]> {
  const { data, error } = await client.rpc('friend_readings');
  return error || !data ? [] : data;
}

/**
 * How many books each friend shares with the caller, for the Bosco. Copies and readings
 * of the same work count once. `null` when a query fails, so the page can leave it out.
 */
export async function countFriendBooks(client: LibrescaClient): Promise<Map<string, number> | null> {
  const [copies, readings] = await Promise.all([
    client.rpc('friend_copies').select('owner_id, work_id'),
    client.rpc('friend_readings').select('user_id, work_id'),
  ]);
  if (copies.error || readings.error || !copies.data || !readings.data) return null;
  return booksPerPerson([
    ...copies.data.map((row) => ({ person: row.owner_id, work: row.work_id })),
    ...readings.data.map((row) => ({ person: row.user_id, work: row.work_id })),
  ]);
}

/** A friend whose Tana the caller is visiting. */
export interface FriendTana {
  friend: { id: string; handle: string | null; display_name: string };
  /** When the two became friends, as far as the friendship row tells. */
  since: string;
  books: TanaBook[];
}

/**
 * A friend's Tana in read only: the copies and readings they share with friends, as one
 * book per work. `not_friends` when the two are not friends (or the friend's account is
 * not active), so the page can answer "not found" without telling why.
 */
export async function getFriendTana(
  client: LibrescaClient,
  userId: string,
  friendId: string,
): Promise<FriendTana | 'not_friends' | 'failed'> {
  const [low, high] = userId < friendId ? [userId, friendId] : [friendId, userId];
  const [friendship, profile] = await Promise.all([
    client.from('friendships').select('status, updated_at').eq('user_low', low).eq('user_high', high).maybeSingle(),
    client.from('profiles').select('id, handle, display_name, status').eq('id', friendId).maybeSingle(),
  ]);
  if (friendship.error || profile.error) return 'failed';
  if (friendship.data?.status !== 'accepted' || profile.data?.status !== 'active') return 'not_friends';

  const [copies, readings] = await Promise.all([
    readAll((from, to) => client.rpc('friend_copies').eq('owner_id', friendId).order('id').range(from, to)),
    readAll((from, to) => client.rpc('friend_readings').eq('user_id', friendId).order('id').range(from, to)),
  ]);
  if (!copies || !readings) return 'failed';
  const works = await readTanaWorks(
    client,
    [...copies, ...readings].map((row) => row.work_id),
  );
  if (!works) return 'failed';

  const copyRows: TanaCopyRow[] = copies.flatMap((copy) => {
    const work = works.get(copy.work_id);
    return work
      ? [{ edition_id: copy.edition_id, is_lendable: copy.is_lendable, created_at: copy.created_at, work }]
      : [];
  });
  const readingRows: TanaReadingRow[] = readings.flatMap((reading) => {
    const work = works.get(reading.work_id);
    return work && isOneOf(readingStatuses, reading.status)
      ? [
          {
            status: reading.status,
            started_on: reading.started_on,
            finished_on: reading.finished_on,
            rating_quarter: reading.rating_quarter,
            edition_id: reading.edition_id,
            created_at: reading.created_at,
            work,
          },
        ]
      : [];
  });
  const { id, handle, display_name } = profile.data;
  return {
    friend: { id, handle, display_name },
    since: friendship.data.updated_at,
    books: buildTana(copyRows, readingRows),
  };
}

/** "2 amici in comune" for each friend and request, by their id. Empty when the query fails. */
export async function listMutualFriendCounts(client: LibrescaClient): Promise<Map<string, number>> {
  const { data, error } = await client.rpc('mutual_friend_counts');
  if (error || !data) return new Map();
  return new Map(data.map((row) => [row.other_id, row.mutual]));
}

/** What friends share of some works: their copies and readings, and their names. `null` on failure. */
async function readBosco(
  client: LibrescaClient,
  workIds: readonly string[],
): Promise<{ copies: BoscoCopy[]; readings: BoscoReading[]; wishes: BoscoWish[]; friends: BoscoFriend[] } | null> {
  const ids = [...new Set(workIds)].slice(0, 150);
  if (ids.length === 0) return { copies: [], readings: [], wishes: [], friends: [] };
  const [copies, readings, wishes] = await Promise.all([
    client.rpc('friend_copies').select('id, owner_id, work_id, is_lendable, on_loan').in('work_id', ids),
    client
      .rpc('friend_readings')
      .select('user_id, work_id, status, started_on, finished_on, rating_quarter, review, created_at')
      .in('work_id', ids),
    client.rpc('friend_wishes').select('user_id, work_id').in('work_id', ids),
  ]);
  if (copies.error || readings.error || wishes.error || !copies.data || !readings.data || !wishes.data) return null;
  const readingRows = readings.data.flatMap((row) =>
    isOneOf(readingStatuses, row.status) ? [{ ...row, status: row.status }] : [],
  );
  const people = [
    ...new Set([
      ...copies.data.map((row) => row.owner_id),
      ...readingRows.map((row) => row.user_id),
      ...wishes.data.map((row) => row.user_id),
    ]),
  ];
  let friends: BoscoFriend[] = [];
  if (people.length > 0) {
    const { data, error } = await client.from('profiles').select('id, display_name').in('id', people);
    if (error || !data) return null;
    friends = data.map((row) => ({ id: row.id, name: row.display_name }));
  }
  return { copies: copies.data, readings: readingRows, wishes: wishes.data, friends };
}

/** "Nel tuo Bosco" for a book: the friends who own it or have read it. `null` on failure. */
export async function getBoscoForWork(client: LibrescaClient, workId: string): Promise<BoscoEntry[] | null> {
  const bosco = await readBosco(client, [workId]);
  return bosco && boscoForWork(workId, bosco.copies, bosco.readings, bosco.friends, 'it', bosco.wishes);
}

/** For the search: the names of the friends who have each work. Empty when the query fails. */
export async function listBoscoNames(
  client: LibrescaClient,
  workIds: readonly string[],
): Promise<Record<string, string[]>> {
  const bosco = await readBosco(client, workIds);
  return bosco ? boscoNamesByWork(bosco.copies, bosco.readings, bosco.friends) : {};
}
