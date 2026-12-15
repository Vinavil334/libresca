-- Friends in common (F2.3): a count for each linked person, nothing for strangers,
-- suspended friends left out. Invented accounts only.
begin;

select plan(5);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carla@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'dario@example.com'),
  ('55555555-5555-5555-5555-555555555555', 'elsa@example.com');
update public.profiles set status = 'active';

-- Ada: friends with Bruno, Carla and Dario. Elsa knocks at Ada's door.
-- Bruno: friends with Carla and Dario. Elsa: friends with Bruno and Carla.
insert into public.friendships (user_low, user_high, status, requested_by) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'accepted', '11111111-1111-1111-1111-111111111111'),
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'accepted', '11111111-1111-1111-1111-111111111111'),
  ('11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444444', 'accepted', '11111111-1111-1111-1111-111111111111'),
  ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555555', 'pending', '55555555-5555-5555-5555-555555555555'),
  ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'accepted', '22222222-2222-2222-2222-222222222222'),
  ('22222222-2222-2222-2222-222222222222', '44444444-4444-4444-4444-444444444444', 'accepted', '22222222-2222-2222-2222-222222222222'),
  ('22222222-2222-2222-2222-222222222222', '55555555-5555-5555-5555-555555555555', 'accepted', '22222222-2222-2222-2222-222222222222'),
  ('33333333-3333-3333-3333-333333333333', '55555555-5555-5555-5555-555555555555', 'accepted', '33333333-3333-3333-3333-333333333333');

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select results_eq(
  $$ select other_id, mutual from public.mutual_friend_counts() order by other_id $$,
  $$ values
     ('22222222-2222-2222-2222-222222222222'::uuid, 2),
     ('33333333-3333-3333-3333-333333333333'::uuid, 1),
     ('44444444-4444-4444-4444-444444444444'::uuid, 1),
     ('55555555-5555-5555-5555-555555555555'::uuid, 2) $$,
  'each friend and each request gets the number of friends in common'
);

set local request.jwt.claims = '{"sub": "44444444-4444-4444-4444-444444444444", "role": "authenticated"}';
select results_eq(
  $$ select other_id, mutual from public.mutual_friend_counts() order by other_id $$,
  $$ values
     ('11111111-1111-1111-1111-111111111111'::uuid, 1),
     ('22222222-2222-2222-2222-222222222222'::uuid, 1) $$,
  'strangers (Carla, Elsa) are not listed'
);

reset role;
update public.profiles set status = 'suspended' where id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';
select results_eq(
  $$ select mutual from public.mutual_friend_counts() where other_id = '55555555-5555-5555-5555-555555555555' $$,
  $$ values (1) $$,
  'a suspended friend no longer counts'
);

reset role;
update public.profiles set status = 'pending' where id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
select is_empty($$ select 1 from public.mutual_friend_counts() $$, 'a waiting account gets nothing');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$ select * from public.mutual_friend_counts() $$, '42501', null, 'visitors cannot call it');

select * from finish();

rollback;
