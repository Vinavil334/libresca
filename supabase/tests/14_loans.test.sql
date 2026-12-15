-- Loans (F2.5): requests only from friends for lendable shared copies, one trip at a
-- time, every step by the right person. Invented accounts and books only.
begin;

select plan(33);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@example.com'),
  ('33333333-3333-3333-3333-333333333333', 'carla@example.com'),
  ('55555555-5555-5555-5555-555555555555', 'elsa@example.com');
update public.profiles set status = 'active';
-- Ada is friends with Bruno and Elsa; Carla is a stranger.
insert into public.friendships (user_low, user_high, status, requested_by) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'accepted', '11111111-1111-1111-1111-111111111111'),
  ('11111111-1111-1111-1111-111111111111', '55555555-5555-5555-5555-555555555555', 'accepted', '11111111-1111-1111-1111-111111111111');

insert into public.works (id, title) values ('aaaaaaaa-0000-0000-0000-000000000001', 'Seta');
insert into public.editions (id, work_id, title)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Seta');
insert into public.copies (id, owner_id, edition_id, visibility, is_lendable) values
  ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000001', 'friends', true),
  ('cccccccc-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000001', 'friends', false),
  ('cccccccc-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000001', 'private', false);

set local role authenticated;

-- Bruno asks ------------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

select lives_ok(
  $$ select public.request_loan('cccccccc-0000-0000-0000-000000000001', '  Me lo presti per le vacanze?  ') $$,
  'a friend asks for a lendable shared copy'
);
select results_eq(
  $$ select status::text, note, borrower_id from public.loans $$,
  $$ values ('requested', 'Me lo presti per le vacanze?', '22222222-2222-2222-2222-222222222222'::uuid) $$,
  'the request is saved with the note trimmed'
);
select throws_ok(
  $$ select public.request_loan('cccccccc-0000-0000-0000-000000000001') $$,
  '23505', null, 'once at a time'
);
select throws_ok(
  $$ select public.request_loan('cccccccc-0000-0000-0000-000000000002') $$,
  'P0002', null, 'not a copy that is not lent'
);
select throws_ok(
  $$ select public.request_loan('cccccccc-0000-0000-0000-000000000003') $$,
  'P0002', null, 'not a copy only its owner sees'
);
select is(
  public.answer_loan((select id from public.loans), true),
  false,
  'the borrower cannot say yes for the lender'
);
select throws_ok(
  $$ insert into public.loans (copy_id, lender_id, borrower_id, status, requested_at)
     values ('cccccccc-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'lent', now()) $$,
  '42501', null, 'nobody writes the table directly'
);

-- Carla, a stranger ------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';

select throws_ok(
  $$ select public.request_loan('cccccccc-0000-0000-0000-000000000001') $$,
  'P0002', null, 'a stranger cannot ask'
);
select is_empty($$ select 1 from public.loans $$, 'nor read the loans of others');
select is_empty($$ select 1 from public.list_loans() $$, 'nor list them');

-- Ada answers ------------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select is(public.answer_loan((select id from public.loans), true, current_date + 30), true, 'the lender says yes');
select results_eq(
  $$ select status::text, due_on - current_date from public.loans $$,
  $$ values ('accepted', 30) $$,
  'the copy is to hand over, with the return date'
);
select is(public.return_loan((select id from public.loans)), false, 'a copy not handed over cannot come back');

-- Elsa, another friend, finds it travelling ------------------------------------------------

set local request.jwt.claims = '{"sub": "55555555-5555-5555-5555-555555555555", "role": "authenticated"}';

select results_eq(
  $$ select on_loan from public.friend_copies() where id = 'cccccccc-0000-0000-0000-000000000001' $$,
  $$ values (true) $$,
  'friends see that the copy is travelling'
);
select throws_ok(
  $$ select public.request_loan('cccccccc-0000-0000-0000-000000000001') $$,
  '55000', null, 'and cannot ask for it meanwhile'
);
select is_empty($$ select 1 from public.loans $$, 'nor read a loan they are not part of');

-- Bruno sees his loan ---------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

select results_eq(
  $$ select status::text, work_id, lender_id from public.list_loans() $$,
  $$ values ('accepted', 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, '11111111-1111-1111-1111-111111111111'::uuid) $$,
  'the borrower lists the loan with its book and its lender'
);
select is(public.hand_over_loan((select id from public.loans)), false, 'only the lender hands it over');

-- The trip -------------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select is(public.hand_over_loan((select id from public.loans), current_date - 1), true, '"L''ho dato"');
select results_eq(
  $$ select status::text, lent_on from public.loans $$,
  $$ values ('lent', current_date - 1) $$,
  'the copy is travelling since yesterday'
);
select is(public.remind_loan((select id from public.loans)), true, '"Ricordalo a Bruno"');
select is(public.remind_loan((select id from public.loans)), false, 'only once');
select throws_ok(
  $$ select public.lend_copy('cccccccc-0000-0000-0000-000000000001', borrower_name => 'Sara') $$,
  '23505', null, 'a copy travels to one person at a time'
);
select is(public.return_loan((select id from public.loans)), true, '"È tornato"');
select results_eq(
  $$ select status::text, returned_on from public.loans $$,
  $$ values ('returned', current_date) $$,
  'the copy is home'
);

-- Loans noted by hand ------------------------------------------------------------------------

select lives_ok(
  $$ select public.lend_copy('cccccccc-0000-0000-0000-000000000002', borrower_name => '  Sara  ') $$,
  'to someone outside the app, without dates'
);
select results_eq(
  $$ select borrower_name, lent_on is null from public.list_loans() where copy_id = 'cccccccc-0000-0000-0000-000000000002' $$,
  $$ values ('Sara', true) $$,
  'with the name trimmed'
);
select throws_ok(
  $$ select public.lend_copy('cccccccc-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', 'Sara') $$,
  '22023', null, 'a friend or a name, not both'
);
select throws_ok(
  $$ select public.lend_copy('cccccccc-0000-0000-0000-000000000003', '33333333-3333-3333-3333-333333333333') $$,
  'P0002', null, 'only to a friend in the app'
);

-- Asking again, withdrawing, "Non ora" -------------------------------------------------------

set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select lives_ok($$ select public.request_loan('cccccccc-0000-0000-0000-000000000001') $$, 'home again, it can be asked for');
select is(
  public.withdraw_loan_request((select id from public.loans where status = 'requested')),
  true,
  'the borrower withdraws the request'
);
select lives_ok($$ select public.request_loan('cccccccc-0000-0000-0000-000000000001') $$, 'and asks again');

set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';
select is(public.answer_loan((select id from public.loans where status = 'requested'), false), true, '"Non ora"');

select * from finish();

rollback;
