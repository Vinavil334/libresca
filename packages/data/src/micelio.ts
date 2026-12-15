import {
  type Recommendation,
  type TanaWork,
  freshCandidates,
  isOneOf,
  micelioModelVersion,
  readingStatuses,
  socialRecommendations,
} from '@libresca/domain';

import type { LibrescaClient } from './client';
import { listOwnFriends } from './friends';
import { readAll, readTanaWorks } from './tana';

/** A recommendation with its book and the names its reasons mention. */
export interface MicelioRecommendation extends Recommendation {
  work: TanaWork;
}

export interface Micelio {
  recommendations: MicelioRecommendation[];
  /** The friends the reasons may name, by id. */
  names: Map<string, string>;
  /** Whether the list grew overnight (`reco_candidates`) or was computed now. */
  grownOvernight: boolean;
  /** How many friends the user has, and how many books they rated: for the empty Micelio. */
  friendCount: number;
  ratedCount: number;
}

/**
 * The Micelio M0: the list the nightly job wrote in `reco_candidates` (F3.2), checked
 * against today; when there is none yet, computed on request from what friends already
 * show (F3.1). Received spores stay out (they have their own place on top), and so does
 * what the user turned down. `null` when a query fails.
 */
export async function getMicelio(client: LibrescaClient, userId: string): Promise<Micelio | null> {
  const friends = await listOwnFriends(client, userId);
  if (!friends) return null;
  const friendIds = friends.friends.map((friend) => friend.id);

  const [own, stored, spores, dismissed] = await Promise.all([
    readAll((from, to) =>
      client.from('readings').select('id, work_id, status, rating_quarter').order('id').range(from, to),
    ),
    client
      .from('reco_candidates')
      .select('work_id, score, reasons')
      .eq('user_id', userId)
      .eq('model_version', micelioModelVersion)
      .order('score', { ascending: false })
      .limit(50),
    client.from('spores').select('work_id').eq('to_user', userId),
    client.from('reco_events').select('work_id').eq('event', 'dismissed').eq('surface', 'micelio'),
  ]);
  if (!own || stored.error || spores.error || dismissed.error) return null;
  const statusOk = <T extends { status: string }>(rows: T[]) =>
    rows.flatMap((row) => (isOneOf(readingStatuses, row.status) ? [{ ...row, status: row.status }] : []));
  const excludedWorks = [...(spores.data ?? []), ...(dismissed.data ?? [])].map((row) => row.work_id);

  const grownOvernight = (stored.data ?? []).length > 0;
  const recommendations = grownOvernight
    ? freshCandidates(stored.data ?? [], {
        ownReadings: statusOk(own),
        friendIds: new Set(friendIds),
        excludedWorks,
      }).slice(0, 20)
    : await computeNow(client, userId, friendIds, statusOk(own), excludedWorks);
  if (!recommendations) return null;

  const works = await readTanaWorks(
    client,
    recommendations.map((r) => r.workId),
  );
  if (!works) return null;
  return {
    recommendations: recommendations.flatMap((r) => {
      const work = works.get(r.workId);
      return work ? [{ ...r, work }] : [];
    }),
    names: new Map(friends.friends.map((friend) => [friend.id, friend.display_name])),
    grownOvernight,
    friendCount: friendIds.length,
    ratedCount: own.filter((reading) => reading.rating_quarter !== null).length,
  };
}

/** M0 computed on request, for a user the nightly job has not reached yet. `null` on failure. */
async function computeNow(
  client: LibrescaClient,
  userId: string,
  friendIds: string[],
  ownReadings: Parameters<typeof socialRecommendations>[0]['ownReadings'],
  excludedWorks: string[],
): Promise<Recommendation[] | null> {
  if (friendIds.length === 0) return [];
  const [friendReadings, friendCopies, helping] = await Promise.all([
    readAll((from, to) =>
      client.rpc('friend_readings').select('id, user_id, work_id, status, rating_quarter').order('id').range(from, to),
    ),
    readAll((from, to) =>
      client.rpc('friend_copies').select('id, owner_id, work_id, is_lendable, on_loan').order('id').range(from, to),
    ),
    client
      .from('profiles')
      .select('id')
      .in('id', friendIds)
      .eq('status', 'active')
      .eq('helps_friend_recommendations', true),
  ]);
  if (!friendReadings || !friendCopies || helping.error) return null;
  return socialRecommendations({
    userId,
    ownReadings,
    friendReadings: friendReadings.flatMap((row) =>
      isOneOf(readingStatuses, row.status) ? [{ ...row, status: row.status }] : [],
    ),
    friendCopies,
    helpingFriends: new Set((helping.data ?? []).map((row) => row.id)),
    excludedWorks,
  });
}
