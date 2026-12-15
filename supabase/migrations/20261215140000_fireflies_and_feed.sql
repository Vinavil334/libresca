-- F2.8: lucciole (in-app notifications) and "Cosa succede nel Bosco" (the feed).
--
-- Notifications are written only by triggers on friendships, loans and spores, and by
-- list_notifications() for loans that become "con calma"; the recipient reads them and
-- marks them seen. Nothing is sent for "Non ora" or "Non fa per me" (SCHERMATE_BOSCO.md).
-- Notifications go away with the loan or spore they speak of.
--
-- The feed is not a table: bosco_feed() reads the friends' readings that the caller may
-- see right now, so a reading made private later leaves the feed too, and nothing of a
-- hidden book stays behind.

create type public.notification_kind as enum (
  'friend_request',
  'friend_accepted',
  'friend_joined',
  'loan_request',
  'loan_accepted',
  'loan_lent',
  'loan_reminder',
  'loan_calm',
  'spore',
  'spore_thanks'
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null,
  actor_id uuid references public.profiles (id) on delete cascade,
  work_id uuid references public.works (id) on delete cascade,
  loan_id uuid references public.loans (id) on delete cascade,
  spore_id uuid references public.spores (id) on delete cascade,
  -- clock_timestamp: lucciole made in one transaction keep their order.
  created_at timestamptz not null default clock_timestamp(),
  seen_at timestamptz
);

create index notifications_user_id_idx on public.notifications (user_id, created_at desc);
create index notifications_loan_id_idx on public.notifications (loan_id) where loan_id is not null;
create index notifications_spore_id_idx on public.notifications (spore_id) where spore_id is not null;

alter table public.notifications enable row level security;

create policy "notifications are readable by their recipient"
on public.notifications for select
to authenticated
using (user_id = (select auth.uid()) and (select private.is_active()));

grant select on table public.notifications to authenticated;

-- "Con calma" is told to the lender once.
alter table public.loans add column calm_notified_at timestamptz;

create function private.notify(
  recipient uuid,
  what public.notification_kind,
  actor uuid,
  work uuid default null,
  loan uuid default null,
  spore uuid default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, actor_id, work_id, loan_id, spore_id)
  values (recipient, what, actor, work, loan, spore);
$$;

revoke all on function private.notify(uuid, public.notification_kind, uuid, uuid, uuid, uuid) from public, anon, authenticated;

-- Friendships: a request, an accepted request, someone who came in with an invite.
create function private.friendships_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  other uuid := case when new.requested_by = new.user_low then new.user_high else new.user_low end;
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform private.notify(other, 'friend_request', new.requested_by);
  elsif tg_op = 'INSERT' and new.status = 'accepted' then
    perform private.notify(new.requested_by, 'friend_joined', other);
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    perform private.notify(new.requested_by, 'friend_accepted', other);
    -- The request is answered: its lucciola has nothing left to ask.
    update public.notifications set seen_at = coalesce(seen_at, now())
    where user_id = other and actor_id = new.requested_by and kind = 'friend_request';
  end if;
  return null;
end;
$$;

create trigger friendships_notify after insert or update of status on public.friendships
  for each row execute function private.friendships_notify();

-- A request withdrawn or turned down with "Non ora" takes its lucciola with it.
create function private.friendships_forget()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.notifications
  where kind = 'friend_request'
    and ((user_id = old.user_low and actor_id = old.user_high) or (user_id = old.user_high and actor_id = old.user_low));
  return null;
end;
$$;

create trigger friendships_forget after delete on public.friendships
  for each row execute function private.friendships_forget();

-- Loans: a request, a yes, a copy noted as lent to a friend, "Ricordalo a…".
create function private.loans_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  work uuid;
begin
  select e.work_id into work from public.copies c join public.editions e on e.id = c.edition_id where c.id = new.copy_id;
  if tg_op = 'INSERT' and new.status = 'requested' then
    perform private.notify(new.lender_id, 'loan_request', new.borrower_id, work, new.id);
  elsif tg_op = 'INSERT' and new.status = 'lent' and new.borrower_id is not null then
    perform private.notify(new.borrower_id, 'loan_lent', new.lender_id, work, new.id);
  elsif tg_op = 'UPDATE' then
    if old.status = 'requested' and new.status <> 'requested' then
      update public.notifications set seen_at = coalesce(seen_at, now())
      where loan_id = new.id and kind = 'loan_request';
    end if;
    if old.status = 'requested' and new.status = 'accepted' then
      perform private.notify(new.borrower_id, 'loan_accepted', new.lender_id, work, new.id);
    end if;
    if old.reminded_at is null and new.reminded_at is not null and new.borrower_id is not null then
      perform private.notify(new.borrower_id, 'loan_reminder', new.lender_id, work, new.id);
    end if;
  end if;
  return null;
end;
$$;

create trigger loans_notify after insert or update of status, reminded_at on public.loans
  for each row execute function private.loans_notify();

-- Spores: one received, a thank-you.
create function private.spores_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.to_user, 'spore', new.from_user, new.work_id, null, new.id);
  elsif old.status <> 'thanked' and new.status = 'thanked' then
    perform private.notify(new.from_user, 'spore_thanks', new.to_user, new.work_id, null, new.id);
  end if;
  return null;
end;
$$;

create trigger spores_notify after insert or update of status on public.spores
  for each row execute function private.spores_notify();

-- The caller's lucciole, newest first, with who and what. Loans that became "con calma"
-- since the last look get their lucciola first: past the return date, or three months
-- without one (loans.ts, isCalm).
create function public.list_notifications()
returns table (
  id uuid,
  kind public.notification_kind,
  actor_id uuid,
  actor_name text,
  work_id uuid,
  work_title text,
  loan_id uuid,
  borrower_name text,
  lent_on date,
  spore_id uuid,
  created_at timestamptz,
  seen_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  calm record;
begin
  if caller is null or not private.is_active() then
    raise exception 'Only an active account has lucciole' using errcode = '42501';
  end if;
  for calm in
    update public.loans l set calm_notified_at = now()
    where l.lender_id = caller and l.status = 'lent' and l.calm_notified_at is null
      and (
        (l.due_on is not null and l.due_on < current_date)
        or (l.due_on is null and l.lent_on is not null and l.lent_on <= (current_date - interval '3 months')::date)
      )
    returning l.id, l.borrower_id, l.copy_id
  loop
    perform private.notify(
      caller, 'loan_calm', calm.borrower_id,
      (select e.work_id from public.copies c join public.editions e on e.id = c.edition_id where c.id = calm.copy_id),
      calm.id
    );
  end loop;

  return query
  select n.id, n.kind, n.actor_id, p.display_name, n.work_id, w.title, n.loan_id, l.borrower_name, l.lent_on,
         n.spore_id, n.created_at, n.seen_at
  from public.notifications n
  left join public.profiles p on p.id = n.actor_id
  left join public.works w on w.id = n.work_id
  left join public.loans l on l.id = n.loan_id
  where n.user_id = caller
  order by n.created_at desc
  limit 100;
end;
$$;

-- "Segna come viste". Returns how many were new.
create function public.mark_notifications_seen()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  marked integer;
begin
  if not private.is_active() then
    raise exception 'Only an active account has lucciole' using errcode = '42501';
  end if;
  update public.notifications set seen_at = now() where user_id = auth.uid() and seen_at is null;
  get diagnostics marked = row_count;
  return marked;
end;
$$;

-- How many new lucciole, for the Bosco's canopy.
create function public.count_new_notifications()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.notifications
  where user_id = (select auth.uid()) and seen_at is null and (select private.is_active());
$$;

-- "Cosa succede nel Bosco": friends who finished a book, started one or put it in the
-- Dispensa, in the last two months, as far as they show it. Never "messo da parte".
create function public.bosco_feed()
returns table (
  reading_id uuid,
  user_id uuid,
  user_name text,
  work_id uuid,
  work_title text,
  status public.reading_status,
  rating_quarter smallint,
  happened_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.user_id, friend.display_name, r.work_id, w.title, r.status, r.rating_quarter, r.updated_at
  from public.friendships f
  join public.profiles friend
    on friend.id = case when f.user_low = (select auth.uid()) then f.user_high else f.user_low end
  join public.readings r on r.user_id = friend.id
  join public.works w on w.id = r.work_id
  where (select private.is_active())
    and (select auth.uid()) in (f.user_low, f.user_high)
    and f.status = 'accepted'
    and friend.status = 'active'
    and r.visibility = 'friends'
    and r.status in ('want', 'reading', 'read')
    and r.updated_at > now() - interval '60 days'
  order by r.updated_at desc
  limit 40;
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.list_notifications()',
    'public.mark_notifications_seen()',
    'public.count_new_notifications()',
    'public.bosco_feed()'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated', fn);
  end loop;
end;
$$;
