-- F2.3: "2 amici in comune" next to a request and in a friend's Tana.
-- For every person linked to the caller (a friend or a pending request either way), how
-- many of the caller's friends are also that person's friends. Only active accounts count,
-- and only a number leaves the function: never who the friends of a friend are.

create function public.mutual_friend_counts()
returns table (other_id uuid, mutual integer)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select case when f.user_low = (select auth.uid()) then f.user_high else f.user_low end as other, f.status
    from public.friendships f
    where (select private.is_active())
      and (select auth.uid()) in (f.user_low, f.user_high)
  ),
  my_friends as (
    select m.other
    from mine m
    join public.profiles p on p.id = m.other and p.status = 'active'
    where m.status = 'accepted'
  )
  select m.other,
    (
      select count(*)::integer
      from public.friendships f
      join my_friends mf
        on mf.other = case when f.user_low = m.other then f.user_high else f.user_low end
      where m.other in (f.user_low, f.user_high)
        and f.status = 'accepted'
    )
  from mine m;
$$;

revoke all on function public.mutual_friend_counts() from public, anon;
grant execute on function public.mutual_friend_counts() to authenticated;
