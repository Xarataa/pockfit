-- Workout window 24 hours -> 12 hours (Giorgi, 2026-10-28).
-- A workout stays on Today for 12 hours from the client's first ticked set; then the next one appears.
-- Started but not finished within 12 hours: counts as done, marked partial.
-- The app uses the same number (src/lib/workout.ts). Needs 26. Run in a new query. Safe to run again.

create or replace function close_old_workouts(row_id uuid) returns void
language sql security definer set search_path = public as $$
  update workout_logs wl set completed = true, partial = true
  from assignments a
  where wl.assignment_id = a.id
    and a.client_row_id = row_id
    and can_access_client(row_id)
    and not wl.completed
    and wl.started_at < now() - interval '12 hours'
    and exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done);
$$;

revoke all on function close_old_workouts(uuid) from public, anon;
grant execute on function close_old_workouts(uuid) to authenticated;

create or replace function client_today_day(row_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  with a as (
    select id, program_id from assignments
    where client_row_id = row_id and can_access_client(row_id)
      and start_date <= (now() at time zone 'Asia/Tbilisi')::date
    order by start_date desc, id desc
    limit 1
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
    where exists (select 1 from program_exercises pe where pe.day_id = pd.id)
    group by pd.id, pd.day_number
  )
  select coalesce(
    (select day_id from current_log),
    (select id from counts order by done, day_number, id limit 1)
  );
$$;

revoke all on function client_today_day(uuid) from public, anon;
grant execute on function client_today_day(uuid) to authenticated;

notify pgrst, 'reload schema';
