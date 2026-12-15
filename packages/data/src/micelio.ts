import { type Recommendation, type TanaWork, isOneOf, readingStatuses, socialRecommendations } from '@libresca/domain';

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
  /** How many friends the user has, and how many books they rated: for the empty Micelio. */
  friendCount: number;
  ratedCount: number;
}

/**
 * The Micelio M0 (F3.1): computed on request from what friends already show, until the
 * nightly job of F3.2 writes `reco_candidates`. Received spores stay out (they have their
 * own place on top), and so does what the user turned down. `null` when a query fails.
 */
export async function getMicelio(client: LibrescaClient, userId: string): Promise<Micelio | null> {
  const friends = await listOwnFriends(client, userId);
  if (!friends) return null;
  const friendIds = friends.friends.map((friend) => friend.id);

  const [own, friendReadings, friendCopies, helping, spores, dismissed] = await Promise.all([
    readAll((from, to) =>
      client.from('readings').select('id, work_id, status, rating_quarter').order('id').range(from, to),
    ),
    friendIds.length === 0
      ? []
      : readAll((from, to) =>
          client
            .rpc('friend_readings')
            .select('id, user_id, work_id, status, rating_quarter')
            .order('id')
            .range(from, to),
        ),
    friendIds.length === 0
      ? []
      : readAll((from, to) =>
          client.rpc('friend_copies').select('id, owner_id, work_id, is_lendable, on_loan').order('id').range(from, to),
        ),
    friendIds.length === 0
      ? { data: [], error: null }
      : client
          .from('profiles')
          .select('id')
          .in('id', friendIds)
          .eq('status', 'active')
          .eq('helps_friend_recommendations', true),
    client.from('spores').select('work_id').eq('to_user', userId),
    client.from('reco_events').select('work_id').eq('event', 'dismissed').eq('surface', 'micelio'),
  ]);
  if (!own || !friendReadings || !friendCopies || helping.error || spores.error || dismissed.error) return null;

  const statusOk = <T extends { status: string }>(rows: T[]) =>
    rows.flatMap((row) => (isOneOf(readingStatuses, row.status) ? [{ ...row, status: row.status }] : []));
  const recommendations = socialRecommendations({
    userId,
    ownReadings: statusOk(own),
    friendReadings: statusOk(friendReadings),
    friendCopies,
    helpingFriends: new Set((helping.data ?? []).map((row) => row.id)),
    excludedWorks: [...(spores.data ?? []), ...(dismissed.data ?? [])].map((row) => row.work_id),
  });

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
    friendCount: friendIds.length,
    ratedCount: own.filter((reading) => reading.rating_quarter !== null).length,
  };
}
