-- The Bosco, first slice (F2.1): invites, friend requests and who reads whose profile.
-- Invented accounts only.
begin;

select plan(41);

-- Bruno waits for an invite, as in the invite-only mode.
update public.app_settings set value = '"invite_only"' where key = 'signup_mode';

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'ada@example.com', '{"full_name": "Ada Funghetti"}'),
  ('22222222-2222-2222-2222-222222222222', 'bruno@example.com', '{"full_name": "Bruno Muschio"}'),
  ('33333333-3333-3333-3333-333333333333', 'carla@example.com', '{"full_name": "Carla Lichène"}'),
  ('44444444-4444-4444-4444-444444444444', 'dario@example.com', '{"full_name": "Dario Spora"}'),
  ('55555555-5555-5555-5555-555555555555', 'elsa@example.com', '{"full_name": "Elsa Sospesa"}'),
  ('66666666-6666-6666-6666-666666666666', 'fiona@example.com', '{"full_name": "Fiona Refuso"}');
-- Fiona is active too, but never confirmed her email.
update auth.users set email_confirmed_at = now()
where email in ('ada@example.com', 'bruno@example.com', 'carla@example.com', 'dario@example.com', 'elsa@example.com');
update public.profiles set status = 'active' where id = '66666666-6666-6666-6666-666666666666';
-- Ada, Carla and Dario are active; Bruno is waiting; Elsa is suspended.
update public.profiles set status = 'active'
where id in ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444');
update public.profiles set status = 'suspended' where id = '55555555-5555-5555-5555-555555555555';
update public.profiles set handle = 'carla_l' where id = '33333333-3333-3333-3333-333333333333';

-- Ada invites ---------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

create temporary table ada_invite on commit drop as select code, expires_at from public.create_invite();
grant select on ada_invite to anon, authenticated;

select ok(
  (select char_length(code) = 24 and expires_at between now() + interval '7 days' - interval '1 minute'
                                                   and now() + interval '7 days' + interval '1 minute'
   from ada_invite),
  'an invite has a long random code and lasts 7 days'
);
select results_eq(
  $$ select count(*)::int from public.invites $$,
  $$ values (1) $$,
  'the creator sees her invite'
);
select throws_ok(
  $$ insert into public.invites (code, created_by) values ('AAAAAAAAAAAAAAAAAAAAAAAA', '11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'nobody writes invites directly'
);
select results_eq(
  $$ select state from public.redeem_invite((select code from ada_invite)) as state $$,
  $$ values ('own') $$,
  'nobody uses their own invite'
);

-- The invite page, before signing in ------------------------------------------------

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';

select results_eq(
  $$ select state, inviter_name from public.invite_preview((select code from ada_invite)) $$,
  $$ values ('valid', 'Ada Funghetti') $$,
  'a visitor with the code sees who invites'
);
select results_eq(
  $$ select state, inviter_name, expires_at from public.invite_preview('NotARealInviteCode0000000') $$,
  $$ values ('unknown', null::text, null::timestamptz) $$,
  'a wrong code reveals nothing'
);
select throws_ok(
  $$ select public.redeem_invite((select code from ada_invite)) $$,
  '42501', null, 'a visitor cannot use an invite without signing in'
);
select throws_ok(
  $$ select * from public.invites $$,
  '42501', null, 'a visitor cannot read invites'
);

-- Bruno, waiting, joins with Ada's invite ---------------------------------------------

set local role authenticated;
set local request.jwt.claims = '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

select throws_ok(
  $$ select public.create_invite() $$,
  '42501', null, 'an account still waiting cannot invite'
);
select results_eq(
  $$ select public.redeem_invite((select code from ada_invite)) $$,
  $$ values ('redeemed') $$,
  'a waiting account uses the invite'
);
select results_eq(
  $$ select status::text from public.profiles where id = '22222222-2222-2222-2222-222222222222' $$,
  $$ values ('active') $$,
  'the invite activates the account'
);
select results_eq(
  $$ select user_low, user_high, status::text, requested_by from public.friendships $$,
  $$ values ('11111111-1111-1111-1111-111111111111'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'accepted', '11111111-1111-1111-1111-111111111111'::uuid) $$,
  'and makes Ada and Bruno friends at once'
);
select results_eq(
  $$ select public.redeem_invite((select code from ada_invite)) $$,
  $$ values ('already_friends') $$,
  'using it again changes nothing'
);
select results_eq(
  $$ select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111' $$,
  $$ values ('Ada Funghetti') $$,
  'a friend reads the other profile'
);

-- Carla tries the used invite --------------------------------------------------------

set local request.jwt.claims = '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';

select results_eq(
  $$ select public.redeem_invite((select code from ada_invite)) $$,
  $$ values ('used') $$,
  'an invite is for one person'
);
select is_empty(
  $$ select 1 from public.friendships $$,
  'and gives nothing to the second one'
);
select is_empty(
  $$ select 1 from public.profiles where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222') $$,
  'a stranger reads neither profile'
);
select throws_ok(
  $$ update public.invites set used_by = null $$,
  '42501', null, 'nobody changes an invite'
);

-- Expired invites, suspended accounts -----------------------------------------------

reset role;
insert into public.invites (code, created_by, expires_at) values
  ('ExpiredInviteCode0000000', '11111111-1111-1111-1111-111111111111', now() - interval '1 day'),
  ('FreshInviteForElsa000000', '11111111-1111-1111-1111-111111111111', default);
set local role authenticated;

select results_eq(
  $$ select public.redeem_invite('ExpiredInviteCode0000000') $$,
  $$ values ('expired') $$,
  'an expired invite does nothing'
);

set local request.jwt.claims = '{"sub": "55555555-5555-5555-5555-555555555555", "role": "authenticated"}';
select results_eq(
  $$ select public.redeem_invite('FreshInviteForElsa000000') $$,
  $$ values ('suspended') $$,
  'an invite does not lift a suspension'
);
select results_eq(
  $$ select state from public.invite_preview('FreshInviteForElsa000000') $$,
  $$ values ('valid') $$,
  'and stays usable for someone else'
);

-- Friend requests: Carla asks Dario ---------------------------------------------------

set local request.jwt.claims = '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';

select results_eq(
  $$ select public.request_friendship('44444444-4444-4444-4444-444444444444') $$,
  $$ values ('requested') $$,
  'an active account asks another to be friends'
);
select results_eq(
  $$ select public.request_friendship('44444444-4444-4444-4444-444444444444') $$,
  $$ values ('requested') $$,
  'asking twice keeps one request'
);
select throws_ok(
  $$ select public.request_friendship('33333333-3333-3333-3333-333333333333') $$,
  'P0002', null, 'nobody befriends themselves'
);
select throws_ok(
  $$ select public.request_friendship('55555555-5555-5555-5555-555555555555') $$,
  'P0002', null, 'a suspended account cannot be asked'
);
select results_eq(
  $$ select public.answer_friendship('44444444-4444-4444-4444-444444444444', true) $$,
  $$ values (false) $$,
  'whoever asked cannot accept their own request'
);
select results_eq(
  $$ select relation from public.search_profiles('dario') $$,
  $$ values ('requested') $$,
  'search finds by name and tells the request is out'
);

set local request.jwt.claims = '{"sub": "44444444-4444-4444-4444-444444444444", "role": "authenticated"}';

select results_eq(
  $$ select display_name from public.profiles where id = '33333333-3333-3333-3333-333333333333' $$,
  $$ values ('Carla Lichène') $$,
  'whoever is asked sees who knocks'
);
select results_eq(
  $$ select relation, handle from public.search_profiles('@CARLA') $$,
  $$ values ('asks_you', 'carla_l') $$,
  'search finds by @handle, ignoring case, and tells who asks'
);
select results_eq(
  $$ select relation from public.search_profiles('lichene') $$,
  $$ values ('asks_you') $$,
  'search ignores accents'
);
select is_empty(
  $$ select 1 from public.search_profiles('elsa') $$,
  'search never shows suspended accounts'
);
select is_empty(
  $$ select 1 from public.search_profiles('fiona') $$,
  'nor an account whose email was never confirmed'
);
select is_empty(
  $$ select 1 from public.search_profiles('dario') $$,
  'nor the caller'
);
select results_eq(
  $$ select public.answer_friendship('33333333-3333-3333-3333-333333333333', false) $$,
  $$ values (true) $$,
  '"Non ora" answers the request'
);
select is_empty(
  $$ select 1 from public.friendships $$,
  'and removes it without a trace'
);
select results_eq(
  $$ select public.request_friendship('33333333-3333-3333-3333-333333333333') $$,
  $$ values ('requested') $$,
  'Dario can ask later himself'
);

set local request.jwt.claims = '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';

select results_eq(
  $$ select public.request_friendship('44444444-4444-4444-4444-444444444444') $$,
  $$ values ('accepted') $$,
  'asking someone who asked you makes you friends'
);
select ok(
  private.are_friends('44444444-4444-4444-4444-444444444444', '33333333-3333-3333-3333-333333333333'),
  'are_friends sees the pair in either order'
);
select results_eq(
  $$ select public.remove_friendship('44444444-4444-4444-4444-444444444444') $$,
  $$ values (true) $$,
  'either friend ends the friendship'
);
select ok(
  not private.are_friends('33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444'),
  'and they are no longer friends'
);

-- Account deletion ---------------------------------------------------------------------

reset role;
delete from auth.users where id = '22222222-2222-2222-2222-222222222222';
select is_empty(
  $$ select 1 from public.friendships where '22222222-2222-2222-2222-222222222222' in (user_low, user_high) $$,
  'deleting an account removes its friendships'
);

select * from finish();

rollback;
