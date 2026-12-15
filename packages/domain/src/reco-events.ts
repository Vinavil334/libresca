/**
 * The interaction log for the Micelio (F2.9; RECOMMENDER.md). Readings and spores log their
 * own steps in the database; the app logs what a person is shown and what they open, and
 * from where. A link carries its surface as `?from=`, so the book page knows it.
 */

export const recoSurfaces = ['micelio', 'spore', 'bosco_feed', 'bosco_book', 'friend_tana', 'gifts', 'search'] as const;
export type RecoSurface = (typeof recoSurfaces)[number];

/** The events the app may log; the others come from the database. */
export const appRecoEvents = ['shown', 'opened'] as const;
export type AppRecoEvent = (typeof appRecoEvents)[number];

export interface RecoEventInput {
  workId: string;
  event: AppRecoEvent;
  surface: RecoSurface;
  /** The Micelio level that produced what was shown, such as `m0-social-1`. */
  modelVersion?: string;
}

/** The surface named by a `from` parameter, `null` for anything else. */
export function parseRecoSurface(value: unknown): RecoSurface | null {
  return typeof value === 'string' && (recoSurfaces as readonly string[]).includes(value)
    ? (value as RecoSurface)
    : null;
}

/** The book page, opened from a surface. */
export function bookHref(workId: string, from?: RecoSurface): string {
  return from ? `/books/${workId}?from=${from}` : `/books/${workId}`;
}
