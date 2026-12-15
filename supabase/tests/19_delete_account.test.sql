-- Deleting an account (F2.10): everything personal goes, the catalog stays without the
-- name, a book lent to the deleted person stays in the lender's Prestiti under their name.
-- Invented accounts and books only.
begin;

select plan(14);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@example.com');
update public.profiles set status = 'active';
update public.profiles set display_name = 'Bruno' where id = '22222222-2222-2222-2222-222222222222';
insert into public.friendships (user_low, user_high, status, requested_by) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'accepted', '11111111-1111-1111-1111-111111111111');
insert into public.works (id, title, created_by) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Seta', '22222222-2222-2222-2222-222222222222'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Stoner', '11111111-1111-1111-1111-111111111111');
insert into public.editions (id, work_id, title, created_by) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Seta', '22222222-2222-2222-2222-222222222222'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000002', 'Stoner', '11111111-1111-1111-1111-111111111111');
insert into public.copies (id, owner_id, edition_id) values
  ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'bbbbbbbb-0000-0000-0000-000000000002'),
  ('cccccccc-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'bbbbbbbb-0000-0000-0000-000000000001');
insert into public.readings (user_id, work_id, status) values
  ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000001', 'want');
insert into public.wishes (user_id, work_id) values
  ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000002');
-- Ada lent Stoner to Bruno; Bruno also sent Ada a spore.
insert into public.loans (copy_id, lender_id, borrower_id, status, lent_on) values
  ('cccccccc-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'lent', current_date - 10);
insert into public.spores (from_user, to_user, work_id) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$ select public.delete_own_account() $$, '42501', null, 'a visitor deletes nothing');

set local role authenticated;
set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select is(public.delete_own_account(), true, 'Bruno deletes his account');

reset role;
select is_empty($$ select 1 from auth.users where id = '22222222-2222-2222-2222-222222222222' $$, 'the sign-in is gone');
select is_empty($$ select 1 from public.profiles where id = '22222222-2222-2222-2222-222222222222' $$, 'and the profile');
select is_empty($$ select 1 from public.copies where owner_id = '22222222-2222-2222-2222-222222222222' $$, 'his copies');
select is_empty($$ select 1 from public.readings where user_id = '22222222-2222-2222-2222-222222222222' $$, 'his readings');
select is_empty($$ select 1 from public.wishes where user_id = '22222222-2222-2222-2222-222222222222' $$, 'his wishes');
select is_empty($$ select 1 from public.friendships $$, 'his friendships');
select is_empty($$ select 1 from public.spores $$, 'his spores');
select is_empty($$ select 1 from public.reco_events where user_id = '22222222-2222-2222-2222-222222222222' $$, 'his log');
select results_eq(
  $$ select title, created_by from public.works order by title $$,
  $$ values ('Seta', null::uuid), ('Stoner', '11111111-1111-1111-1111-111111111111'::uuid) $$,
  'the catalog stays, without his name'
);
select results_eq(
  $$ select borrower_id, borrower_name, status::text from public.loans $$,
  $$ values (null::uuid, 'Bruno', 'lent') $$,
  'Ada still knows Stoner is at Bruno''s'
);

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';
select results_eq(
  $$ select borrower_name from public.list_loans() $$,
  $$ values ('Bruno') $$,
  'and sees it in her Prestiti'
);
select isnt_empty($$ select 1 from public.copies $$, 'her own books are untouched');

select * from finish();

rollback;
