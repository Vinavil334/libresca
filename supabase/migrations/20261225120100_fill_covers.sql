-- Covers from Inventaire and Hardcover (F1.18, ADR-0012). As for the other sources only the
-- reference is kept, never the image.

alter table public.editions drop constraint editions_cover_reference;
alter table public.editions add constraint editions_cover_reference check (
  case
    when cover_source in ('openlibrary', 'googlebooks', 'inventaire', 'hardcover') then cover_id is not null
    when cover_source = 'upload' then cover_path is not null
    else true
  end
);

-- Whether a cover id looks like one of its source: it becomes part of an image address.
create function private.is_cover_id(source public.cover_source, id text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    case source
      when 'openlibrary' then id ~ '^[1-9][0-9]{0,11}$'
      when 'googlebooks' then id ~ '^[A-Za-z0-9_-]{1,40}$'
      -- The hash of the image.
      when 'inventaire' then id ~ '^[0-9a-f]{40}$'
      -- The path of the image on Hardcover's image host.
      when 'hardcover' then id ~ '^[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*\.[A-Za-z]{3,4}$' and char_length(id) <= 100
      else false
    end,
    false
  );
$$;

create or replace function private.fill_edition_cover(
  target_edition_id uuid,
  new_cover_source public.cover_source,
  new_cover_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_active() then
    raise exception 'Only active accounts can correct the catalog' using errcode = '42501';
  end if;
  if new_cover_source is null or new_cover_source in ('upload', 'generated') then
    raise exception 'Only covers of the sources can be filled' using errcode = '22023';
  end if;
  if not private.is_cover_id(new_cover_source, new_cover_id) then
    raise exception 'Not a cover id of %', new_cover_source using errcode = '22023';
  end if;

  update public.editions e
  set cover_source = new_cover_source, cover_id = new_cover_id
  where e.id = target_edition_id and e.cover_source is null and e.cover_path is null;
  if found then
    return true;
  end if;

  if not exists (select 1 from public.editions e where e.id = target_edition_id) then
    raise exception 'Unknown edition %', target_edition_id using errcode = 'P0002';
  end if;
  return false;
end;
$$;

-- For tools/catalog_seed/covers.py ------------------------------------------------

-- The ISBNs worth a cover: the books people have or read first, then the Italian editions and
-- the works with no cover at all, best known first. Only ISBNs come out, not whose they are.
create function private.isbns_without_cover(max_isbns integer)
returns setof text
language sql
stable
set search_path = ''
as $$
  with held as (
    select edition_id as id from public.copies
    union
    select edition_id from public.readings where edition_id is not null
  )
  select e.isbn13
  from public.editions e
  join public.works w on w.id = e.work_id
  left join held h on h.id = e.id
  where e.isbn13 is not null and e.cover_source is null and e.cover_path is null
    and (
      h.id is not null
      or e.language = 'it'
      or not exists (select 1 from public.editions o where o.work_id = e.work_id and o.cover_source is not null)
    )
  order by (h.id is null), (e.language is distinct from 'it'), w.popularity desc nulls last, e.isbn13
  limit max_isbns;
$$;

-- Gives a cover to the editions that have none, from [{"isbn13", "cover_id"}] of one source.
-- Returns how many got one. A cover or a photo already there is never replaced.
create function private.fill_covers(source public.cover_source, entries jsonb)
returns integer
language sql
set search_path = ''
as $$
  with filled as (
    update public.editions e
    set cover_source = source, cover_id = c.value ->> 'cover_id'
    from jsonb_array_elements(entries) c
    where e.isbn13 = c.value ->> 'isbn13' and e.cover_source is null and e.cover_id is null and e.cover_path is null
      and private.is_cover_id(source, c.value ->> 'cover_id')
    returning 1
  )
  select count(*)::integer from filled;
$$;

revoke all on function private.is_cover_id(public.cover_source, text) from public, anon, authenticated, service_role;
revoke all on function private.isbns_without_cover(integer) from public, anon, authenticated, service_role;
revoke all on function private.fill_covers(public.cover_source, jsonb) from public, anon, authenticated, service_role;
