-- F2.5: loans. A friend asks for a copy, the owner says yes ("da consegnare"), hands it
-- over ("in viaggio") and marks it back ("è tornato"). The owner can also note a loan on
-- their own, to a friend or to someone outside the app (`borrower_name`, a reminder only
-- for them). "Con calma" is computed, never stored. Rows are written only through the
-- functions below; lender and borrower read their own loans.

create type public.loan_status as enum ('requested', 'accepted', 'lent', 'returned', 'declined');

create table public.loans (
  id uuid primary key default gen_random_uuid(),
  copy_id uuid not null references public.copies (id) on delete cascade,
  lender_id uuid not null references public.profiles (id) on delete cascade,
  borrower_id uuid references public.profiles (id) on delete cascade,
  borrower_name text,
  note text,
  status public.loan_status not null,
  requested_at timestamptz,
  lent_on date,
  due_on date,
  returned_on date,
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint loans_one_borrower check ((borrower_id is null) <> (borrower_name is null)),
  constraint loans_not_to_self check (borrower_id is distinct from lender_id),
  constraint loans_borrower_name check (borrower_name is null or (char_length(borrower_name) between 1 and 60 and borrower_name = btrim(borrower_name))),
  constraint loans_note check (note is null or char_length(note) between 1 and 500),
  constraint loans_requested_by_friend check (status <> 'requested' or (borrower_id is not null and requested_at is not null)),
  constraint loans_due_after_lent check (due_on is null or lent_on is null or due_on >= lent_on),
  constraint loans_returned check ((status = 'returned') = (returned_on is not null)),
  constraint loans_returned_after_lent check (returned_on is null or lent_on is null or returned_on >= lent_on)
);

-- A copy travels to one person at a time; a friend asks for it once at a time.
create unique index loans_one_open_per_copy on public.loans (copy_id) where status in ('accepted', 'lent');
create unique index loans_one_request_per_borrower on public.loans (copy_id, borrower_id) where status = 'requested';
create index loans_lender_id_idx on public.loans (lender_id);
create index loans_borrower_id_idx on public.loans (borrower_id) where borrower_id is not null;

create trigger loans_set_updated_at before update on public.loans
  for each row execute function private.set_updated_at();

alter table public.loans enable row level security;

create policy "loans are readable by lender and borrower"
on public.loans for select
to authenticated
using (
  (select private.is_active())
  and (lender_id = (select auth.uid()) or borrower_id = (select auth.uid()))
);

grant select on table public.loans to authenticated;

-- A friend asks for a copy they can see as lendable. Returns the new request.
create function public.request_loan(copy uuid, note text default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  target public.copies;
  created uuid;
  clean text := nullif(btrim(note), '');
begin
  if caller is null or not private.is_active() then
    raise exception 'Only an active account can ask' using errcode = '42501';
  end if;
  select c.* into target from public.copies c
  join public.profiles owner on owner.id = c.owner_id and owner.status = 'active'
  where c.id = copy and c.visibility = 'friends' and c.is_lendable
    and private.are_friends(caller, c.owner_id);
  if target.id is null then
    raise exception 'No such copy to ask for' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.loans l where l.copy_id = copy and l.status in ('accepted', 'lent')) then
    raise exception 'The copy is already travelling' using errcode = '55000';
  end if;
  insert into public.loans (copy_id, lender_id, borrower_id, note, status, requested_at)
  values (copy, target.owner_id, caller, clean, 'requested', now())
  returning id into created;
  return created;
end;
$$;

-- The borrower takes back a request nobody has answered yet.
create function public.withdraw_loan_request(loan uuid)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.loans l
    where l.id = loan and l.borrower_id = (select auth.uid()) and l.status = 'requested'
      and (select private.is_active())
    returning 1
  )
  select exists (select 1 from gone);
$$;

-- The lender says yes ("da consegnare", with an optional return date) or "Non ora".
create function public.answer_loan(loan uuid, accept boolean, due date default null)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  found public.loans;
begin
  select * into found from public.loans l
  where l.id = loan and l.lender_id = auth.uid() and l.status = 'requested' and private.is_active()
  for update;
  if found.id is null then
    return false;
  end if;
  if accept then
    if due is not null and due < current_date - 1 then
      raise exception 'The return date is in the past' using errcode = '22023';
    end if;
    update public.loans set status = 'accepted', due_on = due where id = loan;
  else
    update public.loans set status = 'declined' where id = loan;
  end if;
  return true;
end;
$$;

-- "L'ho dato": the lender hands the copy over.
create function public.hand_over_loan(loan uuid, lent date default null)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  with changed as (
    update public.loans l set status = 'lent', lent_on = coalesce(lent, current_date)
    where l.id = loan and l.lender_id = (select auth.uid()) and l.status = 'accepted'
      and (select private.is_active())
    returning 1
  )
  select exists (select 1 from changed);
$$;

-- "Prestalo a qualcuno": the owner notes a loan without a request, to a friend or to
-- someone outside the app. Dates are optional.
create function public.lend_copy(
  copy uuid,
  borrower uuid default null,
  borrower_name text default null,
  lent date default null,
  due date default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  created uuid;
  name text := nullif(btrim(borrower_name), '');
begin
  if caller is null or not private.is_active() then
    raise exception 'Only an active account can lend' using errcode = '42501';
  end if;
  if not exists (select 1 from public.copies c where c.id = copy and c.owner_id = caller) then
    raise exception 'No such copy' using errcode = 'P0002';
  end if;
  if (borrower is null) = (name is null) then
    raise exception 'A friend or a name' using errcode = '22023';
  end if;
  if borrower is not null and not private.are_friends(caller, borrower) then
    raise exception 'Not a friend' using errcode = 'P0002';
  end if;
  insert into public.loans (copy_id, lender_id, borrower_id, borrower_name, status, lent_on, due_on)
  values (copy, caller, borrower, name, 'lent', lent, due)
  returning id into created;
  return created;
end;
$$;

-- "È tornato": the copy is home. Only the lender says so.
create function public.return_loan(loan uuid, returned date default null)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  with changed as (
    update public.loans l
    set status = 'returned', returned_on = greatest(coalesce(returned, current_date), coalesce(l.lent_on, returned, current_date))
    where l.id = loan and l.lender_id = (select auth.uid()) and l.status = 'lent'
      and (select private.is_active())
    returning 1
  )
  select exists (select 1 from changed);
$$;

-- "Ricordalo a…": once per loan, to a friend who has the copy. The text is fixed.
create function public.remind_loan(loan uuid)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  with changed as (
    update public.loans l set reminded_at = now()
    where l.id = loan and l.lender_id = (select auth.uid()) and l.status = 'lent'
      and l.borrower_id is not null and l.reminded_at is null
      and (select private.is_active())
    returning 1
  )
  select exists (select 1 from changed);
$$;

-- Every loan of the caller, either side, with the book and the other person's name: the
-- borrower cannot read the lender's copy, and a former friend's profile is no longer
-- readable, so the names come from here.
create function public.list_loans()
returns table (
  id uuid,
  copy_id uuid,
  edition_id uuid,
  work_id uuid,
  lender_id uuid,
  lender_name text,
  borrower_id uuid,
  borrower_name text,
  note text,
  status public.loan_status,
  requested_at timestamptz,
  lent_on date,
  due_on date,
  returned_on date,
  reminded_at timestamptz,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.copy_id, c.edition_id, e.work_id, l.lender_id, lender.display_name,
    l.borrower_id, coalesce(borrower.display_name, l.borrower_name), l.note, l.status,
    l.requested_at, l.lent_on, l.due_on, l.returned_on, l.reminded_at, l.created_at
  from public.loans l
  join public.copies c on c.id = l.copy_id
  join public.editions e on e.id = c.edition_id
  join public.profiles lender on lender.id = l.lender_id
  left join public.profiles borrower on borrower.id = l.borrower_id
  where (select private.is_active())
    and (select auth.uid()) in (l.lender_id, l.borrower_id)
    -- A borrower does not see "Non ora" for long: it disappears from their list.
    and not (l.status = 'declined' and l.borrower_id = (select auth.uid()) and l.updated_at < now() - interval '7 days');
$$;

-- Friends see whether a shared copy is travelling, never with whom.
drop function public.friend_copies();
create function public.friend_copies()
returns table (
  id uuid,
  owner_id uuid,
  edition_id uuid,
  work_id uuid,
  is_lendable boolean,
  on_loan boolean,
  acquired_on date,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.owner_id, c.edition_id, e.work_id, c.is_lendable,
    exists (select 1 from public.loans l where l.copy_id = c.id and l.status in ('accepted', 'lent')),
    c.acquired_on, c.created_at
  from public.friendships f
  join public.profiles friend
    on friend.id = case when f.user_low = (select auth.uid()) then f.user_high else f.user_low end
  join public.copies c on c.owner_id = friend.id
  join public.editions e on e.id = c.edition_id
  where (select private.is_active())
    and (select auth.uid()) in (f.user_low, f.user_high)
    and f.status = 'accepted'
    and friend.status = 'active'
    and c.visibility = 'friends';
$$;

revoke all on function public.friend_copies() from public, anon;
grant execute on function public.friend_copies() to authenticated;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.request_loan(uuid, text)',
    'public.withdraw_loan_request(uuid)',
    'public.answer_loan(uuid, boolean, date)',
    'public.hand_over_loan(uuid, date)',
    'public.lend_copy(uuid, uuid, text, date, date)',
    'public.return_loan(uuid, date)',
    'public.remind_loan(uuid)',
    'public.list_loans()'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;
