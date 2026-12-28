-- The starter catalog (F1.14): how it is seeded, what it never touches, how the search ranks it.
-- All books and people are invented.
begin;

select plan(23);

-- Accounts not activated below wait outside, as in the invite-only mode.
update public.app_settings set value = '"invite_only"' where key = 'signup_mode';

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@example.com');
update public.profiles set status = 'active' where id = '11111111-1111-1111-1111-111111111111';

-- Added by a person before the seed, without an Open Library id.
insert into public.works (id, title) values ('aaaaaaaa-0000-0000-0000-000000000001', 'La tàna di Zorfo');
insert into public.authors (id, name, sort_name) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'Ada Muskio', 'Muskio, Ada');
insert into public.work_authors (work_id, author_id, position) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 0);
insert into public.editions (work_id, title, isbn13) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'La tàna di Zorfo', '9788845292613');

create temporary table batch as select '[
  {"ol": "OL900000001W", "title": "Il bosco di Zorfo", "first_published_year": 1980, "description": "Funghi.", "popularity": 50,
   "authors": [{"ol": "OL900000001A", "name": "Luca Lykene", "sort_name": "Lykene, Luca", "alternate_names": ["L. Lichen"]}],
   "editions": [
     {"ol": "OL900000001M", "title": "Il bosco di Zorfo", "isbn13": "9788800000015", "language": "it", "publisher": "Sottobosco", "published_year": 2001, "page_count": 200, "cover_id": "7"},
     {"ol": "OL900000002M", "title": "The Wood of Zorfo", "isbn13": "9780306406157", "language": "en"}]},
  {"ol": "OL900000002W", "title": "Zorfo", "popularity": 5,
   "authors": [{"ol": "OL900000001A", "name": "Luca Lykene", "sort_name": "Lykene, Luca", "alternate_names": []}],
   "editions": [{"ol": "OL900000003M", "title": "Zorfo", "isbn13": "9780140449136"},
                {"ol": "OL900000007M", "title": "Zorfo bis", "isbn13": "9780140449136"}]},
  {"ol": "OL900000003W", "title": "Ritorno da Zorfo", "popularity": 900,
   "authors": [{"ol": "OL900000002A", "name": "Marta Felce", "sort_name": "Felce, Marta", "alternate_names": []}],
   "editions": [{"ol": "OL900000004M", "title": "Ritorno da Zorfo", "isbn13": "9791200000000"}]},
  {"ol": "OL900000004W", "title": "LA TANA DI ZORFO", "popularity": 1,
   "authors": [{"ol": "OL900000003A", "name": "A. Muskio", "sort_name": "Muskio, A.", "alternate_names": []}],
   "editions": []},
  {"ol": "OL900000005W", "title": "Altro titolo", "popularity": 1,
   "authors": [{"ol": "OL900000003A", "name": "A. Muskio", "sort_name": "Muskio, A.", "alternate_names": []}],
   "editions": [{"ol": "OL900000005M", "title": "Altro titolo", "isbn13": "9788845292613"}]},
  {"ol": "OL900000006W", "title": "Codice sbagliato", "popularity": 1,
   "authors": [{"ol": "OL900000004A", "name": "Bruno Spora", "sort_name": "Spora, Bruno", "alternate_names": []}],
   "editions": [{"ol": "OL900000006M", "title": "Codice sbagliato", "isbn13": "9788845292614"}]}
]'::jsonb as entries;

-- The ISBN of the third work is made valid here, so that the sample stays readable.
update batch set entries = jsonb_set(
  entries, '{2,editions,0,isbn13}',
  (select to_jsonb('979120000000' || d) from generate_series(0, 9) d where private.is_valid_isbn13('979120000000' || d))
);
update batch set entries = jsonb_set(
  entries, '{0,editions,0,isbn13}',
  (select to_jsonb('978880000001' || d) from generate_series(0, 9) d where private.is_valid_isbn13('978880000001' || d))
);

select is(
  (select private.seed_catalog(entries) from batch), '{"added": 3, "known": 2, "refused": 1}'::jsonb,
  'new works are added; a known title and author, a known ISBN and a bad entry are not'
);
select is(
  (select private.seed_catalog(entries) from batch), '{"added": 0, "known": 5, "refused": 1}'::jsonb,
  'running it again adds nothing'
);
select is(
  (select count(*) from public.authors where name = 'Luca Lykene'), 1::bigint, 'two works share their author'
);
select is_empty(
  $$ select 1 from public.works where title = 'Codice sbagliato'
     union all select 1 from public.authors where name = 'Bruno Spora' $$,
  'a refused entry leaves nothing behind'
);
select results_eq(
  $$ select e.metadata_status::text, e.cover_source::text, e.field_sources ->> 'publisher'
     from public.editions e join public.works w on w.id = e.work_id
     where w.title = 'Il bosco di Zorfo' order by e.title $$,
  $$ values ('complete', 'openlibrary', 'openlibrary'), ('incomplete', null, null) $$,
  'editions keep their cover, their sources and whether something is missing'
);
select is(
  (select title from public.works where id = 'aaaaaaaa-0000-0000-0000-000000000001'), 'La tàna di Zorfo',
  'what a person added is not touched'
);
select is(
  (select count(*) from public.editions where isbn13 = '9780140449136'), 1::bigint, 'an ISBN listed twice is added once'
);
select ok(
  not has_function_privilege('authenticated', 'private.seed_catalog(jsonb)', 'execute')
  and not has_function_privilege('service_role', 'private.seed_catalog(jsonb)', 'execute'),
  'nobody can seed through the API'
);

-- Searching, as Ada --------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select results_eq(
  $$ select title from public.search_works('zorfo') $$,
  $$ values ('Zorfo'), ('Il bosco di Zorfo'), ('Ritorno da Zorfo'), ('La tàna di Zorfo') $$,
  'the exact title first, then those in the reader''s language, then the best known'
);
update public.profiles set locale = 'en' where id = '11111111-1111-1111-1111-111111111111';
select results_eq(
  $$ select title from public.search_works('zorfo lykene') $$, $$ values ('Il bosco di Zorfo'), ('Zorfo') $$,
  'the language is the one of the reader''s profile'
);
update public.profiles set locale = 'it' where id = '11111111-1111-1111-1111-111111111111';
select results_eq(
  $$ select title from public.search_works('zorfo lykene bosco') $$, $$ values ('Il bosco di Zorfo') $$,
  'words may be split between title and author, in any order'
);
select results_eq(
  $$ select title from public.search_works('wood zorfo lichen') $$, $$ values ('Il bosco di Zorfo') $$,
  'edition titles and alternate names count too'
);
select results_eq(
  $$ select title from public.search_works('  TANA   di zorfo ') $$, $$ values ('La tàna di Zorfo') $$,
  'spaces, case and accents do not matter'
);
select results_eq(
  $$ select title from public.search_works('ritorno da zofro') $$, $$ values ('Ritorno da Zorfo') $$,
  'a typo still finds the book'
);
select results_eq(
  $$ select title from public.search_works('il') $$, $$ values ('Il bosco di Zorfo') $$,
  'two letters find the titles that begin with that word'
);
select is_empty($$ select 1 from public.search_works('zorfo inesistentissimo') $$, 'every word is needed');
select is_empty($$ select 1 from public.search_works('%') $$, 'one character returns nothing');
select is_empty($$ select 1 from public.search_works('%%') $$, 'wildcards are plain characters');
select is_empty($$ select 1 from public.search_works('__ \') $$, 'so are underscores and backslashes');
select is((select count(*) from public.search_works('zorfo', 2)), 2::bigint, 'the number of results is respected');
select is((select count(*) from public.search_works(null)), 0::bigint, 'no query, no results');

set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select is_empty($$ select 1 from public.search_works('zorfo') $$, 'a pending account finds nothing');
select is_empty($$ select 1 from private.search_works('zorfo', 5) $$, 'not even calling the private function');

select * from finish();

rollback;
