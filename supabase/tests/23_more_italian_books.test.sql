-- F1.16: Italian titles from Wikidata, books by Italian authors, covers from Open Library.
begin;
select plan(14);

insert into public.works (id, title, popularity, field_sources) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'The Mushroom Wood', 900000, '{"title": "openlibrary"}'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Zorfo', 800000, '{"title": "openlibrary"}');
insert into public.external_ids (work_id, source, value) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'openlibrary', 'OL99900001W'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'openlibrary', 'OL99900002W');
insert into public.authors (id, name, sort_name, alternate_names)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'Ada Muskio', 'Muskio, Ada', '{A. Muskio}');
insert into public.work_authors (work_id, author_id, position)
select id, 'bbbbbbbb-0000-0000-0000-000000000001', 0 from public.works where id::text like 'aaaaaaaa-%';

-- Italian titles
select private.add_italian_editions('[{"work": "aaaaaaaa-0000-0000-0000-000000000001", "editions": []}]');
prepare by_title as select id, titles, author from private.works_with_italian_title(
  '[{"ol": "OL99900001W", "title": "Il bosco dei funghi"}, {"ol": "OL99900002W", "title": "Zorfo"}, {"ol": "OL99900003W", "title": "X"}]', 10
);
select results_eq('by_title',
  $$ values ('aaaaaaaa-0000-0000-0000-000000000001'::uuid, '{Il bosco dei funghi}'::text[], 'Ada Muskio') $$,
  'a work asked about by its original title is asked again by the Italian one, not when they are the same');
select private.add_italian_editions('[{"work": "aaaaaaaa-0000-0000-0000-000000000001", "by_title": true, "editions": []}]');
select is_empty('by_title', 'and only once');

-- Books by Italian authors
prepare missing as select private.missing_works($$[
  {"title": "Zòrfo", "authors": [{"name": "Ada Muskio", "sort_name": "Muskio, Ada"}], "popularity": 9},
  {"title": "La tana", "authors": [{"name": "Luca Lykene", "sort_name": "Lykene, Luca"}], "popularity": 8},
  {"ol": "OL99900001W", "title": "Altro", "authors": [{"name": "X Y", "sort_name": "Y, X"}], "popularity": 7}
]$$) ->> 'title';
select results_eq('missing', $$ values ('La tana') $$, 'known by title and author, accents aside, or by Open Library id');

select is(
  private.seed_italian_works($$[
    {"ol": "OL99900004W", "title": "La tana", "popularity": 8,
     "authors": [{"name": "Luca Lykene", "sort_name": "Lykene, Luca"}, {"name": "Àda Muskio", "sort_name": "Muskio, Ada"}],
     "editions": [{"bid": "IT\\ICCU\\XXX\\1", "title": "La tana", "isbn13": "9788806219352", "publisher": "Muffa"}]},
    {"title": "Zorfo", "popularity": 1, "authors": [{"name": "Ada Muskio", "sort_name": "Muskio, Ada"}],
     "editions": [{"bid": "IT\\ICCU\\XXX\\2", "title": "Zorfo", "isbn13": "9788806031329"}]},
    {"title": "Altra tana", "popularity": 1, "authors": [{"name": "Pia Porcino", "sort_name": "Porcino, Pia"}],
     "editions": [{"bid": "IT\\ICCU\\XXX\\3", "title": "Altra tana", "isbn13": "9788806219352"}]},
    {"title": "Sbagliato", "popularity": 1, "authors": [{"name": "Pia Porcino", "sort_name": "Porcino, Pia"}],
     "editions": [{"bid": "IT\\ICCU\\XXX\\4", "title": "Sbagliato", "isbn13": "9788806219353"}]}
  ]$$),
  '{"added": 1, "known": 2, "refused": 1}'::jsonb,
  'known by title and author or by ISBN; a book without a good edition is refused'
);
select results_eq(
  $$ select w.popularity, e.language, e.publisher from public.works w join public.editions e on e.work_id = w.id where w.title = 'La tana' $$,
  $$ values (8, 'it', 'Muffa') $$, 'the book has its edition');
select results_eq(
  $$ select a.name from public.works w join public.work_authors wa on wa.work_id = w.id join public.authors a on a.id = wa.author_id
     where w.title = 'La tana' order by wa.position $$,
  $$ values ('Luca Lykene'), ('Ada Muskio') $$, 'and its authors, reusing the one the catalog has');
select is((select count(*) from public.works where title = 'Sbagliato'), 0::bigint, 'nothing is left of a refused book');
select is((select count(*) from public.authors where name = 'Pia Porcino'), 0::bigint, 'not even its author');
select is_empty($$ select 1 from public.external_ids x where x.value = 'OL99900004W' and x.work_id is null $$, 'the Open Library id is on the work');

-- Covers
insert into public.editions (work_id, title, isbn13, cover_source, cover_id)
values ('aaaaaaaa-0000-0000-0000-000000000002', 'Zorfo', '9788804668237', 'googlebooks', 'vol');
select is(
  private.fill_open_library_covers('[{"isbn13": "9788806219352", "cover_id": "7"}, {"isbn13": "9788804668237", "cover_id": "8"}, {"isbn13": "9788804598893", "cover_id": "9"}]'),
  1, 'only an edition without a cover gets one');
select results_eq($$ select cover_source::text, cover_id from public.editions where isbn13 = '9788806219352' $$, $$ values ('openlibrary', '7') $$, 'the cover is set');
select is((select cover_id from public.editions where isbn13 = '9788804668237'), 'vol', 'a cover already there stays');

set local role authenticated;
select throws_ok($$ select private.seed_italian_works('[]') $$, '42501', null, 'people cannot add books this way');
select throws_ok($$ select private.fill_open_library_covers('[]') $$, '42501', null, 'nor covers');

select * from finish();
rollback;
