-- F2.9: the interaction log for the Micelio (RECOMMENDER.md), started before the model
-- because lost data cannot be recovered. One row per event of a person with a work:
-- shown, opened, saved (in the Dispensa), dismissed, started, finished; the surface tells
-- where it happened, NULL when the person acted on the book directly.
--
-- Readings write their own events through a trigger, spores through theirs; the app
-- writes "opened" and "shown". A person reads and writes only their own events, and
-- never changes or deletes one: the log only grows. Deleting the account deletes it.

create type public.reco_event as enum ('shown', 'opened', 'saved', 'dismissed', 'started', 'finished');
create type public.reco_surface as enum ('micelio', 'spore', 'bosco_feed', 'bosco_book', 'friend_tana', 'gifts', 'search');

create table public.reco_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  work_id uuid not null references public.works (id) on delete cascade,
  event public.reco_event not null,
  surface public.reco_surface,
  -- The model that produced the candidate, for the Micelio's lists (F3); NULL elsewhere.
  model_version text check (model_version is null or char_length(model_version) between 1 and 40),
  created_at timestamptz not null default now()
);

create index reco_events_user_id_idx on public.reco_events (user_id, created_at);
create index reco_events_work_id_idx on public.reco_events (work_id);

alter table public.reco_events enable row level security;

revoke all on table public.reco_events from anon, authenticated;
grant select, insert on table public.reco_events to authenticated;

create policy "reco events are readable by their owner"
on public.reco_events for select
to authenticated
using (user_id = (select auth.uid()) and (select private.is_active()));

-- The app logs only what a person sees and opens; the rest comes from the triggers.
create policy "reco events are logged by their owner"
on public.reco_events for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and (select private.is_active())
  and event in ('shown', 'opened')
);

-- Readings: in the Dispensa, started, finished.
create function private.readings_log_reco_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  happened public.reco_event;
begin
  if tg_op = 'UPDATE' and old.status = new.status then
    return null;
  end if;
  happened := case new.status
    when 'want' then 'saved'
    when 'reading' then 'started'
    when 'read' then 'finished'
    else null
  end;
  if happened is not null then
    insert into public.reco_events (user_id, work_id, event) values (new.user_id, new.work_id, happened);
  end if;
  return null;
end;
$$;

create trigger readings_log_reco_events after insert or update of status on public.readings
  for each row execute function private.readings_log_reco_events();

-- Spores: what the recipient does with one ("Mettilo in Dispensa", "Non fa per me").
create function private.spores_log_reco_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status <> new.status and new.status in ('saved', 'dismissed') then
    insert into public.reco_events (user_id, work_id, event, surface)
    values (new.to_user, new.work_id, new.status::text::public.reco_event, 'spore');
  end if;
  return null;
end;
$$;

create trigger spores_log_reco_events after update of status on public.spores
  for each row execute function private.spores_log_reco_events();
