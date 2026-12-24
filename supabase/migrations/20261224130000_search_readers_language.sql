-- F1.15: among the works that match a search equally well, those with an edition in the
-- reader's language (profiles.locale) come first, then the best known. Same function as in
-- 20261224100000_starter_catalog.sql, where the rest is explained.
create or replace function private.search_works(query text, max_results integer)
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
  reader_language text;
  word text;
  found_ids uuid[];
  word_ids uuid[];
begin
  if not private.is_active() or char_length(phrase) < 2 then
    return;
  end if;
  select split_part(p.locale, '-', 1) into reader_language
  from public.profiles p where p.id = (select auth.uid());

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
      order by
        private.search_text(w.title) = phrase desc,
        exists (select 1 from public.editions e where e.work_id = w.id and e.language = reader_language) desc,
        w.popularity desc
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
  order by
    round(ranked.score::numeric, 1) desc,
    exists (select 1 from public.editions e where e.work_id = w.id and e.language = reader_language) desc,
    w.popularity desc,
    w.title
  limit most;
end;
$$;
