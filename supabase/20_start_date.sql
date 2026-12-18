-- Feature 5 fix: a program assigned with a future start date showed up for the client at once.
-- Now client_today_day() (Today + which videos a client may open) only uses programs that
-- have started (start date today or earlier, Georgia time). Needs 18. Run in a new query. Safe to run again.

create or replace function client_today_day(row_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  with a as (
    select id, program_id from assignments
    where client_row_id = row_id and can_access_client(row_id)
      and start_date <= (now() at time zone 'Asia/Tbilisi')::date
    order by start_date desc, id desc
    limit 1
  ),
  today_log as (
    select wl.day_id from workout_logs wl join a on wl.assignment_id = a.id
    where wl.performed_on = (now() at time zone 'Asia/Tbilisi')::date
    order by wl.completed desc
    limit 1
  ),
  counts as (
    select pd.id, pd.day_number, count(wl.id) filter (where wl.completed) as done
    from a
    join program_days pd on pd.program_id = a.program_id
    left join workout_logs wl on wl.day_id = pd.id and wl.assignment_id = a.id
    group by pd.id, pd.day_number
  )
  select coalesce(
    (select day_id from today_log),
    (select id from counts order by done, day_number, id limit 1)
  );
$$;

revoke all on function client_today_day(uuid) from public, anon;
grant execute on function client_today_day(uuid) to authenticated;

notify pgrst, 'reload schema';
