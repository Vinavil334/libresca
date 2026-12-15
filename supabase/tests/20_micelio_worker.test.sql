-- The Micelio's worker (F3.2): its role reaches only the micelio functions, the signals
-- leave out inactive accounts and flag private rows, candidates are replaced in one go and
-- each person reads only their own. Invented accounts and books only.
begin;

select plan(17);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carla@example.com');
update public.profiles set status = 'active';
update public.profiles set status = 'suspended' where id = '33333333-3333-3333-3333-333333333333';
update public.profiles set helps_friend_recommendations = false where id = '22222222-2222-2222-2222-222222222222';
insert into public.friendships (user_low, user_high, status, requested_by) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'accepted', '11111111-1111-1111-1111-111111111111'),
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'accepted', '11111111-1111-1111-1111-111111111111');
insert into public.works (id, title) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Seta'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Stoner');
insert into public.editions (id, work_id, title) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Seta');
insert into public.readings (user_id, work_id, status, rating_quarter, visibility) values
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'read', 18, 'private'),
  ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000002', 'read', 20, 'friends'),
  ('33333333-3333-3333-3333-333333333333', 'aaaaaaaa-0000-0000-0000-000000000002', 'read', 4, 'friends');
insert into public.copies (owner_id, edition_id, is_lendable) values
  ('22222222-2222-2222-2222-222222222222', 'bbbbbbbb-0000-0000-0000-000000000001', true);
insert into public.spores (from_user, to_user, work_id) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000002');

-- The app's roles cannot reach the worker's functions.
set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';
select throws_ok($$ select * from micelio.readings() $$, '42501', null, 'a signed-in account cannot read the signals');
select throws_ok(
  $$ select micelio.replace_candidates('m0', '[]') $$, '42501', null, 'nor write candidates'
);
select throws_ok(
  $$ insert into public.reco_candidates (user_id, work_id, score, reasons, model_version)
     values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000002', 1, '[{"type":"in_pantry"}]', 'm0') $$,
  '42501', null, 'nor insert them directly'
);

-- The worker's role: only the micelio functions, no table.
reset role;
select ok(
  not has_table_privilege('micelio_worker', 'public.readings', 'select')
  and not has_table_privilege('micelio_worker', 'public.reco_candidates', 'select,insert,delete'),
  'the worker reads and writes no table directly'
);
select ok(
  has_function_privilege('micelio_worker', 'micelio.readings()', 'execute')
  and has_function_privilege('micelio_worker', 'micelio.replace_candidates(text, jsonb)', 'execute'),
  'but calls the micelio functions'
);
select results_eq(
  $$ select id::text, helps_friends from micelio.people() order by id $$,
  $$ values ('11111111-1111-1111-1111-111111111111', true), ('22222222-2222-2222-2222-222222222222', false) $$,
  'people: active accounts only, with their choice about helping friends'
);
select results_eq(
  $$ select user_low::text, user_high::text from micelio.friendships() $$,
  $$ values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222') $$,
  'friendships: only between active accounts'
);
select results_eq(
  $$ select user_id::text, rating_quarter::int, shared from micelio.readings() order by user_id $$,
  $$ values ('11111111-1111-1111-1111-111111111111', 18, false), ('22222222-2222-2222-2222-222222222222', 20, true) $$,
  'readings: private rows are flagged, suspended accounts are left out'
);
select results_eq(
  $$ select owner_id::text, work_id::text, is_lendable, on_loan, shared from micelio.copies() $$,
  $$ values ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001', true, false, true) $$,
  'copies: by work, with whether they travel'
);
select results_eq(
  $$ select user_id::text, work_id::text from micelio.exclusions() $$,
  $$ values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000002') $$,
  'exclusions: the spores received'
);

select is(
  micelio.replace_candidates('m0-test', '[
    {"user_id": "11111111-1111-1111-1111-111111111111", "work_id": "aaaaaaaa-0000-0000-0000-000000000002", "score": 1.5,
     "reasons": [{"type": "friend_loved", "friend_id": "22222222-2222-2222-2222-222222222222", "rating_quarter": 20, "similar_taste": false}]},
    {"user_id": "22222222-2222-2222-2222-222222222222", "work_id": "aaaaaaaa-0000-0000-0000-000000000001", "score": 0.5,
     "reasons": [{"type": "in_pantry"}]},
    {"user_id": "33333333-3333-3333-3333-333333333333", "work_id": "aaaaaaaa-0000-0000-0000-000000000001", "score": 0.5,
     "reasons": [{"type": "in_pantry"}]}
  ]'),
  2,
  'the worker writes candidates, skipping inactive accounts'
);
select is(
  micelio.replace_candidates('m0-test', '[
    {"user_id": "11111111-1111-1111-1111-111111111111", "work_id": "aaaaaaaa-0000-0000-0000-000000000001", "score": 2,
     "reasons": [{"type": "in_pantry"}], "sources": ["m0"]}
  ]'),
  1,
  'a new run replaces the whole list of that model'
);
select throws_ok(
  $$ select micelio.replace_candidates('m0-test', '[{"user_id": "11111111-1111-1111-1111-111111111111",
     "work_id": "aaaaaaaa-0000-0000-0000-000000000001", "score": 2, "reasons": []}]') $$,
  '23514', null, 'a candidate without reasons is refused'
);

select results_eq(
  $$ select user_id::text, work_id::text, model_version from public.reco_candidates $$,
  $$ values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'm0-test') $$,
  'only the last run is kept'
);

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';
select is((select count(*)::int from public.reco_candidates), 1, 'Ada reads her candidates');
set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select is((select count(*)::int from public.reco_candidates), 0, 'Bruno does not read Ada''s');
select throws_ok(
  $$ delete from public.reco_candidates $$, '42501', null, 'and nobody deletes them from the app'
);

select * from finish();

rollback;
