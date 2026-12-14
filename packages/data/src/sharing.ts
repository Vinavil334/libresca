import { type ShareableVisibility, booksPerPerson, isShareableVisibility } from '@libresca/domain';

import type { LibrescaClient } from './client';
import type { Database } from './database.types';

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
