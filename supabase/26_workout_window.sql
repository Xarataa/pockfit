-- Workout timing (Giorgi, 2026-10-26):
-- * A workout's window starts at the client's first ticked set and lasts 24 hours.
--   During it, Today shows that workout (finished or not); after it, the next one.
-- * "Finish workout" can end a workout with some sets skipped: completed + partial.
-- * Started but not finished within 24 hours: counts as done, marked partial, next one appears.
-- * The coach can mark the client's current workout done after training them in person.
-- Needs 25. Run in a new query. Safe to run again.

alter table workout_logs add column if not exists started_at timestamptz;
update workout_logs set started_at = (performed_on::timestamp at time zone 'Asia/Tbilisi') where started_at is null;
alter table workout_logs alter column started_at set default now();
alter table workout_logs alter column started_at set not null;
alter table workout_logs add column if not exists partial boolean not null default false;
-- coach marked it done after training the client in person ("Mark done – trained with me")
alter table workout_logs add column if not exists in_gym boolean not null default false;

-- close workouts that were started more than 24 hours ago and never finished (marked partial)
create or replace function close_old_workouts(row_id uuid) returns void
language sql security definer set search_path = public as $$
  update workout_logs wl set completed = true, partial = true
  from assignments a
  where wl.assignment_id = a.id
    and a.client_row_id = row_id
    and can_access_client(row_id)
    and not wl.completed
    and wl.started_at < now() - interval '24 hours'
    and exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done);
$$;

revoke all on function close_old_workouts(uuid) from public, anon;
grant execute on function close_old_workouts(uuid) to authenticated;

-- today's workout: the one started in the last 24 hours (finished or not), otherwise the
-- first day (in order, with exercises) with the fewest finished workouts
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
    where wl.started_at > now() - interval '24 hours'
      and (wl.completed or exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done))
    order by wl.started_at desc
    limit 1
  ),
  counts as (
    select pd.id, pd.day_number,
      count(wl.id) filter (
        where wl.completed
           or (wl.started_at <= now() - interval '24 hours'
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
