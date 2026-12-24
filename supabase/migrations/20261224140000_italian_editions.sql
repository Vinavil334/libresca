-- F1.15: Italian editions for the famous books of the starter catalog that lack one. They come
-- from SBN (CC0, ADR-0008), found by tools/catalog_seed/italian.py, one request a second.

-- When SBN was asked about a work, so that running the tool again goes on from there.
create table private.italian_edition_checks (
  work_id uuid primary key references public.works (id) on delete cascade,
  checked_at timestamptz not null default now()
);
alter table private.italian_edition_checks enable row level security;
revoke all on table private.italian_edition_checks from public, anon, authenticated, service_role;

-- The seeded works without an Italian edition, best known first, not asked about in the last
-- three months: a translation may come out later.
create function private.works_without_italian_edition(max_results integer)
returns table (id uuid, titles text[], author text, author_names text[])
language sql
stable
set search_path = ''
as $$
  select
    w.id,
    array(
      select distinct t.title
      from (select w.title union all select e.title from public.editions e where e.work_id = w.id) t (title)
    ),
    first_author.name,
    array_prepend(first_author.name, first_author.alternate_names)
  from public.works w
  cross join lateral (
    select a.name, a.alternate_names
    from public.work_authors wa
    join public.authors a on a.id = wa.author_id
    where wa.work_id = w.id
    order by wa.position
    limit 1
  ) first_author
  where w.popularity > 0
    and w.merged_into is null
    and not exists (select 1 from public.editions e where e.work_id = w.id and e.language = 'it')
    and not exists (
      select 1 from private.italian_edition_checks c
      where c.work_id = w.id and c.checked_at > now() - interval '3 months'
    )
  order by w.popularity desc, w.id
  limit max_results;
$$;

-- Records a batch of answers, each {"work", "editions": [{"bid", "title", "isbn13", "publisher"?,
-- "published_year"?, "page_count"?}]}, best edition first and possibly none. A seeded work takes
-- the title of its Italian edition, as when it is seeded with one; its old title stays searchable
-- through the other edition. A title typed or corrected by a person is never touched.
-- Returns {"works", "editions", "refused"}.
create function private.add_italian_editions(entries jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  entry jsonb;
  item jsonb;
  target uuid;
  new_edition uuid;
  italian_title text;
  works_ integer := 0;
  editions_ integer := 0;
  refused integer := 0;
begin
  for entry in select value from jsonb_array_elements(entries) loop
    select w.id into target from public.works w where w.id = (entry ->> 'work')::uuid and w.merged_into is null;
    continue when target is null;
    italian_title := null;

    for item in select value from jsonb_array_elements(entry -> 'editions') loop
      begin
        insert into public.editions (
          work_id, title, isbn13, language, publisher, published_year, page_count, metadata_status, field_sources
        )
        values (
          target,
          item ->> 'title',
          item ->> 'isbn13',
          'it',
          item ->> 'publisher',
          (item ->> 'published_year')::smallint,
          (item ->> 'page_count')::integer,
          case when num_nulls(item ->> 'publisher', item ->> 'published_year', item ->> 'page_count') = 0
            then 'complete'::public.metadata_status else 'incomplete'::public.metadata_status end,
          (
            select jsonb_object_agg(field, 'sbn')
            from unnest(array['title', 'publisher', 'published_year', 'page_count']) as field
            where item ->> field is not null
          ) || '{"language": "sbn"}'
        )
        -- An ISBN the catalog already has belongs to what people, or another work, made of it.
        on conflict (isbn13) do nothing
        returning id into new_edition;
        if new_edition is not null then
          insert into public.external_ids (edition_id, source, value) values (new_edition, 'sbn', item ->> 'bid');
          editions_ := editions_ + 1;
          italian_title := coalesce(italian_title, item ->> 'title');
        end if;
      exception
        when integrity_constraint_violation or data_exception then
          refused := refused + 1;
      end;
    end loop;

    if italian_title is not null then
      works_ := works_ + 1;
      update public.works w
      set title = italian_title, field_sources = w.field_sources || '{"title": "sbn"}'
      where w.id = target and w.created_by is null and w.field_sources ->> 'title' = 'openlibrary';
    end if;
    insert into private.italian_edition_checks (work_id) values (target)
    on conflict (work_id) do update set checked_at = now();
  end loop;
  return jsonb_build_object('works', works_, 'editions', editions_, 'refused', refused);
end;
$$;

revoke all on function private.works_without_italian_edition(integer) from public, anon, authenticated, service_role;
revoke all on function private.add_italian_editions(jsonb) from public, anon, authenticated, service_role;
