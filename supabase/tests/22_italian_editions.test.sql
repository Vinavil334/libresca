-- F1.15: private.works_without_italian_edition() and private.add_italian_editions().
begin;
select plan(13);

insert into public.works (id, title, popularity, field_sources) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'The Mushroom Wood', 900000, '{"title": "openlibrary"}'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Zorfo', 800000, '{"title": "openlibrary"}'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'The Corrected Title', 700000, '{"title": "user"}'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'Added by a person', 0, '{"title": "openlibrary"}');
insert into public.authors (id, name, sort_name, alternate_names)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'Ada Muskio', 'Muskio, Ada', '{A. Muskio}');
insert into public.work_authors (work_id, author_id, position)
select id, 'bbbbbbbb-0000-0000-0000-000000000001', 0 from public.works where id::text like 'aaaaaaaa-%';
insert into public.editions (work_id, title, isbn13, language) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'The Mushroom Wood: A Novel', '9780306406157', 'en'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Zorfo', '9788804668237', 'it');

select results_eq(
  $$ select id, titles, author, author_names from private.works_without_italian_edition(2) $$,
  $$ values
    ('aaaaaaaa-0000-0000-0000-000000000001'::uuid, '{The Mushroom Wood,The Mushroom Wood: A Novel}'::text[],
      'Ada Muskio', '{Ada Muskio,A. Muskio}'::text[]),
    ('aaaaaaaa-0000-0000-0000-000000000003'::uuid, '{The Corrected Title}'::text[],
      'Ada Muskio', '{Ada Muskio,A. Muskio}'::text[]) $$,
  'the seeded works without an Italian edition, best known first'
);

select is(
  private.add_italian_editions($$[
    {"work": "aaaaaaaa-0000-0000-0000-000000000001", "editions": [
      {"bid": "IT\\ICCU\\XXX\\1", "title": "Il bosco dei funghi", "isbn13": "9788806219352", "publisher": "Muffa",
       "published_year": 2022, "page_count": 301},
      {"bid": "IT\\ICCU\\XXX\\2", "title": "Il bosco dei funghi", "isbn13": "9788806031329"},
      {"bid": "IT\\ICCU\\XXX\\3", "title": "Il bosco dei funghi", "isbn13": "9788806031320"}
    ]},
    {"work": "aaaaaaaa-0000-0000-0000-000000000003", "editions": [
      {"bid": "IT\\ICCU\\XXX\\4", "title": "Un altro titolo", "isbn13": "9788804598893"}
    ]},
    {"work": "aaaaaaaa-0000-0000-0000-000000000004", "editions": [
      {"bid": "IT\\ICCU\\XXX\\5", "title": "Zorfo", "isbn13": "9788804668237"}
    ]},
    {"work": "aaaaaaaa-0000-0000-0000-000000000099", "editions": []}
  ]$$::jsonb),
  '{"works": 2, "editions": 3, "refused": 1, "elsewhere": 1}'::jsonb,
  'a wrong ISBN is refused alone, a known one stays where it is, an unknown work is skipped'
);
select is((select title from public.works where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  'Il bosco dei funghi', 'the work takes its Italian title');
select is((select field_sources ->> 'title' from public.works where id = 'aaaaaaaa-0000-0000-0000-000000000001'),
  'sbn', 'and says where it comes from');
select is((select title from public.works where id = 'aaaaaaaa-0000-0000-0000-000000000003'),
  'The Corrected Title', 'a title corrected by a person stays');
select is((select title from public.works where id = 'aaaaaaaa-0000-0000-0000-000000000004'),
  'Added by a person', 'no new edition, no new title');
select results_eq(
  $$ select e.language, e.publisher, e.page_count, e.metadata_status::text, x.value
     from public.editions e join public.external_ids x on x.edition_id = e.id where e.isbn13 = '9788806219352' $$,
  $$ values ('it', 'Muffa', 301, 'complete', 'IT\ICCU\XXX\1') $$,
  'the edition keeps its data and its SBN id'
);
select is((select work_id from public.editions where isbn13 = '9788804668237'),
  'aaaaaaaa-0000-0000-0000-000000000002'::uuid, 'an edition never moves to another work');
select is((select count(*) from private.italian_edition_checks where work_id::text like 'aaaaaaaa-%'), 3::bigint,
  'every work asked about is remembered');
select is_empty(
  $$ select id from private.works_without_italian_edition(100000) where id::text like 'aaaaaaaa-%' $$,
  'and not asked again'
);
update private.italian_edition_checks set checked_at = now() - interval '4 months'
where work_id = 'aaaaaaaa-0000-0000-0000-000000000004';
update public.works set popularity = 1 where id = 'aaaaaaaa-0000-0000-0000-000000000004';
select results_eq(
  $$ select id from private.works_without_italian_edition(100000) where id::text like 'aaaaaaaa-%' $$,
  $$ values ('aaaaaaaa-0000-0000-0000-000000000004'::uuid) $$,
  'until some months have passed'
);

set local role authenticated;
select throws_ok($$ select private.add_italian_editions('[]') $$, '42501', null, 'people cannot add editions this way');
select throws_ok($$ select * from private.italian_edition_checks $$, '42501', null, 'nor read the checks');

select * from finish();
rollback;
