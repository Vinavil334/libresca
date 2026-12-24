-- F1.14: the starter catalog and a search that answers from it (ADR-0010).
-- The books come from the open dumps of Open Library, chosen by tools/catalog_seed/build.py
-- and written in batches by tools/catalog_seed/load.py with private.seed_catalog().

-- How many people logged or rated the work on Open Library when it was seeded: among equal
-- matches, a search shows the best known first. 0 for the works added by people.
alter table public.works add column popularity integer not null default 0 check (popularity >= 0);

-- Seeding ----------------------------------------------------------------------

-- Adds a batch of works, each {"ol", "title", "first_published_year"?, "description"?, "popularity",
--   "authors": [{"ol", "name", "sort_name", "alternate_names"}],
--   "editions": [{"ol", "title", "isbn13", "language"?, "publisher"?, "published_year"?, "format"?,
--                 "page_count"?, "cover_id"?}]}.
-- What people added always wins: a work is skipped when the catalog already has its Open
-- Library id, one of its ISBNs, or a work with the same title by the same author. So running
-- it again adds only what is missing. A malformed entry is skipped, never half written.
-- Returns {"added", "known", "refused"}. The raw payloads are not kept, to save space.
create function private.seed_catalog(entries jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  entry jsonb;
  item jsonb;
  position_ integer;
  new_work uuid;
  new_edition uuid;
  target_author uuid;
  title_key text;
  surname_key text;
  added integer := 0;
  known integer := 0;
  refused integer := 0;
begin
  for entry in select value from jsonb_array_elements(entries) loop
    title_key := private.search_text(entry ->> 'title');
    surname_key := private.search_text(split_part(entry #>> '{authors,0,sort_name}', ',', 1));

    if exists (
      select 1 from public.external_ids x
      where x.source = 'openlibrary' and x.value = entry ->> 'ol' and x.work_id is not null
    ) or exists (
      select 1 from jsonb_array_elements(entry -> 'editions') e
      join public.editions known_edition on known_edition.isbn13 = e.value ->> 'isbn13'
    ) or exists (
      select 1
      from public.works w
      join public.work_authors wa on wa.work_id = w.id
      join public.authors a on a.id = wa.author_id
      -- LIKE without wildcards is an equality that can use the trigram index.
      where private.search_text(w.title) like replace(replace(replace(title_key, '\', '\\'), '%', '\%'), '_', '\_')
        and strpos(private.author_search_text(a.name, a.alternate_names), surname_key) > 0
    ) then
      known := known + 1;
      continue;
    end if;

    begin
      insert into public.works (title, first_published_year, description, popularity, field_sources)
      values (
        entry ->> 'title',
        (entry ->> 'first_published_year')::smallint,
        entry ->> 'description',
        (entry ->> 'popularity')::integer,
        jsonb_strip_nulls(jsonb_build_object(
          'title', 'openlibrary',
          'authors', 'openlibrary',
          'first_published_year', case when entry ->> 'first_published_year' is not null then 'openlibrary' end,
          'description', case when entry ->> 'description' is not null then 'openlibrary' end
        ))
      )
      returning id into new_work;
      insert into public.external_ids (work_id, source, value) values (new_work, 'openlibrary', entry ->> 'ol');

      for item, position_ in
        select value, ordinality - 1 from jsonb_array_elements(entry -> 'authors') with ordinality
      loop
        select coalesce(a.merged_into, a.id) into target_author
        from public.external_ids x
        join public.authors a on a.id = x.author_id
        where x.source = 'openlibrary' and x.value = item ->> 'ol' and x.author_id is not null;

        if target_author is null then
          insert into public.authors (name, sort_name, alternate_names)
          values (
            item ->> 'name',
            item ->> 'sort_name',
            array(select jsonb_array_elements_text(coalesce(item -> 'alternate_names', '[]'::jsonb)))
          )
          returning id into target_author;
          insert into public.external_ids (author_id, source, value)
          values (target_author, 'openlibrary', item ->> 'ol');
        end if;

        insert into public.work_authors (work_id, author_id, position)
        values (new_work, target_author, position_)
        on conflict (work_id, author_id) do nothing;
      end loop;

      for item in select value from jsonb_array_elements(entry -> 'editions') loop
        insert into public.editions (
          work_id, title, isbn13, language, publisher, published_year, format, page_count,
          cover_source, cover_id, metadata_status, field_sources
        )
        values (
          new_work,
          item ->> 'title',
          item ->> 'isbn13',
          item ->> 'language',
          item ->> 'publisher',
          (item ->> 'published_year')::smallint,
          (item ->> 'format')::public.edition_format,
          (item ->> 'page_count')::integer,
          case when item ->> 'cover_id' is not null then 'openlibrary'::public.cover_source end,
          item ->> 'cover_id',
          case when num_nulls(item ->> 'publisher', item ->> 'published_year', item ->> 'page_count') = 0
            then 'complete'::public.metadata_status else 'incomplete'::public.metadata_status end,
          (
            select jsonb_object_agg(field, 'openlibrary')
            from unnest(array['title', 'language', 'publisher', 'published_year', 'format', 'page_count']) as field
            where item ->> field is not null
          )
        )
        -- The same ISBN twice in one entry: the first one stays.
        on conflict (isbn13) do nothing
        returning id into new_edition;
        if new_edition is not null then
          insert into public.external_ids (edition_id, source, value)
          values (new_edition, 'openlibrary', item ->> 'ol');
        end if;
      end loop;
      added := added + 1;
    exception
      when integrity_constraint_violation or data_exception then
        refused := refused + 1;
    end;
  end loop;
  return jsonb_build_object('added', added, 'known', known, 'refused', refused);
end;
$$;

revoke all on function private.seed_catalog(jsonb) from public, anon, authenticated, service_role;

-- Searching --------------------------------------------------------------------

-- With tens of thousands of books, RLS would keep the trigram indexes from being used (the
-- functions in the conditions are not leakproof), so the search runs with the rights of its
-- owner and checks the account itself: the policy of these tables is the same check.
--
-- A work matches when the whole query is in one of its titles or authors, or when every word
-- of the query is in its titles or authors, as in "yesteryear burke". Only when nothing does,
-- the query is compared by resemblance, for the typos. Best match first, then the best known.
create function private.search_works(query text, max_results integer)
returns setof public.works
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  phrase text := private.search_text(btrim(regexp_replace(coalesce(query, ''), '\s+', ' ', 'g')));
  phrase_like text := '%' || replace(replace(replace(phrase, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  most integer := least(greatest(coalesce(max_results, 20), 1), 50);
  word text;
  found_ids uuid[];
  word_ids uuid[];
begin
  if not private.is_active() or char_length(phrase) < 2 then
    return;
  end if;

  -- Works with every word, narrowed down one word at a time, the longest first.
  for word in
    select w from (
      select distinct w from regexp_split_to_table(phrase, '[^[:alnum:]]+') as w where char_length(w) >= 3
    ) as words
    order by char_length(w) desc, w
    limit 8
  loop
    select array_agg(distinct hit.work_id) into word_ids
    from (
      select w.id as work_id from public.works w where private.search_text(w.title) like '%' || word || '%'
      union all
      select e.work_id from public.editions e where private.search_text(e.title) like '%' || word || '%'
      union all
      select wa.work_id
      from public.authors a
      join public.work_authors wa on wa.author_id = a.id
      where private.author_search_text(a.name, a.alternate_names) like '%' || word || '%'
    ) as hit;
    if found_ids is null then
      found_ids := coalesce(word_ids, '{}');
    else
      found_ids := array(select unnest(found_ids) intersect select unnest(word_ids));
    end if;
    exit when found_ids = '{}';
  end loop;

  -- One or two letters are in nearly every title: "It" is a title, or how one begins.
  if char_length(phrase) < 3 then
    found_ids := array(
      select w.id from public.works w
      where private.search_text(w.title) like substr(phrase_like, 2, char_length(phrase_like) - 2)
         or private.search_text(w.title) like substr(phrase_like, 2, char_length(phrase_like) - 2) || ' %'
    );
  -- Queries made only of short words ("Io e te") have the phrase alone.
  elsif coalesce(found_ids, '{}') = '{}' then
    found_ids := array(
      select w.id from public.works w where private.search_text(w.title) like phrase_like
      union
      select e.work_id from public.editions e where private.search_text(e.title) like phrase_like
      union
      select wa.work_id
      from public.authors a
      join public.work_authors wa on wa.author_id = a.id
      where private.author_search_text(a.name, a.alternate_names) like phrase_like
    );
  end if;

  if found_ids = '{}' then
    found_ids := array(
      select w.id from public.works w where phrase operator(extensions.<%) private.search_text(w.title)
      union
      select e.work_id from public.editions e where phrase operator(extensions.<%) private.search_text(e.title)
      union
      select wa.work_id
      from public.authors a
      join public.work_authors wa on wa.author_id = a.id
      where phrase operator(extensions.<%) private.author_search_text(a.name, a.alternate_names)
    );
  end if;

  -- Ranking looks at every title: for a word that thousands share, only at the best known.
  if cardinality(found_ids) > 300 then
    found_ids := array(
      select w.id from public.works w
      where w.id = any (found_ids)
      order by private.search_text(w.title) = phrase desc, w.popularity desc
      limit 300
    );
  end if;

  return query
  select w.*
  from public.works w
  cross join lateral (
    select max(
      case
        when t.own and t.title = phrase then 3
        when t.title like phrase_like then 2
        else 0
      end + extensions.word_similarity(phrase, t.title)
    ) as score
    from (
      select private.search_text(w.title) as title, true as own
      union all
      select private.search_text(e.title), false from public.editions e where e.work_id = w.id
      union all
      select private.author_search_text(a.name, a.alternate_names), false
      from public.work_authors wa
      join public.authors a on a.id = wa.author_id
      where wa.work_id = w.id
    ) as t
  ) as ranked
  where w.id = any (found_ids) and w.merged_into is null
  order by round(ranked.score::numeric, 1) desc, w.popularity desc, w.title
  limit most;
end;
$$;

revoke all on function private.search_works(text, integer) from public, anon;
grant execute on function private.search_works(text, integer) to authenticated;

create or replace function public.search_works(query text, max_results integer default 20)
returns setof public.works
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.search_works(query, max_results);
$$;
