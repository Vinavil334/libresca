-- Sign-up open to everyone (F5.10): a new account starts active, without an invite.
-- Going back is one line: update public.app_settings set value = '"invite_only"' where key = 'signup_mode';

update public.app_settings set value = '"open"', updated_at = now() where key = 'signup_mode';

-- Whoever was waiting for an invite gets in too. Suspended accounts stay out.
update public.profiles set status = 'active' where status = 'pending';

-- An account whose email was never confirmed cannot sign in: until then nobody finds it in
-- "Cerca qualcuno", or a mistyped address would leave a ghost with a friend's name.
-- The rest of the function is as in 20261214161705_friendships_and_invites.sql.
create or replace function public.search_profiles(query text, max_results integer default 20)
returns table (id uuid, handle text, display_name text, relation text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  needle text := private.search_text(trim(both from ltrim(trim(coalesce(query, '')), '@')));
begin
  if caller is null or not private.is_active() then
    raise exception 'Only an active account can search' using errcode = '42501';
  end if;
  if char_length(needle) < 2 then
    return;
  end if;

  return query
  select
    p.id,
    p.handle,
    p.display_name,
    case
      when f.status = 'accepted' then 'friend'
      when f.requested_by = caller then 'requested'
      when f.requested_by = p.id then 'asks_you'
      else 'none'
    end
  from public.profiles p
  left join public.friendships f
    on f.user_low = least(caller, p.id) and f.user_high = greatest(caller, p.id)
  where p.status = 'active'
    and exists (select 1 from auth.users u where u.id = p.id and u.email_confirmed_at is not null)
    and p.id <> caller
    and (
      p.handle like replace(replace(needle, '%', ''), '_', '\_') || '%'
      or private.search_text(p.display_name) like '%' || replace(replace(needle, '%', ''), '_', '\_') || '%'
    )
  order by (p.handle = needle) desc nulls last, p.display_name, p.id
  limit least(greatest(coalesce(max_results, 20), 1), 50);
end;
$$;
