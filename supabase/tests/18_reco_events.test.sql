-- The interaction log (F2.9): readings and spores write their events, a person logs only
-- "shown" and "opened" for themselves, nobody reads or changes anyone else's log.
-- Invented accounts and books only.
begin;

select plan(12);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@example.com');
update public.profiles set status = 'active';
insert into public.friendships (user_low, user_high, status, requested_by) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'accepted', '11111111-1111-1111-1111-111111111111');
insert into public.works (id, title) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Seta'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Stoner');

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.readings (work_id, status) values ('aaaaaaaa-0000-0000-0000-000000000001', 'want') $$,
  'Ada puts Seta in the Dispensa'
);
select lives_ok($$ update public.readings set status = 'reading', started_on = current_date $$, 'starts it');
select lives_ok($$ update public.readings set status = 'read', finished_on = current_date $$, 'and finishes it');
select results_eq(
  $$ select event::text, surface::text from public.reco_events order by id $$,
  $$ values ('saved', null), ('started', null), ('finished', null) $$,
  'each step is logged'
);
select lives_ok(
  $$ insert into public.reco_events (work_id, event, surface) values ('aaaaaaaa-0000-0000-0000-000000000002', 'opened', 'bosco_feed') $$,
  'the app logs a book opened from the feed'
);
select throws_ok(
  $$ insert into public.reco_events (work_id, event) values ('aaaaaaaa-0000-0000-0000-000000000002', 'finished') $$,
  '42501', null, 'but not the events the triggers write'
);
select throws_ok(
  $$ insert into public.reco_events (user_id, work_id, event) values ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000002', 'shown') $$,
  '42501', null, 'nor for someone else'
);
select throws_ok($$ update public.reco_events set event = 'dismissed' $$, '42501', null, 'nobody changes the log');
select throws_ok($$ delete from public.reco_events $$, '42501', null, 'nor deletes from it');

select is(
  public.send_spores('aaaaaaaa-0000-0000-0000-000000000002', array['22222222-2222-2222-2222-222222222222']::uuid[]),
  1, 'Ada sends Bruno a spore'
);

set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select is(public.answer_spore((select id from public.spores), 'dismiss'), true, 'Bruno: "Non fa per me"');
select results_eq(
  $$ select event::text, surface::text from public.reco_events $$,
  $$ values ('dismissed', 'spore') $$,
  'Bruno sees only his own log, with the spore dismissed'
);

select * from finish();

rollback;
