-- Who sees what (F2.2): friends read 'friends' copies and readings, never 'private' ones,
-- never the notes of a copy; strangers and waiting accounts read nothing.
-- Invented accounts and books only.
begin;

select plan(24);

-- Accounts not activated below wait outside, as in the invite-only mode.
update public.app_settings set value = '"invite_only"' where key = 'signup_mode';

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carla@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'dario@example.com');
-- Ada, Bruno and Carla are active; Dario waits. Ada and Bruno are friends; Ada and Dario too.
update public.profiles set status = 'active'
where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333');
insert into public.friendships (user_low, user_high, status, requested_by) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'accepted', '11111111-1111-1111-1111-111111111111'),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444444', 'accepted', '11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'pending', '33333333-3333-3333-3333-333333333333');

insert into public.works (id, title) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Il bosco condiviso'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Il diario segreto');
insert into public.editions (id, work_id, title) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Il bosco condiviso'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000002', 'Il diario segreto');

-- Defaults --------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select results_eq(
  $$ select default_visibility::text, helps_friend_recommendations from public.profiles
     where id = '11111111-1111-1111-1111-111111111111' $$,
  $$ values ('friends', true) $$,
  'by default new books are for friends and help their recommendations'
);
select lives_ok(
  $$ insert into public.copies (id, edition_id, notes) values
     ('cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 'Dedica di nonna') $$,
  'Ada adds a copy without saying who sees it'
);
select results_eq(
  $$ select visibility::text from public.copies where id = 'cccccccc-0000-0000-0000-000000000001' $$,
  $$ values ('friends') $$,
  'it takes her default: friends'
);
select lives_ok(
  $$ update public.profiles set default_visibility = 'private' where id = '11111111-1111-1111-1111-111111111111' $$,
  'she changes her default to only her'
);
select throws_ok(
  $$ update public.profiles set default_visibility = 'public' where id = '11111111-1111-1111-1111-111111111111' $$,
  '23514', null, 'public is not offered before the opening'
);
select lives_ok(
  $$ insert into public.copies (id, edition_id) values
     ('cccccccc-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002') $$,
  'a new copy, without saying whether it is lent'
);
select results_eq(
  $$ select visibility::text, is_lendable from public.copies where id = 'cccccccc-0000-0000-0000-000000000002' $$,
  $$ values ('private', false) $$,
  'now takes the new default, and a copy only for its owner is not lent'
);
select results_eq(
  $$ update public.copies set is_lendable = true where id = 'cccccccc-0000-0000-0000-000000000002' returning is_lendable $$,
  $$ values (false) $$,
  'asking to lend it changes nothing while it is private'
);
select throws_ok(
  $$ update public.copies set visibility = 'public' where id = 'cccccccc-0000-0000-0000-000000000001' $$,
  '23514', null, 'nor made public yet'
);
select lives_ok(
  $$ insert into public.readings (work_id, status, finished_on, rating_quarter, review, visibility) values
     ('aaaaaaaa-0000-0000-0000-000000000001', 'read', '2024-03-18', 18, 'Labirintico.', 'friends'),
     ('aaaaaaaa-0000-0000-0000-000000000002', 'reading', null, null, null, default) $$,
  'two readings: one for friends, one with the default'
);
select results_eq(
  $$ select visibility::text from public.readings where work_id = 'aaaaaaaa-0000-0000-0000-000000000002' $$,
  $$ values ('private') $$,
  'a reading takes the default too'
);
select is_empty(
  $$ select 1 from public.friend_copies() where owner_id = '11111111-1111-1111-1111-111111111111' $$,
  'nobody is their own friend'
);

-- Bruno, a friend ------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

select results_eq(
  $$ select id, owner_id, work_id, is_lendable from public.friend_copies() $$,
  $$ values ('cccccccc-0000-0000-0000-000000000001'::uuid, '11111111-1111-1111-1111-111111111111'::uuid,
             'aaaaaaaa-0000-0000-0000-000000000001'::uuid, true) $$,
  'a friend sees the copy for friends, with its book'
);
select ok(
  pg_get_function_result('public.friend_copies()'::regprocedure) not like '%notes%',
  'friend_copies has no notes column'
);
select results_eq(
  $$ select work_id, rating_quarter::int, review from public.friend_readings() $$,
  $$ values ('aaaaaaaa-0000-0000-0000-000000000001'::uuid, 18, 'Labirintico.') $$,
  'a friend sees the reading for friends, with rating and notes, not the private one'
);
select is_empty(
  $$ select 1 from public.copies where owner_id = '11111111-1111-1111-1111-111111111111' $$,
  'the copies table itself stays owner-only'
);
select is_empty(
  $$ select 1 from public.readings where user_id = '11111111-1111-1111-1111-111111111111' $$,
  'and so does the readings table'
);
select is_empty(
  $$ update public.profiles set default_visibility = 'friends' where id = '11111111-1111-1111-1111-111111111111' returning 1 $$,
  'a friend never changes the other profile'
);

-- Carla, who only asked Bruno, and is a stranger to Ada -----------------------------------

set local request.jwt.claims = '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';

select is_empty($$ select 1 from public.friend_copies() $$, 'a stranger sees no copy');
select is_empty($$ select 1 from public.friend_readings() $$, 'nor any reading');

-- Dario, Ada's friend but still waiting ------------------------------------------------------

set local request.jwt.claims = '{"sub": "44444444-4444-4444-4444-444444444444", "role": "authenticated"}';

select is_empty($$ select 1 from public.friend_copies() $$, 'a waiting account sees nothing, even as a friend');

-- When Ada's account is suspended, her friends stop seeing her books ---------------------------

reset role;
update public.profiles set status = 'suspended' where id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

select is_empty($$ select 1 from public.friend_copies() $$, 'a suspended friend''s copies disappear');
select is_empty($$ select 1 from public.friend_readings() $$, 'and so do her readings');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$ select * from public.friend_copies() $$, '42501', null, 'visitors cannot call it');

select * from finish();

rollback;
