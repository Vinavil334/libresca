import {
  type NotificationKind,
  type ReadingStatus,
  isOneOf,
  notificationKinds,
  readingStatuses,
} from '@libresca/domain';

import type { LibrescaClient } from './client';
import type { Database } from './database.types';

type NotificationListRow = Database['public']['Functions']['list_notifications']['Returns'][number];

/** A lucciola with who and what it speaks of. */
export type Notification = Omit<
  NotificationListRow,
  | 'kind'
  | 'actor_id'
  | 'actor_name'
  | 'work_id'
  | 'work_title'
  | 'loan_id'
  | 'borrower_name'
  | 'lent_on'
  | 'spore_id'
  | 'seen_at'
> & {
  kind: NotificationKind;
  actor_id: string | null;
  actor_name: string | null;
  work_id: string | null;
  work_title: string | null;
  loan_id: string | null;
  borrower_name: string | null;
  lent_on: string | null;
  spore_id: string | null;
  seen_at: string | null;
};

/** The caller's lucciole, newest first. Loans just turned "con calma" get theirs first. `null` on failure. */
export async function listNotifications(client: LibrescaClient): Promise<Notification[] | null> {
  const { data, error } = await client.rpc('list_notifications');
  if (error || !data) return null;
  return data.flatMap((row) =>
    isOneOf(notificationKinds, row.kind)
      ? [
          {
            ...row,
            kind: row.kind,
            actor_id: row.actor_id ?? null,
            actor_name: row.actor_name ?? null,
            work_id: row.work_id ?? null,
            work_title: row.work_title ?? null,
            loan_id: row.loan_id ?? null,
            borrower_name: row.borrower_name ?? null,
            lent_on: row.lent_on ?? null,
            spore_id: row.spore_id ?? null,
            seen_at: row.seen_at ?? null,
          },
        ]
      : [],
  );
}

/** "Segna come viste". Returns whether it worked. */
export async function markNotificationsSeen(client: LibrescaClient): Promise<boolean> {
  const { error } = await client.rpc('mark_notifications_seen');
  return !error;
}

/** How many lucciole are new; 0 when it cannot tell. */
export async function countNewNotifications(client: LibrescaClient): Promise<number> {
  const { data, error } = await client.rpc('count_new_notifications');
  return error || typeof data !== 'number' ? 0 : data;
}

/** One step of a friend's reading, for "Cosa succede nel Bosco". */
export interface FeedItem {
  readingId: string;
  userId: string;
  userName: string;
  workId: string;
  title: string;
  status: Exclude<ReadingStatus, 'abandoned'>;
  ratingQuarter: number | null;
  happenedAt: string;
}

/** What friends did with their books lately, as far as they show it. `null` on failure. */
export async function listBoscoFeed(client: LibrescaClient): Promise<FeedItem[] | null> {
  const { data, error } = await client.rpc('bosco_feed');
  if (error || !data) return null;
  return data.flatMap((row) =>
    isOneOf(readingStatuses, row.status) && row.status !== 'abandoned'
      ? [
          {
            readingId: row.reading_id,
            userId: row.user_id,
            userName: row.user_name,
            workId: row.work_id,
            title: row.work_title,
            status: row.status,
            ratingQuarter: row.rating_quarter ?? null,
            happenedAt: row.happened_at,
          },
        ]
      : [],
  );
}
