-- 124: Rest days replace the 12-hour rule (Giorgi, 2026-11-27).
-- When rest days follow a workout in the program, there is no 12-hour wait: the rest starts the next calendar day
-- (from midnight, Georgia time) and the next workout opens on the date after the rest days.
-- With no rest day after it, the 12-hour rule works as before. Also returns k (rest days after the last workout),
-- so the "workout done" message can say when the next workout is. Run once in Supabase (Coach-app-EU) → SQL Editor.

-- for the trainee's Today: is today a rest day, and when / which is the next workout
create or replace function client_rest_today(row_id uuid) returns json
language sql stable security definer set search_path = public as $$
  with a as (
    select id, program_id, next_day_at, rest_skip_on from assignments
    where client_row_id = row_id and can_access_client(row_id)
      and start_date <= (now() at time zone 'Asia/Tbilisi')::date
      and (ended_on is null or ended_on > (now() at time zone 'Asia/Tbilisi')::date)
    order by start_date desc, id desc
    limit 1
  ),
  -- every day of the program in order (rest days too; workout days only when they have exercises)
  d as (
    select pd.id, pd.rest, row_number() over (order by pd.day_number, pd.id) - 1 as idx, count(*) over () as n
    from a join program_days pd on pd.program_id = a.program_id
    where pd.rest or exists (select 1 from program_exercises pe where pe.day_id = pd.id and not pe.hidden)
  ),
  -- the newest workout that counts (finished, missed or with a ticked set)
  last as (
    select wl.day_id, wl.performed_on, wl.started_at from workout_logs wl join a on wl.assignment_id = a.id
    where wl.completed or wl.missed or exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done)
    order by wl.started_at desc
    limit 1
  ),
  li as (select d.idx, d.n from d join last on d.id = last.day_id),
  -- how many rest days come right after that workout's day (the list goes round)
  k as (
    select coalesce(min(j), 1) - 1 as k
    from li cross join generate_series(1, li.n::int) j
    join d on d.idx = (li.idx + j) % li.n
    where not d.rest
  ),
  r as (
    select k.k, last.performed_on, last.started_at, a.next_day_at, a.rest_skip_on,
      (now() at time zone 'Asia/Tbilisi')::date as today
    from k, last, a
  ),
  -- the next workout in program order, after the rest days
  nxt as (
    select pd.name, pd.week from li, k, d join program_days pd on pd.id = d.id
    where d.idx = (li.idx + k.k + 1) % li.n
  )
  select json_build_object(
    'rest', r.k > 0
      and r.today > r.performed_on and r.today <= r.performed_on + r.k
      and (r.rest_skip_on is null or r.rest_skip_on <= r.performed_on)
      and (r.next_day_at is null or r.next_day_at <= r.started_at),
    'k', r.k,
    'next_on', r.performed_on + r.k + 1,
    'next_name', (select name from nxt),
    'next_week', (select week from nxt)
  )
  from r;
$$;
revoke all on function client_rest_today(uuid) from public, anon;
grant execute on function client_rest_today(uuid) to authenticated;


-- the 12-hour hold of a finished day: always, unless a rest day comes right after that day in the program;
-- then only until midnight of the workout's date (the rest day replaces the 12-hour rule)
create or replace function day_followed_by_rest(day uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with me as (select program_id, day_number from program_days where id = day),
  d as (
    select pd.id, pd.rest, pd.day_number from me join program_days pd on pd.program_id = me.program_id
    where pd.rest or exists (select 1 from program_exercises pe where pe.day_id = pd.id and not pe.hidden)
  )
  select coalesce((
    select rest from d, me
    order by (d.day_number <= me.day_number), d.day_number, d.id
    limit 1
  ), false);
$$;
revoke all on function day_followed_by_rest(uuid) from public, anon;
grant execute on function day_followed_by_rest(uuid) to authenticated;

create or replace function held(day uuid, started timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select not day_followed_by_rest(day)
      or (started at time zone 'Asia/Tbilisi')::date = (now() at time zone 'Asia/Tbilisi')::date;
$$;
revoke all on function held(uuid, timestamptz) from public, anon;
grant execute on function held(uuid, timestamptz) to authenticated;

-- client_today_day (50) with the hold above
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
    select wl.day_id, wl.started_at, wl.missed from workout_logs wl
    join a on wl.assignment_id = a.id
    join anchor on wl.started_at >= anchor.next_day_at
    where wl.completed or exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done)
  ),
  -- a missed workout moves the order on, but never keeps its day on screen for 12 hours
  picked as (
    select coalesce(
      (select day_id from since_pick where started_at > now() - interval '12 hours' and not missed and held(day_id, started_at) order by started_at desc limit 1),
      (select d.id from days d, anchor where d.idx = (anchor.idx + (select count(*) from since_pick)) % anchor.n)
    ) as day_id
  ),
  current_log as (
    select wl.day_id from workout_logs wl join a on wl.assignment_id = a.id
    where wl.started_at > now() - interval '12 hours' and not wl.missed and held(wl.day_id, wl.started_at)
      and (wl.completed or exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done))
    order by wl.started_at desc
    limit 1
  ),
  counts as (
    select pd.id, pd.day_number,
      count(wl.id) filter (
        where wl.completed
           or ((wl.started_at <= now() - interval '12 hours' or not held(wl.day_id, wl.started_at))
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
