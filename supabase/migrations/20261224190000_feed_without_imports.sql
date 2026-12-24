-- "Cosa succede nel Bosco" tells what friends do now. An import from Goodreads writes
-- hundreds of readings in a few minutes, and the feed filled up with books finished years
-- ago. A reading an import brought in stays out until its owner changes it, and nobody
-- takes more than eight places. What friends may see does not change.
create or replace function public.bosco_feed()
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
  with shown as (
    select r.id, r.user_id, friend.display_name, r.work_id, r.status, r.rating_quarter, r.updated_at,
      row_number() over (partition by r.user_id order by r.updated_at desc, r.id) as place
    from public.friendships f
    join public.profiles friend
      on friend.id = case when f.user_low = (select auth.uid()) then f.user_high else f.user_low end
    join public.readings r on r.user_id = friend.id
    where (select private.is_active())
      and (select auth.uid()) in (f.user_low, f.user_high)
      and f.status = 'accepted'
      and friend.status = 'active'
      and r.visibility = 'friends'
      and r.status in ('want', 'reading', 'read')
      and r.updated_at > now() - interval '60 days'
      -- The import marks its row right after writing the reading.
      and not exists (
        select 1
        from public.import_jobs j
        join public.import_rows i on i.job_id = j.id
        where j.user_id = r.user_id
          and i.work_id = r.work_id
          and r.created_at >= j.created_at
          and r.updated_at <= i.updated_at
      )
  )
  select s.id, s.user_id, s.display_name, s.work_id, w.title, s.status, s.rating_quarter, s.updated_at
  from shown s
  join public.works w on w.id = s.work_id
  where s.place <= 8
  order by s.updated_at desc
  limit 40;
$$;
