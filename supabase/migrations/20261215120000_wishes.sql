-- F2.7: wishes, the books a person would like to own ("Lo vorrei"). Distinct from the
-- Dispensa, which is about reading. One wish per work; a note and "ci tiene molto"
-- (priority 1). Friends see 'friends' wishes through friend_wishes(), so the policies
-- stay owner-only like copies and readings. A copy of the work arriving in the Tana
-- fulfils the wish, which goes away.

create table public.wishes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  work_id uuid not null references public.works (id) on delete cascade,
  note text check (note is null or (btrim(note) <> '' and char_length(note) <= 500)),
  -- 0: a wish; 1: "ci tiene molto".
  priority smallint not null default 0 check (priority between 0 and 1),
  visibility public.visibility not null default private.default_visibility()
    constraint wishes_not_public_yet check (visibility <> 'public'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint wishes_one_per_work unique (user_id, work_id)
);

create index wishes_work_id_idx on public.wishes (work_id);

create trigger wishes_set_updated_at before update on public.wishes
  for each row execute function private.set_updated_at();

alter table public.wishes enable row level security;

grant select, insert, delete on table public.wishes to authenticated;
grant update (note, priority, visibility) on table public.wishes to authenticated;

create policy "wishes are readable by their owner"
on public.wishes for select
to authenticated
using (user_id = (select auth.uid()) and (select private.is_active()));

create policy "wishes are created by their owner"
on public.wishes for insert
to authenticated
with check (user_id = (select auth.uid()) and (select private.is_active()));

create policy "wishes are editable by their owner"
on public.wishes for update
to authenticated
using (user_id = (select auth.uid()) and (select private.is_active()))
with check (user_id = (select auth.uid()) and (select private.is_active()));

create policy "wishes are deletable by their owner"
on public.wishes for delete
to authenticated
using (user_id = (select auth.uid()) and (select private.is_active()));

-- Friends' wishes the caller may see, with the note and the priority ("I suoi desideri").
create function public.friend_wishes()
returns table (
  id uuid,
  user_id uuid,
  work_id uuid,
  note text,
  priority smallint,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select w.id, w.user_id, w.work_id, w.note, w.priority, w.created_at
  from public.friendships f
  join public.profiles friend
    on friend.id = case when f.user_low = (select auth.uid()) then f.user_high else f.user_low end
  join public.wishes w on w.user_id = friend.id
  where (select private.is_active())
    and (select auth.uid()) in (f.user_low, f.user_high)
    and f.status = 'accepted'
    and friend.status = 'active'
    and w.visibility = 'friends';
$$;

revoke all on function public.friend_wishes() from public, anon;
grant execute on function public.friend_wishes() to authenticated;

-- "Ce l'ho": a copy of a wished work fulfils the wish.
create function private.copies_fulfil_wishes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.wishes w
  using public.editions e
  where e.id = new.edition_id and w.work_id = e.work_id and w.user_id = new.owner_id;
  return null;
end;
$$;

create trigger copies_fulfil_wishes after insert on public.copies
  for each row execute function private.copies_fulfil_wishes();
