-- Unassign programs (Giorgi, 2026-11-01).
-- A program runs until the coach ends it: assigning a new one ends the old one (from the new start
-- date), and "Unassign" ends it today. Ended programs are kept (ended_on), so workout history stays.
-- A program counts as current when start_date <= today and (ended_on is empty or after today).
-- Needs 36. Run in a new query. Safe to run again.

alter table assignments add column if not exists ended_on date;

-- Today: only programs that have not ended
create or replace function client_today_day(row_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  with a as (
    select id, program_id, next_day_id, next_day_at from assignments
    where client_row_id = row_id and can_access_client(row_id)
      and start_date <= (now() at time zone 'Asia/Tbilisi')::date
      and (ended_on is null or ended_on > (now() at time zone 'Asia/Tbilisi')::date)
    order by start_date desc, id desc
    limit 1
  ),
  -- the program's days that have exercises, in order: 0, 1, 2, ...
  days as (
    select pd.id, row_number() over (order by pd.day_number, pd.id) - 1 as idx, count(*) over () as n
    from a join program_days pd on pd.program_id = a.program_id
    where exists (select 1 from program_exercises pe where pe.day_id = pd.id and not pe.hidden)
  ),
  anchor as (
    select d.idx, d.n, a.next_day_at from a join days d on d.id = a.next_day_id
  ),
  -- workouts trained since the pick (done, or with ticked sets)
  since_pick as (
    select wl.day_id, wl.started_at from workout_logs wl
    join a on wl.assignment_id = a.id
    join anchor on wl.started_at >= anchor.next_day_at
    where wl.completed or exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done)
  ),
  picked as (
    select coalesce(
      (select day_id from since_pick where started_at > now() - interval '12 hours' order by started_at desc limit 1),
      (select d.id from days d, anchor where d.idx = (anchor.idx + (select count(*) from since_pick)) % anchor.n)
    ) as day_id
  ),
  current_log as (
    select wl.day_id from workout_logs wl join a on wl.assignment_id = a.id
    where wl.started_at > now() - interval '12 hours'
      and (wl.completed or exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done))
    order by wl.started_at desc
    limit 1
  ),
  counts as (
    select pd.id, pd.day_number,
      count(wl.id) filter (
        where wl.completed
           or (wl.started_at <= now() - interval '12 hours'
               and exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done))
      ) as done
    from a
    join program_days pd on pd.program_id = a.program_id
    left join workout_logs wl on wl.day_id = pd.id and wl.assignment_id = a.id
    where exists (select 1 from program_exercises pe where pe.day_id = pd.id and not pe.hidden)
    group by pd.id, pd.day_number
  )
  select coalesce(
    (select day_id from picked),
    (select day_id from current_log),
    (select id from counts order by done, day_number, id limit 1)
  );
$$;

revoke all on function client_today_day(uuid) from public, anon;
grant execute on function client_today_day(uuid) to authenticated;

notify pgrst, 'reload schema';
