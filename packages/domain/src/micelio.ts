import type { ReadingStatus } from './readings';

/**
 * The Micelio, level M0 (RECOMMENDER.md, F3.1): social recommendations without ML. Books
 * friends loved, weighed by how generous each reader is and by how close their taste is to
 * the user's, plus what a friend can lend. Every recommendation carries its reasons as data;
 * the UI writes the words. The rows come only from what friends already show, and only from
 * friends who let their books help (`helps_friend_recommendations`).
 */

/** Written on every logged event, to compare the levels later. */
export const micelioModelVersion = 'm0-social-1';

/** Ratings are in quarters of a mushroom, 1 to 20. */
const priorMean = 14;
/** How many made-up ratings at `priorMean` the overall mean starts from. */
const meanPrior = 5;
/** How many ratings a reader needs before their generosity counts in full. */
const readerPrior = 5;
/** How many books in common two readers need before their affinity counts in full. */
const affinityPrior = 3;
/** Pulls a book's predicted residual toward zero when few friends rated it. */
const bookPrior = 1;
/** "Loved": at least three mushrooms and a half, and above the reader's own habit. */
const lovedFrom = 14;
/** From this affinity on, the reason says "ha gusti simili ai tuoi". */
const similarFrom = 0.3;
/** Small nudges, in quarters, for a book one can borrow now or already has in the Dispensa. */
const availableBonus = 0.5;
const pantryBonus = 0.5;

export interface MicelioReading {
  user_id: string;
  work_id: string;
  status: ReadingStatus;
  rating_quarter: number | null;
}

export interface MicelioCopy {
  owner_id: string;
  work_id: string;
  is_lendable: boolean;
  on_loan: boolean;
}

export type MicelioReason =
  | { type: 'friend_loved'; friend_id: string; rating_quarter: number; similar_taste: boolean }
  | { type: 'friends_loved'; count: number }
  | { type: 'available_from'; friend_id: string }
  | { type: 'in_pantry' };

export interface Recommendation {
  workId: string;
  score: number;
  reasons: MicelioReason[];
}

export interface MicelioInput {
  userId: string;
  ownReadings: readonly Omit<MicelioReading, 'user_id'>[];
  friendReadings: readonly MicelioReading[];
  friendCopies: readonly MicelioCopy[];
  /** Friends who let their books help the Micelio; everybody else is left out entirely. */
  helpingFriends: ReadonlySet<string>;
  /** Works shown elsewhere or turned down, such as the spores received. */
  excludedWorks?: Iterable<string>;
  limit?: number;
}

/** Statuses that take a book out of the recommendations: it is read, being read, or set aside. */
const doneStatuses: ReadonlySet<ReadingStatus> = new Set(['read', 'reading', 'abandoned']);

/** Each person's ratings by work, the mean of their rereads. */
function ratingsByPerson(readings: readonly MicelioReading[]): Map<string, Map<string, number>> {
  const sums = new Map<string, Map<string, [number, number]>>();
  for (const { user_id, work_id, rating_quarter } of readings) {
    if (rating_quarter === null) continue;
    const works = sums.get(user_id) ?? new Map<string, [number, number]>();
    const [sum, count] = works.get(work_id) ?? [0, 0];
    works.set(work_id, [sum + rating_quarter, count + 1]);
    sums.set(user_id, works);
  }
  return new Map(
    [...sums].map(([person, works]) => [
      person,
      new Map([...works].map(([work, [sum, count]]) => [work, sum / count])),
    ]),
  );
}

/**
 * Residual ratings: what is left of each rating once the overall mean and the reader's
 * generosity are taken out, both shrunk toward the prior so a few ratings move them little.
 */
export function residualRatings(readings: readonly MicelioReading[]): Map<string, Map<string, number>> {
  const ratings = ratingsByPerson(readings);
  const all = [...ratings.values()].flatMap((works) => [...works.values()]);
  const mean = (all.reduce((sum, r) => sum + r, 0) + priorMean * meanPrior) / (all.length + meanPrior);
  const residuals = new Map<string, Map<string, number>>();
  for (const [person, works] of ratings) {
    const values = [...works.values()];
    const bias = values.reduce((sum, r) => sum + (r - mean), 0) / (values.length + readerPrior);
    residuals.set(person, new Map([...works].map(([work, r]) => [work, r - mean - bias])));
  }
  return residuals;
}

/**
 * How close two readers' tastes are, from -1 to 1: the cosine of their residuals on the
 * books both rated, shrunk toward zero when those books are few.
 */
export function tasteAffinity(a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  let common = 0;
  for (const [work, ea] of a) {
    const eb = b.get(work);
    if (eb === undefined) continue;
    common += 1;
    dot += ea * eb;
    normA += ea * ea;
    normB += eb * eb;
  }
  if (common === 0 || normA === 0 || normB === 0) return 0;
  return (dot / Math.sqrt(normA * normB)) * (common / (common + affinityPrior));
}

/**
 * The M0 recommendations, best first. A book enters only when a friend loved it, so every
 * recommendation has at least that reason; at most three reasons each.
 */
export function socialRecommendations(input: MicelioInput): Recommendation[] {
  const { userId, helpingFriends } = input;
  const friendReadings = input.friendReadings.filter((r) => r.user_id !== userId && helpingFriends.has(r.user_id));
  const ownReadings = input.ownReadings.map((r) => ({ ...r, user_id: userId }));
  const residuals = residualRatings([...ownReadings, ...friendReadings]);
  const own = residuals.get(userId) ?? new Map<string, number>();
  const ratings = ratingsByPerson(friendReadings);

  const excluded = new Set(input.excludedWorks);
  const ownStatus = new Map<string, Set<ReadingStatus>>();
  for (const { work_id, status } of ownReadings) {
    ownStatus.set(work_id, (ownStatus.get(work_id) ?? new Set()).add(status));
  }
  const isDone = (work: string) => [...(ownStatus.get(work) ?? [])].some((status) => doneStatuses.has(status));

  const affinity = new Map<string, number>();
  for (const [person, works] of residuals) if (person !== userId) affinity.set(person, tasteAffinity(own, works));

  const lenders = new Map<string, string[]>();
  for (const copy of input.friendCopies) {
    if (!copy.is_lendable || copy.on_loan || !helpingFriends.has(copy.owner_id) || copy.owner_id === userId) continue;
    lenders.set(copy.work_id, [...(lenders.get(copy.work_id) ?? []), copy.owner_id]);
  }

  // Per work, every helping friend's residual and rating.
  const byWork = new Map<string, { friend: string; residual: number; rating: number }[]>();
  for (const [friend, works] of ratings) {
    for (const [work, rating] of works) {
      const residual = residuals.get(friend)?.get(work) ?? 0;
      byWork.set(work, [...(byWork.get(work) ?? []), { friend, residual, rating }]);
    }
  }

  const recommendations: Recommendation[] = [];
  for (const [work, raters] of byWork) {
    if (excluded.has(work) || isDone(work)) continue;
    const weight = (friend: string) => 1 + (affinity.get(friend) ?? 0);
    const lovers = raters
      .filter((r) => r.rating >= lovedFrom && r.residual > 0)
      .sort(
        (a, b) =>
          weight(b.friend) * b.residual - weight(a.friend) * a.residual ||
          b.rating - a.rating ||
          a.friend.localeCompare(b.friend),
      );
    const best = lovers[0];
    if (!best) continue;

    const totalWeight = raters.reduce((sum, r) => sum + weight(r.friend), 0);
    const predicted = raters.reduce((sum, r) => sum + weight(r.friend) * r.residual, 0) / (totalWeight + bookPrior);
    const workLenders = lenders.get(work) ?? [];
    const inPantry = ownStatus.get(work)?.has('want') ?? false;
    const score = predicted + (workLenders.length > 0 ? availableBonus : 0) + (inPantry ? pantryBonus : 0);

    const reasons: MicelioReason[] = [
      {
        type: 'friend_loved',
        friend_id: best.friend,
        rating_quarter: best.rating,
        similar_taste: (affinity.get(best.friend) ?? 0) >= similarFrom,
      },
    ];
    if (lovers.length > 1) reasons.push({ type: 'friends_loved', count: lovers.length - 1 });
    const lender = workLenders.includes(best.friend) ? best.friend : [...workLenders].sort()[0];
    if (lender) reasons.push({ type: 'available_from', friend_id: lender });
    if (inPantry && reasons.length < 3) reasons.push({ type: 'in_pantry' });

    recommendations.push({ workId: work, score: Math.round(score * 1000) / 1000, reasons: reasons.slice(0, 3) });
  }

  return recommendations
    .sort((a, b) => b.score - a.score || a.workId.localeCompare(b.workId))
    .slice(0, input.limit ?? 20);
}

/** A row of `reco_candidates`, as the nightly job wrote it. */
export interface StoredCandidate {
  work_id: string;
  score: number;
  reasons: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The reasons of a stored candidate that the app understands; anything else is dropped. */
export function parseMicelioReasons(value: unknown): MicelioReason[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): MicelioReason[] => {
    if (!isRecord(item)) return [];
    switch (item.type) {
      case 'friend_loved':
        return typeof item.friend_id === 'string' && typeof item.rating_quarter === 'number'
          ? [
              {
                type: 'friend_loved',
                friend_id: item.friend_id,
                rating_quarter: item.rating_quarter,
                similar_taste: item.similar_taste === true,
              },
            ]
          : [];
      case 'friends_loved':
        return typeof item.count === 'number' && item.count > 0 ? [{ type: 'friends_loved', count: item.count }] : [];
      case 'available_from':
        return typeof item.friend_id === 'string' ? [{ type: 'available_from', friend_id: item.friend_id }] : [];
      case 'in_pantry':
        return [{ type: 'in_pantry' }];
      default:
        return [];
    }
  });
}

/**
 * The nightly candidates, checked against today: a book read, started or set aside since
 * the night, a spore received or a dismissal leave the list; a reason that names someone
 * who is no longer a friend is dropped, and without "friend_loved" the book goes too, since
 * every recommendation needs a reason the user can see.
 */
export function freshCandidates(
  rows: readonly StoredCandidate[],
  {
    ownReadings,
    friendIds,
    excludedWorks = [],
  }: {
    ownReadings: readonly Pick<MicelioReading, 'work_id' | 'status'>[];
    friendIds: ReadonlySet<string>;
    excludedWorks?: Iterable<string>;
  },
): Recommendation[] {
  const excluded = new Set(excludedWorks);
  for (const reading of ownReadings) if (doneStatuses.has(reading.status)) excluded.add(reading.work_id);
  return rows
    .flatMap((row): Recommendation[] => {
      if (excluded.has(row.work_id)) return [];
      const reasons = parseMicelioReasons(row.reasons).filter(
        (reason) => !('friend_id' in reason) || friendIds.has(reason.friend_id),
      );
      if (!reasons.some((reason) => reason.type === 'friend_loved')) return [];
      return [{ workId: row.work_id, score: row.score, reasons: reasons.slice(0, 3) }];
    })
    .sort((a, b) => b.score - a.score || a.workId.localeCompare(b.workId));
}
