-- F3.2: the Micelio's nightly worker (RECOMMENDER.md, ADR-0003). The worker in ml/
-- reads the signals and writes `reco_candidates`; the app only reads that table.
--
-- The worker logs in as its own role, `micelio_worker`, never with the service key. The
-- role reads nothing directly: it may only call the functions of the `micelio` schema,
-- which PostgREST does not expose. They hand out just the columns M0 needs, for active
-- accounts only, and write only `reco_candidates`. The worker sees a person's private
-- rows, flagged `shared = false`, and may use them only for that person's own list.
--
-- The role is created without login. To switch the worker on, the owner of the project
-- gives it a password once, in the SQL editor of the remote project:
--   alter role micelio_worker with login password '…';
-- and saves the pooler connection string as the GitHub secret MICELIO_DATABASE_URL.

create table public.reco_candidates (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  work_id uuid not null references public.works (id) on delete cascade,
  score real not null,
  -- Structured reasons, never free text: the UI writes the words (RECOMMENDER.md).
  reasons jsonb not null check (jsonb_typeof(reasons) = 'array' and jsonb_array_length(reasons) between 1 and 3),
  sources text[] not null default '{}',
  model_version text not null check (char_length(model_version) between 1 and 40),
  generated_at timestamptz not null default now(),
  unique (user_id, model_version, work_id)
);

create index reco_candidates_user_idx on public.reco_candidates (user_id, score desc);
create index reco_candidates_work_id_idx on public.reco_candidates (work_id);

alter table public.reco_candidates enable row level security;

revoke all on table public.reco_candidates from anon, authenticated;
grant select on table public.reco_candidates to authenticated;

create policy "reco candidates are readable by their owner"
on public.reco_candidates for select
to authenticated
using (user_id = (select auth.uid()) and (select private.is_active()));

-- The worker's role and its schema.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'micelio_worker') then
    create role micelio_worker nologin noinherit;
  end if;
end;
$$;
-- So that migrations and the pgTAP tests can act as the worker.
grant micelio_worker to postgres;

create schema micelio;
revoke all on schema micelio from public;
grant usage on schema micelio to micelio_worker;

-- Active accounts and whether their books may help their friends' lists.
create function micelio.people()
returns table (id uuid, helps_friends boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.helps_friend_recommendations from public.profiles p where p.status = 'active';
$$;

-- Accepted friendships between two active accounts, one row per pair.
create function micelio.friendships()
returns table (user_low uuid, user_high uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select f.user_low, f.user_high
  from public.friendships f
  join public.profiles a on a.id = f.user_low and a.status = 'active'
  join public.profiles b on b.id = f.user_high and b.status = 'active'
  where f.status = 'accepted';
$$;

-- Readings of active accounts, without dates or notes.
create function micelio.readings()
returns table (user_id uuid, work_id uuid, status public.reading_status, rating_quarter smallint, shared boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select r.user_id, r.work_id, r.status, r.rating_quarter, r.visibility = 'friends'
  from public.readings r
  join public.profiles p on p.id = r.user_id and p.status = 'active';
$$;

-- Copies of active accounts, by work, with whether one is travelling now.
create function micelio.copies()
returns table (owner_id uuid, work_id uuid, is_lendable boolean, on_loan boolean, shared boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.owner_id, e.work_id, c.is_lendable,
    exists (select 1 from public.loans l where l.copy_id = c.id and l.status in ('accepted', 'lent')),
    c.visibility = 'friends'
  from public.copies c
  join public.editions e on e.id = c.edition_id
  join public.profiles p on p.id = c.owner_id and p.status = 'active';
$$;

-- Books that stay out of a person's list: spores they received (they have their own place)
-- and what they turned down in the Micelio.
create function micelio.exclusions()
returns table (user_id uuid, work_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select s.to_user, s.work_id from public.spores s
  union
  select e.user_id, e.work_id from public.reco_events e where e.event = 'dismissed' and e.surface = 'micelio';
$$;

-- Replaces every candidate of one model version with the new ones, in one go. Rows for
-- accounts that are no longer active, or for works that no longer exist, are skipped.
-- Returns how many rows were written.
create function micelio.replace_candidates(model_version text, candidates jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  written integer;
begin
  if jsonb_typeof(candidates) <> 'array' then
    raise exception 'candidates must be a JSON array' using errcode = '22023';
  end if;
  delete from public.reco_candidates rc where rc.model_version = replace_candidates.model_version;
  insert into public.reco_candidates (user_id, work_id, score, reasons, sources, model_version)
  select c.user_id, c.work_id, c.score, c.reasons, coalesce(c.sources, '{}'), replace_candidates.model_version
  from jsonb_to_recordset(candidates) as c (user_id uuid, work_id uuid, score real, reasons jsonb, sources text[])
  join public.profiles p on p.id = c.user_id and p.status = 'active'
  join public.works w on w.id = c.work_id;
  get diagnostics written = row_count;
  return written;
end;
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'micelio.people()',
    'micelio.friendships()',
    'micelio.readings()',
    'micelio.copies()',
    'micelio.exclusions()',
    'micelio.replace_candidates(text, jsonb)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to micelio_worker', fn);
  end loop;
end;
$$;
