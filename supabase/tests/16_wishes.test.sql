-- Wishes (F2.7): the owner writes them, friends read the 'friends' ones through
-- friend_wishes(), strangers and waiting accounts read nothing, a copy fulfils a wish.
-- Invented accounts and books only.
begin;

select plan(16);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carla@example.com');
update public.profiles set status = 'active';
-- Ada and Bruno are friends; Carla is a stranger.
insert into public.friendships (user_low, user_high, status, requested_by) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'accepted', '11111111-1111-1111-1111-111111111111');
insert into public.works (id, title) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Seta'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Il diario segreto'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'Stoner');
insert into public.editions (id, work_id, title) values
  ('bbbbbbbb-0000-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000003', 'Stoner');

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.wishes (work_id, note, priority) values ('aaaaaaaa-0000-0000-0000-000000000001', 'L''edizione rilegata', 1) $$,
  'the owner wishes for a book'
);
select lives_ok(
  $$ insert into public.wishes (work_id, visibility) values ('aaaaaaaa-0000-0000-0000-000000000002', 'private') $$,
  'and for one only for herself'
);
select lives_ok(
  $$ insert into public.wishes (work_id) values ('aaaaaaaa-0000-0000-0000-000000000003') $$,
  'and for a third'
);
select results_eq(
  $$ select visibility::text from public.wishes where work_id = 'aaaaaaaa-0000-0000-0000-000000000003' $$,
  $$ values ('friends') $$,
  'new wishes take the default visibility'
);
select throws_ok(
  $$ insert into public.wishes (work_id) values ('aaaaaaaa-0000-0000-0000-000000000001') $$,
  '23505', null, 'one wish per book'
);
select throws_ok(
  $$ insert into public.wishes (user_id, work_id) values ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000002') $$,
  '42501', null, 'nobody wishes on behalf of someone else'
);
select throws_ok(
  $$ insert into public.wishes (work_id, priority) values ('aaaaaaaa-0000-0000-0000-000000000002', 5) $$,
  '23514', null, 'priority is a wish or "ci tiene molto"'
);
select lives_ok(
  $$ insert into public.copies (edition_id) values ('bbbbbbbb-0000-0000-0000-000000000003') $$,
  'Ada gets Stoner'
);
select results_eq(
  $$ select w.work_id from public.wishes w order by w.work_id $$,
  $$ values ('aaaaaaaa-0000-0000-0000-000000000001'::uuid), ('aaaaaaaa-0000-0000-0000-000000000002'::uuid) $$,
  'the copy fulfils the wish'
);

-- Bruno, a friend ------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select is_empty($$ select 1 from public.wishes $$, 'a friend does not read the table');
select results_eq(
  $$ select work_id, note, priority from public.friend_wishes() $$,
  $$ values ('aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'L''edizione rilegata', 1::smallint) $$,
  'but reads the friends wishes, not the private one'
);
select is_empty(
  $$ update public.wishes set note = 'mio' returning 1 $$,
  'and changes nothing'
);

-- Carla, a stranger ------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';
select is_empty($$ select 1 from public.friend_wishes() $$, 'a stranger reads no wish');
select is_empty($$ delete from public.wishes returning 1 $$, 'nor deletes any');

-- A waiting account -----------------------------------------------------------------------

reset role;
update public.profiles set status = 'pending' where id = '22222222-2222-2222-2222-222222222222';
set local role authenticated;
set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select is_empty($$ select 1 from public.friend_wishes() $$, 'a waiting account reads nothing');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$ select * from public.friend_wishes() $$, '42501', null, 'visitors cannot list wishes');

select * from finish();

rollback;
