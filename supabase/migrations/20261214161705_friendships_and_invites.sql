-- The Bosco, first slice (F2.1): friendships, friend requests and invites.
-- Decisions in docs/design/SCHERMATE_BOSCO.md: an invite is for one person and lasts
-- 7 days; whoever joins with it is activated and becomes the inviter's friend at once.
-- "Non ora" declines a request without telling anyone.
--
-- Nobody writes these tables directly: every change goes through the functions below,
-- which check the account status and both sides of the pair.

create type public.friendship_status as enum ('pending', 'accepted');

-- One row per pair, whoever asked: user_low < user_high (DATA_MODEL.md).
create table public.friendships (
  user_low uuid not null references public.profiles (id) on delete cascade,
  user_high uuid not null references public.profiles (id) on delete cascade,
  status public.friendship_status not null default 'pending',
  requested_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_low, user_high),
  constraint friendships_ordered check (user_low < user_high),
  constraint friendships_requested_by_member check (requested_by in (user_low, user_high))
);

create index friendships_user_high_idx on public.friendships (user_high);

create trigger friendships_set_updated_at
before update on public.friendships
for each row execute function private.set_updated_at();

alter table public.friendships enable row level security;
revoke all on table public.friendships from anon, authenticated;
grant select on table public.friendships to authenticated;

create policy "friendships are readable by both people"
on public.friendships for select
to authenticated
using (
  ((select auth.uid()) in (user_low, user_high))
  and (select private.is_active())
);

-- True when the two accounts are accepted friends. Used by the policies of F2.
create function private.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.user_low = least(a, b) and f.user_high = greatest(a, b) and f.status = 'accepted'
  );
$$;

revoke all on function private.are_friends(uuid, uuid) from public, anon;
grant execute on function private.are_friends(uuid, uuid) to authenticated;

-- True when the two accounts share a friendship row, accepted or pending: who asks you
-- to be friends can be seen, so you know who is knocking.
create function private.are_linked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.user_low = least(a, b) and f.user_high = greatest(a, b)
  );
$$;

revoke all on function private.are_linked(uuid, uuid) from public, anon;
grant execute on function private.are_linked(uuid, uuid) to authenticated;

-- Friends, and people with a pending request either way, read each other's profile.
create policy "profiles are readable by friends and pending requests"
on public.profiles for select
to authenticated
using (
  (select private.is_active())
  and status = 'active'
  and private.are_linked((select auth.uid()), id)
);

-- Invites -----------------------------------------------------------------------

create table public.invites (
  code text primary key check (code ~ '^[A-Za-z0-9_-]{16,64}$'),
  created_by uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  -- Who joined with it. When that account is deleted the invite stays used.
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  constraint invites_used_with_date check (used_by is null or used_at is not null)
);

create index invites_created_by_idx on public.invites (created_by);

alter table public.invites enable row level security;
revoke all on table public.invites from anon, authenticated;
grant select, delete on table public.invites to authenticated;

create policy "invites are readable by their creator"
on public.invites for select
to authenticated
using (created_by = (select auth.uid()) and (select private.is_active()));

-- An unused invite can be withdrawn.
create policy "unused invites are removable by their creator"
on public.invites for delete
to authenticated
using (created_by = (select auth.uid()) and used_at is null and (select private.is_active()));

-- At most this many open invites per account: an invite is for one person.
create function private.max_open_invites()
returns integer
language sql
immutable
set search_path = ''
as $$ select 20 $$;

-- Creates an invite for the caller and returns it.
create function public.create_invite()
returns public.invites
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  invite public.invites;
begin
  if caller is null or not private.is_active() then
    raise exception 'Only an active account can invite' using errcode = '42501';
  end if;
  if (
    select count(*) from public.invites i
    where i.created_by = caller and i.used_at is null and i.expires_at > now()
  ) >= private.max_open_invites() then
    raise exception 'Too many open invites' using errcode = '54000';
  end if;

  insert into public.invites (code, created_by)
  values (
    -- 18 random bytes, URL-safe base64: 24 characters, never guessed.
    translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_'),
    caller
  )
  returning * into invite;
  return invite;
end;
$$;

revoke all on function public.create_invite() from public, anon;
grant execute on function public.create_invite() to authenticated;

-- What the invite page shows before signing in: who invites and until when.
-- `state`: valid, used, expired or unknown. Only the inviter's display name leaves the
-- database, and only to whoever holds the code.
create function public.invite_preview(invite_code text)
returns table (state text, inviter_name text, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case
      when i.code is null or p.status <> 'active' then 'unknown'
      when i.used_at is not null then 'used'
      when i.expires_at <= now() then 'expired'
      else 'valid'
    end,
    case when i.code is not null and p.status = 'active' then p.display_name end,
    case when i.code is not null and p.status = 'active' then i.expires_at end
  from (select 1) as one
  left join public.invites i on i.code = invite_code
  left join public.profiles p on p.id = i.created_by;
$$;

revoke all on function public.invite_preview(text) from public;
grant execute on function public.invite_preview(text) to anon, authenticated;

-- Joins with an invite: the caller's account becomes active (unless suspended) and the
-- caller and the inviter become friends. Returns the outcome instead of failing, so the
-- page can explain it: redeemed, already_friends, own, used, expired, unknown, suspended.
create function public.redeem_invite(invite_code text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  caller_status public.profile_status;
  invite public.invites;
  inviter_status public.profile_status;
begin
  if caller is null then
    raise exception 'Sign in to use an invite' using errcode = '42501';
  end if;

  select * into invite from public.invites i where i.code = invite_code for update;
  select p.status into inviter_status from public.profiles p where p.id = invite.created_by;
  if invite.code is null or inviter_status is distinct from 'active' then
    return 'unknown';
  end if;
  if invite.created_by = caller then
    return 'own';
  end if;
  if invite.used_at is not null then
    return case when invite.used_by = caller then 'already_friends' else 'used' end;
  end if;
  if invite.expires_at <= now() then
    return 'expired';
  end if;

  select p.status into caller_status from public.profiles p where p.id = caller;
  if caller_status = 'suspended' then
    return 'suspended';
  end if;

  update public.invites set used_by = caller, used_at = now() where code = invite.code;
  update public.profiles set status = 'active' where id = caller and status = 'pending';

  insert into public.friendships (user_low, user_high, status, requested_by)
  values (least(caller, invite.created_by), greatest(caller, invite.created_by), 'accepted', invite.created_by)
  on conflict (user_low, user_high) do update set status = 'accepted';

  return 'redeemed';
end;
$$;

revoke all on function public.redeem_invite(text) from public, anon;
grant execute on function public.redeem_invite(text) to authenticated;

-- Friend requests ---------------------------------------------------------------

-- Asks someone already in the app to be friends. If they had asked the caller first,
-- the two become friends at once. Returns `requested`, `accepted` or `already_friends`.
create function public.request_friendship(target uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  existing public.friendships;
begin
  if caller is null or not private.is_active() then
    raise exception 'Only an active account can ask' using errcode = '42501';
  end if;
  if target is null or target = caller
     or not exists (select 1 from public.profiles p where p.id = target and p.status = 'active') then
    raise exception 'No such account' using errcode = 'P0002';
  end if;

  select * into existing from public.friendships f
  where f.user_low = least(caller, target) and f.user_high = greatest(caller, target)
  for update;

  if existing.user_low is null then
    insert into public.friendships (user_low, user_high, status, requested_by)
    values (least(caller, target), greatest(caller, target), 'pending', caller);
    return 'requested';
  end if;
  if existing.status = 'accepted' then
    return 'already_friends';
  end if;
  if existing.requested_by = target then
    update public.friendships set status = 'accepted'
    where user_low = existing.user_low and user_high = existing.user_high;
    return 'accepted';
  end if;
  return 'requested';
end;
$$;

revoke all on function public.request_friendship(uuid) from public, anon;
grant execute on function public.request_friendship(uuid) to authenticated;

-- Answers a request someone made to the caller: accept, or "Non ora", which removes it
-- without telling anyone. Returns whether there was such a request.
create function public.answer_friendship(requester uuid, accept boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or not private.is_active() then
    raise exception 'Only an active account can answer' using errcode = '42501';
  end if;

  if accept then
    update public.friendships set status = 'accepted'
    where user_low = least(caller, requester) and user_high = greatest(caller, requester)
      and status = 'pending' and requested_by = requester;
  else
    delete from public.friendships
    where user_low = least(caller, requester) and user_high = greatest(caller, requester)
      and status = 'pending' and requested_by = requester;
  end if;
  return found;
end;
$$;

revoke all on function public.answer_friendship(uuid, boolean) from public, anon;
grant execute on function public.answer_friendship(uuid, boolean) to authenticated;

-- Ends a friendship, or withdraws a request the caller made. Returns whether a row went.
create function public.remove_friendship(other uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or not private.is_active() then
    raise exception 'Only an active account can do this' using errcode = '42501';
  end if;

  delete from public.friendships
  where user_low = least(caller, other) and user_high = greatest(caller, other)
    and (status = 'accepted' or requested_by = caller);
  return found;
end;
$$;

revoke all on function public.remove_friendship(uuid) from public, anon;
grant execute on function public.remove_friendship(uuid) to authenticated;

-- "Cerca qualcuno": active accounts by @handle or name, without accents. Only what a
-- request needs leaves the database: id, handle, display name and the relation to the
-- caller (`friend`, `requested`, `asks_you` or `none`). Never the caller.
create function public.search_profiles(query text, max_results integer default 20)
returns table (id uuid, handle text, display_name text, relation text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  needle text := private.search_text(trim(both from ltrim(trim(coalesce(query, '')), '@')));
begin
  if caller is null or not private.is_active() then
    raise exception 'Only an active account can search' using errcode = '42501';
  end if;
  if char_length(needle) < 2 then
    return;
  end if;

  return query
  select
    p.id,
    p.handle,
    p.display_name,
    case
      when f.status = 'accepted' then 'friend'
      when f.requested_by = caller then 'requested'
      when f.requested_by = p.id then 'asks_you'
      else 'none'
    end
  from public.profiles p
  left join public.friendships f
    on f.user_low = least(caller, p.id) and f.user_high = greatest(caller, p.id)
  where p.status = 'active'
    and p.id <> caller
    and (
      p.handle like replace(replace(needle, '%', ''), '_', '\_') || '%'
      or private.search_text(p.display_name) like '%' || replace(replace(needle, '%', ''), '_', '\_') || '%'
    )
  order by (p.handle = needle) desc nulls last, p.display_name, p.id
  limit least(greatest(coalesce(max_results, 20), 1), 50);
end;
$$;

revoke all on function public.search_profiles(text, integer) from public, anon;
grant execute on function public.search_profiles(text, integer) to authenticated;
