import {
  type FriendWish,
  type ShareableVisibility,
  type TanaWork,
  type WishInput,
  type WishIssue,
  giftIdeas,
  isShareableVisibility,
  validateWish,
} from '@libresca/domain';

import type { LibrescaClient } from './client';
import { readAll, readTanaWorks } from './tana';

/** The caller's wish for a book: "Lo vorrei". */
export interface Wish {
  id: string;
  work_id: string;
  note: string | null;
  priority: number;
  visibility: ShareableVisibility;
  created_at: string;
}

/** The caller's wish for a work, `null` when there is none or it cannot be read. */
export async function getOwnWish(client: LibrescaClient, workId: string): Promise<Wish | null> {
  const { data, error } = await client
    .from('wishes')
    .select('id, work_id, note, priority, visibility, created_at')
    .eq('work_id', workId)
    .maybeSingle();
  if (error || !data || !isShareableVisibility(data.visibility)) return null;
  return { ...data, visibility: data.visibility };
}

export type WishResult = { ok: true } | { ok: false; issue: WishIssue | 'failed' };

/** "Lo vorrei", or a change to the note, "ci tiene molto" or who sees it. RLS keeps it the caller's. */
export async function saveWish(client: LibrescaClient, workId: string, input: WishInput): Promise<WishResult> {
  const checked = validateWish(input);
  if (!checked.ok) return checked;
  const { error } = await client
    .from('wishes')
    .upsert({ work_id: workId, ...checked.value }, { onConflict: 'user_id,work_id' })
    .select('id')
    .single();
  return error ? { ok: false, issue: 'failed' } : { ok: true };
}

/** Takes a book off the wishes. Returns whether there was one. */
export async function deleteWish(client: LibrescaClient, workId: string): Promise<boolean> {
  const { data, error } = await client.from('wishes').delete().eq('work_id', workId).select('id');
  return !error && (data?.length ?? 0) > 0;
}

/** A friend's wish with its book. */
export type FriendWishWithWork = FriendWish & { work: TanaWork };

/** A friend's wishes that they show to friends, with their books. `null` on failure. */
export async function listFriendWishes(client: LibrescaClient, friendId: string): Promise<FriendWishWithWork[] | null> {
  const wishes = await readAll((from, to) =>
    client.rpc('friend_wishes').eq('user_id', friendId).order('id').range(from, to),
  );
  if (!wishes) return null;
  const works = await readTanaWorks(
    client,
    wishes.map((wish) => wish.work_id),
  );
  if (!works) return null;
  return wishes
    .flatMap((wish) => {
      const work = works.get(wish.work_id);
      return work ? [{ ...wish, note: wish.note ?? null, work }] : [];
    })
    .sort((a, b) => b.priority - a.priority || b.created_at.localeCompare(a.created_at));
}

/**
 * "Un regalo per Sara": her wishes without the books she owns or has read, among those she
 * shows to friends. `null` on failure.
 */
async function readGiftIdeas(client: LibrescaClient, friendId: string): Promise<FriendWishWithWork[] | null> {
  const [wishes, copies, readings] = await Promise.all([
    listFriendWishes(client, friendId),
    readAll((from, to) =>
      client.rpc('friend_copies').select('id, owner_id, work_id').eq('owner_id', friendId).order('id').range(from, to),
    ),
    readAll((from, to) =>
      client
        .rpc('friend_readings')
        .select('id, user_id, work_id, status')
        .eq('user_id', friendId)
        .eq('status', 'read')
        .order('id')
        .range(from, to),
    ),
  ]);
  if (!wishes || !copies || !readings) return null;
  return giftIdeas(friendId, wishes, copies, readings);
}

/**
 * "Un regalo per Sara": her name and the gift ideas. `not_friends` when the two are not
 * friends or her account is not active, so the page can answer "not found" without why.
 */
export async function listGiftIdeas(
  client: LibrescaClient,
  userId: string,
  friendId: string,
): Promise<{ name: string; ideas: FriendWishWithWork[] } | 'not_friends' | 'failed'> {
  const [low, high] = userId < friendId ? [userId, friendId] : [friendId, userId];
  const [friendship, profile] = await Promise.all([
    client.from('friendships').select('status').eq('user_low', low).eq('user_high', high).maybeSingle(),
    client.from('profiles').select('display_name, status').eq('id', friendId).maybeSingle(),
  ]);
  if (friendship.error || profile.error) return 'failed';
  if (friendship.data?.status !== 'accepted' || profile.data?.status !== 'active') return 'not_friends';
  const ideas = await readGiftIdeas(client, friendId);
  return ideas ? { name: profile.data.display_name, ideas } : 'failed';
}
