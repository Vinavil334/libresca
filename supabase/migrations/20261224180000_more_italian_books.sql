-- F1.16: more Italian books (ADR-0010). Wikidata (CC0) says the Italian title of a famous book
-- and which books Italian authors wrote; SBN has their editions. Open Library's dump has covers.

-- Searching by Italian title ---------------------------------------------------

-- A work can be asked about twice: by its original title, and by the Italian one.
alter table private.italian_edition_checks add column by_title boolean not null default false;

-- Of the works named in [{"ol", "title"}], those still without an Italian edition, with the
-- Italian title Wikidata gives them, best known first. Not those already asked about by that
-- title, or whose title is the same in Italian: the original title was enough.
create function private.works_with_italian_title(entries jsonb, max_results integer)
returns table (id uuid, titles text[], author text, author_names text[])
language sql
stable
set search_path = ''
as $$
  select w.id, array[t.title], first_author.name, array_prepend(first_author.name, first_author.alternate_names)
  from (
    select distinct on (x.work_id) x.work_id, e.value ->> 'title' as title
    from jsonb_array_elements(entries) e
    join public.external_ids x
      on x.source = 'openlibrary' and x.value = e.value ->> 'ol' and x.work_id is not null
    order by x.work_id, e.value ->> 'title'
  ) t
  join public.works w on w.id = t.work_id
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
    and private.search_text(w.title) <> private.search_text(t.title)
    and not exists (select 1 from public.editions e where e.work_id = w.id and e.language = 'it')
    and not exists (
      select 1 from private.italian_edition_checks c
      where c.work_id = w.id and c.by_title and c.checked_at > now() - interval '3 months'
    )
  order by w.popularity desc, w.id
  limit max_results;
$$;

-- As before, and an entry may say "by_title": true. "elsewhere" counts the editions another
-- work already has: Open Library sometimes keeps a translation as a work of its own.
create or replace function private.add_italian_editions(entries jsonb)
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
  elsewhere integer := 0;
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
        elsif not exists (
          select 1 from public.editions e where e.isbn13 = item ->> 'isbn13' and e.work_id = target
        ) then
          elsewhere := elsewhere + 1;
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
    insert into private.italian_edition_checks as c (work_id, by_title)
    values (target, coalesce((entry ->> 'by_title')::boolean, false))
    on conflict (work_id) do update set checked_at = now(), by_title = c.by_title or excluded.by_title;
  end loop;
  return jsonb_build_object('works', works_, 'editions', editions_, 'refused', refused, 'elsewhere', elsewhere);
end;
$$;

-- Books by Italian authors ------------------------------------------------------

-- Whether the catalog has a work, by its Open Library id or by title and author's surname.
create function private.catalog_has_work(wanted_ol text, wanted_title text, wanted_sort_name text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.external_ids x where x.source = 'openlibrary' and x.value = wanted_ol and x.work_id is not null
  ) or exists (
    select 1
    from public.works w
    join public.work_authors wa on wa.work_id = w.id
    join public.authors a on a.id = wa.author_id
    -- LIKE without wildcards is an equality that can use the trigram index.
    where private.search_text(w.title)
        like replace(replace(replace(private.search_text(wanted_title), '\', '\\'), '%', '\%'), '_', '\_')
      and strpos(
        private.author_search_text(a.name, a.alternate_names),
        private.search_text(split_part(wanted_sort_name, ',', 1))
      ) > 0
  );
$$;

-- Of [{"ol"?, "title", "authors": [{"name", "sort_name"}], "popularity"}], the ones the catalog lacks, in order.
create function private.missing_works(entries jsonb)
returns setof jsonb
language sql
stable
set search_path = ''
as $$
  select e.value
  from jsonb_array_elements(entries) with ordinality e (value, position)
  where not private.catalog_has_work(e.value ->> 'ol', e.value ->> 'title', e.value #>> '{authors,0,sort_name}')
  order by e.position;
$$;

-- Adds works found in SBN, each as above plus "editions" as in add_italian_editions, at least
-- one. The work takes the title of its first edition. What the catalog has is skipped, by work
-- or by ISBN; an author with exactly the same name is reused.
-- Returns {"added", "known", "refused"}.
create function private.seed_italian_works(entries jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  entry jsonb;
  new_work uuid;
  person jsonb;
  position_ integer;
  target_author uuid;
  outcome jsonb;
  added integer := 0;
  known integer := 0;
  refused integer := 0;
begin
  for entry in select value from jsonb_array_elements(entries) loop
    if private.catalog_has_work(entry ->> 'ol', entry #>> '{editions,0,title}', entry #>> '{authors,0,sort_name}')
      or exists (
        select 1 from jsonb_array_elements(entry -> 'editions') e
        join public.editions known_edition on known_edition.isbn13 = e.value ->> 'isbn13'
      )
    then
      known := known + 1;
      continue;
    end if;

    begin
      insert into public.works (title, popularity, field_sources)
      values (
        entry #>> '{editions,0,title}',
        (entry ->> 'popularity')::integer,
        '{"title": "sbn", "authors": "sbn"}'
      )
      returning id into new_work;
      if entry ->> 'ol' is not null then
        insert into public.external_ids (work_id, source, value) values (new_work, 'openlibrary', entry ->> 'ol');
      end if;

      for person, position_ in
        select value, ordinality - 1 from jsonb_array_elements(entry -> 'authors') with ordinality
      loop
        select coalesce(a.merged_into, a.id) into target_author
        from public.authors a
        -- The pattern can use the trigram index; the equality decides.
        where private.author_search_text(a.name, a.alternate_names) like
            replace(replace(replace(private.search_text(person ->> 'name'), '\', '\\'), '%', '\%'), '_', '\_') || '%'
          and private.search_text(a.name) = private.search_text(person ->> 'name')
        order by a.created_at, a.id
        limit 1;
        if target_author is null then
          insert into public.authors (name, sort_name) values (person ->> 'name', person ->> 'sort_name')
          returning id into target_author;
        end if;
        insert into public.work_authors (work_id, author_id, position) values (new_work, target_author, position_)
        on conflict (work_id, author_id) do nothing;
      end loop;

      outcome := private.add_italian_editions(
        jsonb_build_array(jsonb_build_object('work', new_work, 'editions', entry -> 'editions'))
      );
      if (outcome ->> 'editions')::integer = 0 then
        raise exception using errcode = 'data_exception', message = 'no edition accepted';
      end if;
      added := added + 1;
    exception
      when integrity_constraint_violation or data_exception then
        refused := refused + 1;
    end;
  end loop;
  return jsonb_build_object('added', added, 'known', known, 'refused', refused);
end;
$$;

-- Covers -----------------------------------------------------------------------

-- Gives a cover to the editions that have none, from [{"isbn13", "cover_id"}] of Open Library.
-- Returns how many got one. A cover or a photo already there is never replaced.
create function private.fill_open_library_covers(entries jsonb)
returns integer
language sql
set search_path = ''
as $$
  with filled as (
    update public.editions e
    set cover_source = 'openlibrary', cover_id = c.value ->> 'cover_id'
    from jsonb_array_elements(entries) c
    where e.isbn13 = c.value ->> 'isbn13' and e.cover_source is null and e.cover_id is null and e.cover_path is null
    returning 1
  )
  select count(*)::integer from filled;
$$;

revoke all on function private.works_with_italian_title(jsonb, integer) from public, anon, authenticated, service_role;
revoke all on function private.catalog_has_work(text, text, text) from public, anon, authenticated, service_role;
revoke all on function private.missing_works(jsonb) from public, anon, authenticated, service_role;
revoke all on function private.seed_italian_works(jsonb) from public, anon, authenticated, service_role;
revoke all on function private.fill_open_library_covers(jsonb) from public, anon, authenticated, service_role;
