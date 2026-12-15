-- F2.6: spores, a book recommended by a friend with two lines of why. One row per
-- recipient: each receives it for themselves. Steps: received → saved (in the Dispensa)
-- → read → thanked; "Non fa per me" (dismissed) stays between the recipient and the
-- spore: the sender keeps seeing it as received. Rows are written only through the
-- functions below and by the readings trigger.

create type public.spore_status as enum ('received', 'saved', 'read', 'thanked', 'dismissed');

create table public.spores (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  work_id uuid not null references public.works (id) on delete cascade,
  note text,
  status public.spore_status not null default 'received',
  thanks_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint spores_not_to_self check (from_user <> to_user),
  constraint spores_note check (note is null or char_length(note) between 1 and 1000),
  constraint spores_thanks_note check (thanks_note is null or char_length(thanks_note) between 1 and 500),
  constraint spores_thanks_only_thanked check (thanks_note is null or status = 'thanked')
);

create index spores_to_user_idx on public.spores (to_user, work_id);
create index spores_from_user_idx on public.spores (from_user);

create trigger spores_set_updated_at before update on public.spores
  for each row execute function private.set_updated_at();

alter table public.spores enable row level security;

-- The recipient reads their spores; the sender reads what they sent through list_spores,
-- which hides "Non fa per me".
create policy "spores are readable by their recipient"
on public.spores for select
to authenticated
using ((select private.is_active()) and to_user = (select auth.uid()));

grant select on table public.spores to authenticated;

-- "Manda a Luca e Sara": one spore per friend. Returns how many were sent.
create function public.send_spores(work uuid, recipients uuid[], note text default null)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  clean text := nullif(btrim(note), '');
  sent integer;
begin
  if caller is null or not private.is_active() then
    raise exception 'Only an active account can send' using errcode = '42501';
  end if;
  if not exists (select 1 from public.works w where w.id = work) then
    raise exception 'No such book' using errcode = 'P0002';
  end if;
  if coalesce(array_length(recipients, 1), 0) = 0 or array_length(recipients, 1) > 50 then
    raise exception 'Between one and fifty friends' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(recipients) r
    where not private.are_friends(caller, r)
      or not exists (select 1 from public.profiles p where p.id = r and p.status = 'active')
  ) then
    raise exception 'Only to friends' using errcode = 'P0002';
  end if;
  insert into public.spores (from_user, to_user, work_id, note)
  select caller, r, work, clean from (select distinct unnest(recipients) as r) friends;
  get diagnostics sent = row_count;
  return sent;
end;
$$;

-- The recipient's answers. 'save' puts the book in the Dispensa (unless a reading is
-- already open); 'read' is "L'ho già letto"; 'dismiss' is "Non fa per me"; 'thank' says
-- thank you, with two optional lines. Returns whether the spore changed.
create function public.answer_spore(spore uuid, action text, thanks text default null)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  found public.spores;
  clean text := nullif(btrim(thanks), '');
begin
  if caller is null or not private.is_active() then
    return false;
  end if;
  select * into found from public.spores s where s.id = spore and s.to_user = caller for update;
  if found.id is null then
    return false;
  end if;
  case action
    when 'save' then
      if not exists (
        select 1 from public.readings r
        where r.user_id = caller and r.work_id = found.work_id and r.status in ('want', 'reading')
      ) then
        insert into public.readings (user_id, work_id, status) values (caller, found.work_id, 'want');
      end if;
      update public.spores set status = 'saved' where id = spore and status in ('received', 'dismissed');
    when 'read' then
      update public.spores set status = 'read' where id = spore and status in ('received', 'saved', 'dismissed');
    when 'dismiss' then
      update public.spores set status = 'dismissed' where id = spore and status in ('received', 'saved');
    when 'thank' then
      update public.spores set status = 'thanked', thanks_note = clean where id = spore and status <> 'dismissed';
    else
      raise exception 'Unknown answer' using errcode = '22023';
  end case;
  return true;
end;
$$;

-- When the recipient puts the book in the Dispensa or finishes it, the spore follows.
create function private.spores_follow_readings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'want' then
    update public.spores set status = 'saved'
    where to_user = new.user_id and work_id = new.work_id and status = 'received';
  elsif new.status = 'read' then
    update public.spores set status = 'read'
    where to_user = new.user_id and work_id = new.work_id and status in ('received', 'saved');
  end if;
  return null;
end;
$$;

create trigger readings_move_spores after insert or update of status on public.readings
  for each row execute function private.spores_follow_readings();

-- Spores the caller received and sent, with the other person's name. A sent spore the
-- recipient answered "Non fa per me" shows as received.
create function public.list_spores()
returns table (
  id uuid,
  from_user uuid,
  from_name text,
  to_user uuid,
  to_name text,
  work_id uuid,
  note text,
  status public.spore_status,
  thanks_note text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.from_user, sender.display_name, s.to_user, recipient.display_name, s.work_id, s.note,
    case when s.status = 'dismissed' and s.to_user <> (select auth.uid()) then 'received'::public.spore_status
      else s.status end,
    s.thanks_note, s.created_at,
    case when s.status = 'dismissed' and s.to_user <> (select auth.uid()) then s.created_at else s.updated_at end
  from public.spores s
  join public.profiles sender on sender.id = s.from_user
  join public.profiles recipient on recipient.id = s.to_user
  where (select private.is_active())
    and (select auth.uid()) in (s.from_user, s.to_user);
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.send_spores(uuid, uuid[], text)',
    'public.answer_spore(uuid, text, text)',
    'public.list_spores()'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;
