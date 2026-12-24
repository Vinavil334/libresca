-- Lucciole and the Bosco feed (F2.8): triggers write the notifications, only the recipient
-- reads them, "Non ora" and "Non fa per me" tell nobody, the feed shows only what friends show.
-- Invented accounts and books only.
begin;

select plan(25);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carla@example.com');
update public.profiles set status = 'active';
update public.profiles set display_name = 'Ada' where id = '11111111-1111-1111-1111-111111111111';
update public.profiles set display_name = 'Bruno' where id = '22222222-2222-2222-2222-222222222222';
insert into public.works (id, title) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Seta'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Il diario segreto');
insert into public.editions (id, work_id, title) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Seta');
insert into public.copies (id, owner_id, edition_id) values
  ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000001');

set local role authenticated;

-- Friendship ------------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select is(public.request_friendship('11111111-1111-1111-1111-111111111111'), 'requested', 'Bruno knocks');
select is(public.request_friendship('33333333-3333-3333-3333-333333333333'), 'requested', 'and knocks at Carla too');
select is_empty($$ select 1 from public.notifications $$, 'the one who asks gets nothing');

set local request.jwt.claims = '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';
select is(public.answer_friendship('22222222-2222-2222-2222-222222222222', false), true, 'Carla says "Non ora"');
select is_empty($$ select 1 from public.notifications $$, 'and the request leaves no lucciola');

set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';
select results_eq(
  $$ select kind::text, actor_name from public.list_notifications() $$,
  $$ values ('friend_request', 'Bruno') $$,
  'Ada gets a lucciola for the request'
);
select is(public.count_new_notifications(), 1, 'one new');
select is(public.answer_friendship('22222222-2222-2222-2222-222222222222', true), true, 'Ada says yes');
select is(public.count_new_notifications(), 0, 'and the request is seen');

set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select results_eq(
  $$ select kind::text, actor_name from public.list_notifications() $$,
  $$ values ('friend_accepted', 'Ada') $$,
  'Bruno hears that Ada said yes'
);

-- Loans -------------------------------------------------------------------------------------

select isnt(public.request_loan('cccccccc-0000-0000-0000-000000000001', 'Per le vacanze?'), null, 'Bruno asks for Seta');
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';
select results_eq(
  $$ select kind::text, work_title from public.list_notifications() limit 1 $$,
  $$ values ('loan_request', 'Seta') $$,
  'Ada gets the request with the book'
);
select is(public.answer_loan((select id from public.loans), true), true, 'Ada says yes');
select is(public.hand_over_loan((select id from public.loans), current_date - 200), true, 'and hands it over long ago');
select is(public.remind_loan((select id from public.loans)), true, '"Ricordalo a Bruno"');
select results_eq(
  $$ select kind::text from public.list_notifications() where kind = 'loan_calm' $$,
  $$ values ('loan_calm') $$,
  'a loan past three months is "con calma", once'
);
select is(
  (select count(*)::integer from public.list_notifications() where kind = 'loan_calm'), 1, 'not twice'
);

set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select results_eq(
  $$ select kind::text from public.list_notifications() where kind::text like 'loan%' order by kind $$,
  $$ values ('loan_accepted'), ('loan_reminder') $$,
  'Bruno hears the yes and the reminder'
);
select is(public.mark_notifications_seen(), 3, '"Segna come viste"');

-- Feed ---------------------------------------------------------------------------------------

reset role;
insert into public.readings (user_id, work_id, status, visibility) values
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'reading', 'friends'),
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000002', 'want', 'private');
set local role authenticated;
set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select results_eq(
  $$ select user_name, work_title, status::text from public.bosco_feed() $$,
  $$ values ('Ada', 'Seta', 'reading') $$,
  'the feed shows what a friend shows, not the private reading'
);

-- An import brings in a book finished years ago: it is not news, until Ada changes it.
reset role;
insert into public.works (id, title) values ('aaaaaaaa-0000-0000-0000-000000000003', 'Vecchia lettura');
insert into public.import_jobs (id, user_id, source, created_at) values
  ('dddddddd-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'goodreads', now() - interval '3 hours');
insert into public.import_rows (job_id, line, source_key, raw, status, work_id, updated_at) values
  ('dddddddd-0000-0000-0000-000000000001', 1, 'old', '{}', 'imported', 'aaaaaaaa-0000-0000-0000-000000000003', now() - interval '1 hour'),
  ('dddddddd-0000-0000-0000-000000000001', 2, 'seta', '{}', 'imported', 'aaaaaaaa-0000-0000-0000-000000000001', now() - interval '1 hour');
insert into public.readings (user_id, work_id, status, visibility, created_at, updated_at) values
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000003', 'read', 'friends',
   now() - interval '2 hours', now() - interval '2 hours');
set local role authenticated;
select results_eq(
  $$ select work_title from public.bosco_feed() $$,
  $$ values ('Seta') $$,
  'an imported reading stays out of the feed, one written by hand stays in'
);
reset role;
update public.readings set rating_quarter = 16 where work_id = 'aaaaaaaa-0000-0000-0000-000000000003';
set local role authenticated;
select is(
  (select count(*)::integer from public.bosco_feed() where work_title = 'Vecchia lettura'), 1,
  'once Ada rates it, it is news'
);

-- Many books at once leave room for the others.
reset role;
insert into public.works (id, title)
  select ('eeeeeeee-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'Libro ' || n from generate_series(1, 20) n;
insert into public.readings (user_id, work_id, status, visibility)
  select '11111111-1111-1111-1111-111111111111', ('eeeeeeee-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'want', 'friends'
  from generate_series(1, 20) n;
set local role authenticated;
select is((select count(*)::integer from public.bosco_feed()), 8, 'one friend takes at most eight places');

set local request.jwt.claims = '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';
select is_empty($$ select 1 from public.bosco_feed() $$, 'a stranger sees no feed');
select is_empty($$ select 1 from public.notifications $$, 'nor anyone else''s lucciole');

select * from finish();

rollback;
