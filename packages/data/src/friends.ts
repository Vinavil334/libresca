import {
  type FriendRelation,
  type HandleIssue,
  type InviteState,
  type RedeemOutcome,
  friendRelations,
  inviteStates,
  isOneOf,
  redeemOutcomes,
  validateHandle,
  viewFriendship,
} from '@libresca/domain';

import type { LibrescaClient } from './client';
import type { Tables } from './database.types';

export type Invite = Tables<'invites'>;

/** Someone in the Bosco, as the Amici page shows them. */
export interface FriendProfile {
  id: string;
  handle: string | null;
  display_name: string;
}

export interface OwnFriends {
  friends: FriendProfile[];
  /** "Chi bussa": requests made to the caller, oldest first. */
  incoming: FriendProfile[];
  /** Requests the caller made that wait for an answer. */
  outgoing: FriendProfile[];
}

/**
 * The caller's friends and pending requests either way, by name. RLS returns only rows
 * the caller is part of, and the profiles of the people on the other side.
 * `null` when a query fails.
 */
export async function listOwnFriends(client: LibrescaClient, userId: string): Promise<OwnFriends | null> {
  const { data: rows, error } = await client
    .from('friendships')
    .select('user_low, user_high, status, requested_by, created_at')
    .order('created_at');
  if (error || !rows) return null;

  const views = rows.map((row) => viewFriendship(row, userId));
  const ids = [...new Set(views.map((view) => view.other))];
  let profiles: FriendProfile[] = [];
  if (ids.length > 0) {
    const result = await client.from('profiles').select('id, handle, display_name').in('id', ids);
    if (result.error || !result.data) return null;
    profiles = result.data;
  }
  const byId = new Map(profiles.map((profile) => [profile.id, profile]));
  const pick = (kind: 'friend' | 'incoming' | 'outgoing') =>
    views.flatMap((view) => {
      const profile = view.kind === kind ? byId.get(view.other) : undefined;
      return profile ? [profile] : [];
    });

  const byName = (a: FriendProfile, b: FriendProfile) => a.display_name.localeCompare(b.display_name, 'it');
  return { friends: pick('friend').sort(byName), incoming: pick('incoming'), outgoing: pick('outgoing').sort(byName) };
}

export interface FoundProfile extends FriendProfile {
  relation: FriendRelation;
}

/** "Cerca qualcuno": active accounts by @handle or name. Empty when the query is too short or fails. */
export async function searchProfiles(client: LibrescaClient, query: string): Promise<FoundProfile[]> {
  const { data, error } = await client.rpc('search_profiles', { query: query.slice(0, 80) });
  if (error || !data) return [];
  return data.flatMap((row) =>
    isOneOf(friendRelations, row.relation)
      ? [{ id: row.id, handle: row.handle, display_name: row.display_name, relation: row.relation }]
      : [],
  );
}

export type FriendRequestResult = 'requested' | 'accepted' | 'already_friends' | 'not_found' | 'failed';

/** Asks someone to be friends; if they had asked first, the two become friends at once. */
export async function requestFriendship(client: LibrescaClient, target: string): Promise<FriendRequestResult> {
  const { data, error } = await client.rpc('request_friendship', { target });
  if (error) return error.code === 'P0002' ? 'not_found' : 'failed';
  return data === 'requested' || data === 'accepted' || data === 'already_friends' ? data : 'failed';
}

/** Accepts a request, or "Non ora", which removes it silently. Returns whether there was one. */
export async function answerFriendship(client: LibrescaClient, requester: string, accept: boolean): Promise<boolean> {
  const { data, error } = await client.rpc('answer_friendship', { requester, accept });
  return !error && data === true;
}

/** Ends a friendship, or withdraws a request the caller made. */
export async function removeFriendship(client: LibrescaClient, other: string): Promise<boolean> {
  const { data, error } = await client.rpc('remove_friendship', { other });
  return !error && data === true;
}

/** The caller's invites still open (unused, not expired), newest first. `null` when the query fails. */
export async function listOpenInvites(client: LibrescaClient, now = new Date()): Promise<Invite[] | null> {
  const { data, error } = await client
    .from('invites')
    .select('*')
    .is('used_at', null)
    .gt('expires_at', now.toISOString())
    .order('created_at', { ascending: false });
  return error || !data ? null : data;
}

export type CreateInviteResult = { ok: true; invite: Invite } | { ok: false; reason: 'too_many' | 'failed' };

export async function createInvite(client: LibrescaClient): Promise<CreateInviteResult> {
  const { data, error } = await client.rpc('create_invite');
  if (error || !data) return { ok: false, reason: error?.code === '54000' ? 'too_many' : 'failed' };
  return { ok: true, invite: data };
}

/** Withdraws one of the caller's unused invites. */
export async function deleteInvite(client: LibrescaClient, code: string): Promise<boolean> {
  const { data, error } = await client.from('invites').delete().eq('code', code).select('code');
  return !error && (data?.length ?? 0) > 0;
}

export interface InvitePreview {
  state: InviteState;
  inviterName: string | null;
  expiresAt: string | null;
}

/** What the invite page shows, also before signing in. `null` when the query fails. */
export async function getInvitePreview(client: LibrescaClient, code: string): Promise<InvitePreview | null> {
  const { data, error } = await client.rpc('invite_preview', { invite_code: code });
  const row = data?.[0];
  if (error || !row || !isOneOf(inviteStates, row.state)) return null;
  return { state: row.state, inviterName: row.inviter_name, expiresAt: row.expires_at };
}

/** Joins with an invite. `failed` when the call itself fails. */
export async function redeemInvite(client: LibrescaClient, code: string): Promise<RedeemOutcome | 'failed'> {
  const { data, error } = await client.rpc('redeem_invite', { invite_code: code });
  return !error && isOneOf(redeemOutcomes, data) ? data : 'failed';
}

export type HandleResult = { ok: true; handle: string } | { ok: false; reason: HandleIssue | 'taken' | 'failed' };

/** Sets the caller's @handle, after `validateHandle`. */
export async function setOwnHandle(client: LibrescaClient, userId: string, input: string): Promise<HandleResult> {
  const validation = validateHandle(input);
  if (!validation.ok) return { ok: false, reason: validation.issue };
  const { error } = await client.from('profiles').update({ handle: validation.handle }).eq('id', userId);
  if (error) return { ok: false, reason: error.code === '23505' ? 'taken' : 'failed' };
  return { ok: true, handle: validation.handle };
}
