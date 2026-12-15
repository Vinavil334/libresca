-- Spores (F2.6): only to friends, one per recipient, each step by the recipient, the
-- Dispensa and the end of a reading move them, "Non fa per me" stays private.
-- Invented accounts and books only.
begin;

select plan(24);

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
insert into public.works (id, title) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Stoner'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'Seta');

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select is(
  public.send_spores('aaaaaaaa-0000-0000-0000-000000000001',
    array['22222222-2222-2222-2222-222222222222', '55555555-5555-5555-5555-555555555555', '22222222-2222-2222-2222-222222222222']::uuid[],
    '  Due righe: ti piacerà.  '),
  2,
  'one spore per friend, repeats counted once'
);
select throws_ok(
  $$ select public.send_spores('aaaaaaaa-0000-0000-0000-000000000001', array['33333333-3333-3333-3333-333333333333']::uuid[]) $$,
  'P0002', null, 'only to friends'
);
select throws_ok(
  $$ select public.send_spores('aaaaaaaa-0000-0000-0000-000000000001', array[]::uuid[]) $$,
  '22023', null, 'to someone'
);
select throws_ok(
  $$ insert into public.spores (from_user, to_user, work_id) values
     ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'aaaaaaaa-0000-0000-0000-000000000002') $$,
  '42501', null, 'nobody writes the table directly'
);
select is_empty($$ select 1 from public.spores $$, 'the sender does not read the table');
select results_eq(
  $$ select to_name, note, status::text from public.list_spores() order by to_name $$,
  $$ values ('bruno', 'Due righe: ti piacerà.', 'received'), ('elsa', 'Due righe: ti piacerà.', 'received') $$,
  'but lists what was sent, with the note trimmed'
);

-- Bruno answers ------------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

select results_eq(
  $$ select from_user, status::text from public.spores $$,
  $$ values ('11111111-1111-1111-1111-111111111111'::uuid, 'received') $$,
  'the recipient reads only their spore'
);
select ok(not exists (select 1 from public.list_spores() where to_user <> '22222222-2222-2222-2222-222222222222'), 'and does not see to whom else it went');
select is(public.answer_spore((select id from public.spores), 'save'), true, '"Mettilo in Dispensa"');
select results_eq(
  $$ select status::text from public.readings where work_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  $$ values ('want') $$,
  'the book is in the Dispensa'
);
select results_eq($$ select status::text from public.spores $$, $$ values ('saved') $$, 'and the spore follows');
select lives_ok(
  $$ update public.readings set status = 'read', finished_on = current_date where work_id = 'aaaaaaaa-0000-0000-0000-000000000001' $$,
  'Bruno finishes the book'
);
select results_eq($$ select status::text from public.spores $$, $$ values ('read') $$, 'the spore is read');
select is(public.answer_spore((select id from public.spores), 'thank', '  Grazie, bellissimo.  '), true, '"Di'' grazie"');
select results_eq(
  $$ select status::text, thanks_note from public.spores $$,
  $$ values ('thanked', 'Grazie, bellissimo.') $$,
  'with two lines'
);
select throws_ok(
  $$ select public.answer_spore((select id from public.spores), 'sing') $$,
  '22023', null, 'only known answers'
);

-- Elsa: "Non fa per me" --------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "55555555-5555-5555-5555-555555555555", "role": "authenticated"}';
select is(public.answer_spore((select id from public.spores), 'dismiss'), true, '"Non fa per me"');
select results_eq($$ select status::text from public.list_spores() $$, $$ values ('dismissed') $$, 'the recipient sees it');

set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';
select results_eq(
  $$ select to_name, status::text, thanks_note from public.list_spores() order by to_name $$,
  $$ values ('bruno', 'thanked', 'Grazie, bellissimo.'), ('elsa', 'received', null) $$,
  'the sender sees the thanks, and "Non fa per me" as received'
);
select is(public.answer_spore((select id from public.list_spores() where to_name = 'bruno'), 'dismiss'), false, 'the sender cannot answer for them');

-- Carla, a stranger -------------------------------------------------------------------------

set local request.jwt.claims = '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';
select is_empty($$ select 1 from public.list_spores() $$, 'a stranger sees no spore');
select is_empty($$ select 1 from public.spores $$, 'nor reads the table');

-- A waiting account ---------------------------------------------------------------------------

reset role;
update public.profiles set status = 'pending' where id = '22222222-2222-2222-2222-222222222222';
set local role authenticated;
set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';
select is_empty($$ select 1 from public.list_spores() $$, 'a waiting account sees nothing');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok($$ select * from public.list_spores() $$, '42501', null, 'visitors cannot list spores');

select * from finish();

rollback;
