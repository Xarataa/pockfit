-- Coach changes the client's day (Giorgi, 2026-10-30).
-- Example: the program says Lower body today, but the coach wants Upper body. On the client page
-- (Current workout → Change day) the coach picks a day; the client's Today shows that day, and the
-- order continues from it: pick Day 3 → Day 3, then Day 4, Day 5, ... and back to Day 1.
-- Needs 29. Run in a new query. Safe to run again.

alter table assignments add column if not exists next_day_id uuid references program_days(id) on delete set null;
alter table assignments add column if not exists next_day_at timestamptz;

-- the coach picks the day (null = back to the normal order). The time comes from the server,
-- so it compares correctly with workout start times.
create or replace function set_next_day(asg_id uuid, day uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from assignments a where a.id = asg_id and is_coach_of(a.client_row_id)) then
    raise exception 'Not your client';
  end if;
  if day is not null and not exists (
    select 1 from assignments a join program_days pd on pd.program_id = a.program_id
    where a.id = asg_id and pd.id = day
  ) then
    raise exception 'This day is not in the program';
  end if;
  update assignments set next_day_id = day, next_day_at = case when day is null then null else now() end
  where id = asg_id;
end;
$$;

revoke all on function set_next_day(uuid, uuid) from public, anon;
grant execute on function set_next_day(uuid, uuid) to authenticated;

-- Today. After a coach's pick: the workout in progress (or done in the last 12 hours) if it started
-- after the pick, else the picked day moved on by one for every workout trained since the pick.
-- Without a pick: the old way (the day trained the fewest times).
create or replace function client_today_day(row_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  with a as (
    select id, program_id, next_day_id, next_day_at from assignments
    where client_row_id = row_id and can_access_client(row_id)
      and start_date <= (now() at time zone 'Asia/Tbilisi')::date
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
