-- Who sees what (F2.2; SCHERMATE_BOSCO.md, "Tu e la privacy").
--
-- Every copy and reading is either for friends ('friends') or for the owner alone
-- ('private'); 'public' waits for the opening to the public. A person picks the default
-- for new books on the "Tu" page, and whether their books help the friends' Micelio.
--
-- The policies of copies and readings stay owner-only, so every query of the app about
-- one's own Tana keeps returning one's own rows. Friends read through two functions,
-- friend_copies() and friend_readings(), which return only what the rules allow:
-- 'friends' rows of accepted friends, both accounts active, and never the notes of a
-- copy, which stay private whatever its visibility.

alter table public.profiles
  add column default_visibility public.visibility not null default 'friends'
    constraint profiles_default_visibility_not_public check (default_visibility <> 'public'),
  add column helps_friend_recommendations boolean not null default true;

grant update (default_visibility, helps_friend_recommendations) on table public.profiles to authenticated;

comment on column public.profiles.default_visibility is 'Visibility of the copies and readings the person adds from now on.';
comment on column public.profiles.helps_friend_recommendations is
  'Whether the person''s friends-visible books may feed the recommendations of their friends (RECOMMENDER.md).';

-- The visibility a new copy or reading gets when none is given: the caller's default.
create function private.default_visibility()
returns public.visibility
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.default_visibility from public.profiles p where p.id = (select auth.uid())),
    'friends'::public.visibility
  );
$$;

revoke all on function private.default_visibility() from public, anon;
grant execute on function private.default_visibility() to authenticated;

alter table public.copies alter column visibility set default private.default_visibility();
alter table public.readings alter column visibility set default private.default_visibility();

-- "Con «Solo tu» nessuno può chiedertela in prestito."
update public.copies set is_lendable = false where visibility = 'private' and is_lendable;
alter table public.copies
  add constraint copies_private_not_lendable check (visibility <> 'private' or not is_lendable);

-- Choosing "Solo tu" turns lending off instead of failing, for every client: the column
-- default of is_lendable is true, so a private copy written without it would be refused.
create function private.copies_private_not_lendable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.visibility = 'private' then
    new.is_lendable := false;
  end if;
  return new;
end;
$$;

create trigger copies_private_not_lendable before insert or update of visibility, is_lendable on public.copies
  for each row execute function private.copies_private_not_lendable();

-- 'public' is in the enum for later, but nothing may use it before the opening (F5).
alter table public.copies
  add constraint copies_not_public_yet check (visibility <> 'public');
alter table public.readings
  add constraint readings_not_public_yet check (visibility <> 'public');

-- Friends' copies the caller may see: never the notes. Filterable through the API like a
-- table, for example `friend_copies?owner_id=eq.…` or `?work_id=eq.…`.
create function public.friend_copies()
returns table (
  id uuid,
  owner_id uuid,
  edition_id uuid,
  work_id uuid,
  is_lendable boolean,
  acquired_on date,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.owner_id, c.edition_id, e.work_id, c.is_lendable, c.acquired_on, c.created_at
  from public.friendships f
  join public.profiles friend
    on friend.id = case when f.user_low = (select auth.uid()) then f.user_high else f.user_low end
  join public.copies c on c.owner_id = friend.id
  join public.editions e on e.id = c.edition_id
  where (select private.is_active())
    and (select auth.uid()) in (f.user_low, f.user_high)
    and f.status = 'accepted'
    and friend.status = 'active'
    and c.visibility = 'friends';
$$;

revoke all on function public.friend_copies() from public, anon;
grant execute on function public.friend_copies() to authenticated;

-- Friends' readings the caller may see, with their rating and notes ("Nel tuo Bosco").
create function public.friend_readings()
returns table (
  id uuid,
  user_id uuid,
  work_id uuid,
  edition_id uuid,
  status public.reading_status,
  started_on date,
  finished_on date,
  rating_quarter smallint,
  review text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.user_id, r.work_id, r.edition_id, r.status, r.started_on, r.finished_on,
         r.rating_quarter, r.review, r.created_at
  from public.friendships f
  join public.profiles friend
    on friend.id = case when f.user_low = (select auth.uid()) then f.user_high else f.user_low end
  join public.readings r on r.user_id = friend.id
  where (select private.is_active())
    and (select auth.uid()) in (f.user_low, f.user_high)
    and f.status = 'accepted'
    and friend.status = 'active'
    and r.visibility = 'friends';
$$;

revoke all on function public.friend_readings() from public, anon;
grant execute on function public.friend_readings() to authenticated;
