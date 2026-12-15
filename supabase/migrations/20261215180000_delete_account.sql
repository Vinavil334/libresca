-- F2.10: deleting one's account for real (ARCHITECTURE.md, privacy). "Spariscono Tana,
-- letture, prestiti e spore. Le schede del catalogo restano, senza il tuo nome."
--
-- Deleting the auth user cascades to the profile and from there to everything personal:
-- copies, readings, shelves, wishes, imports, friendships, invites, spores, notifications,
-- the interaction log. Catalog rows keep existing with created_by set to NULL. One thing
-- needs care first: a book lent to this person stays in the lender's Prestiti, written
-- down under the name it had, as if lent to someone outside the app; requests still
-- waiting go away. Cover photos already used by an edition stay in Storage: they belong
-- to the catalog now.

create function public.delete_own_account()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  name text;
begin
  if caller is null then
    raise exception 'Only a signed-in account can be deleted' using errcode = '42501';
  end if;
  select left(btrim(p.display_name), 60) into name from public.profiles p where p.id = caller;

  delete from public.loans where borrower_id = caller and status = 'requested';
  update public.loans
  set borrower_name = coalesce(nullif(name, ''), '?'), borrower_id = null
  where borrower_id = caller;

  delete from auth.users where id = caller;
  return found;
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
