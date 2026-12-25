-- F1.18: covers from Inventaire and Hardcover. Invented books only.
begin;
select plan(9);

insert into public.works (id, title, popularity) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Zorfo', 2147000001),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'La tana', 2147000000),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'The Mushroom Wood', 2147000002);
insert into public.editions (work_id, title, isbn13, language, cover_source, cover_id) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Zorfo', '9788806219352', 'it', null, null),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Zorfo, in English', '9780306406157', 'en', 'openlibrary', '7'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'La tana', '9788806031329', 'it', null, null),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'The Mushroom Wood', '9783161484100', 'en', null, null),
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Zorfo, en français', '9782070368228', 'fr', null, null);

select results_eq(
  $$ select * from private.isbns_without_cover(3) $$,
  $$ values ('9788806219352'), ('9788806031329'), ('9783161484100') $$,
  'Italian editions first, best known first, then works with no cover; a foreign edition of a work with one is left out'
);

select ok(private.is_cover_id('hardcover', 'edition/123/ab-c_1.jpeg'), 'a path on the image host');
select ok(not private.is_cover_id('hardcover', '../secret.jpg'), 'never one that climbs');
select ok(not private.is_cover_id('inventaire', 'zz'), 'nor something that is not a hash');
select ok(not private.is_cover_id('upload', 'x'), 'a photo has no source id');

select is(
  private.fill_covers('inventaire', $$[
    {"isbn13": "9788806219352", "cover_id": "d4ae0d6d0ddf6fffe8bde8bba9d8a7d2ff2c362b"},
    {"isbn13": "9788806031329", "cover_id": "not a hash"},
    {"isbn13": "9780306406157", "cover_id": "d4ae0d6d0ddf6fffe8bde8bba9d8a7d2ff2c362b"}
  ]$$), 1, 'only a good id, only where there is no cover');
select results_eq(
  $$ select cover_source::text, cover_id from public.editions where isbn13 in ('9780306406157', '9788806219352') order by isbn13 $$,
  $$ values ('openlibrary', '7'), ('inventaire', 'd4ae0d6d0ddf6fffe8bde8bba9d8a7d2ff2c362b') $$,
  'the cover that was there stays');
select throws_ok(
  $$ update public.editions set cover_source = 'hardcover', cover_id = null where isbn13 = '9788806031329' $$,
  '23514', null, 'a source needs its id');
select ok(
  not has_function_privilege('authenticated', 'private.fill_covers(public.cover_source, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'private.isbns_without_cover(integer)', 'execute'),
  'accounts cannot call the functions of the loader');

select * from finish();
rollback;
