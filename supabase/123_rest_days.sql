-- 123: Rest days inside a program (option B, mock-up marketing/mockups/rest-days.png).
-- A rest day is a program day with rest = true and no exercises. The order of workouts does not change
-- (client_today_day already skips days without exercises); rest days only fill calendar days:
-- after a workout on date D followed by k rest days in the list, D+1 .. D+k show "Today is a rest day"
-- (after the 12-hour window), and the next workout opens on D+k+1. "Train today anyway" skips the rest.
-- Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

alter table program_days add column if not exists rest boolean not null default false;
alter table assignments add column if not exists rest_skip_on date;

-- copying a day / a week keeps rest days (120's functions, now with "rest")
create or replace function copy_program_day(day uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  d program_days;
  n int;
  nid uuid;
begin
  select * into d from program_days where id = day;
  if d.id is null or not my_program(d.program_id) then raise exception 'This program is not yours.'; end if;
  if d.week is null then
    select coalesce(max(day_number), 0) + 1 into n from program_days where program_id = d.program_id;
  else
    select coalesce(max(day_number), d.week * 100) + 1 into n from program_days where program_id = d.program_id and week = d.week;
    if n % 100 = 0 then raise exception 'A week can have at most 99 days.'; end if;
  end if;
  insert into program_days (program_id, day_number, name, week, rest) values (d.program_id, n, d.name, d.week, d.rest) returning id into nid;
  perform copy_day_exercises(d.id, nid, 0, 0);
  return nid;
end $$;
revoke all on function copy_program_day(uuid) from public, anon;
grant execute on function copy_program_day(uuid) to authenticated;

create or replace function copy_program_week(prog uuid, from_week int, copies int, add_reps int, add_sets int) returns int
language plpgsql security definer set search_path = public as $$
declare
  first_new int;
  k int;
  w int;
  src record;
  nid uuid;
begin
  if not my_program(prog) then raise exception 'This program is not yours.'; end if;
  if not exists (select 1 from program_days where program_id = prog and week = from_week) then
    raise exception 'This week has no days.';
  end if;
  if copies < 1 or copies > 26 then raise exception 'Copy into 1 to 26 weeks.'; end if;
  select coalesce(max(week), 0) + 1 into first_new from program_days where program_id = prog;
  if first_new + copies - 1 > 52 then raise exception 'A program can have at most 52 weeks.'; end if;
  for k in 1..copies loop
    w := first_new + k - 1;
    for src in select * from program_days where program_id = prog and week = from_week order by day_number loop
      insert into program_days (program_id, day_number, name, week, rest)
      values (prog, w * 100 + (src.day_number % 100), src.name, w, src.rest) returning id into nid;
      perform copy_day_exercises(src.id, nid, add_reps * k, add_sets * k);
    end loop;
  end loop;
  return first_new;
end $$;
revoke all on function copy_program_week(uuid, int, int, int, int) from public, anon;
grant execute on function copy_program_week(uuid, int, int, int, int) to authenticated;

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
  nxt as (select pd.name, pd.week from program_days pd where pd.id = client_today_day(row_id))
  select json_build_object(
    'rest', r.k > 0
      and r.started_at <= now() - interval '12 hours'
      and r.today > r.performed_on and r.today <= r.performed_on + r.k
      and (r.rest_skip_on is null or r.rest_skip_on <= r.performed_on)
      and (r.next_day_at is null or r.next_day_at <= r.started_at),
    'next_on', r.performed_on + r.k + 1,
    'next_name', (select name from nxt),
    'next_week', (select week from nxt)
  )
  from r;
$$;
revoke all on function client_rest_today(uuid) from public, anon;
grant execute on function client_rest_today(uuid) to authenticated;

-- "Train today anyway": the trainee skips the rest that is left and trains today
create or replace function skip_rest_today(row_id uuid) returns void
language sql security definer set search_path = public as $$
  update assignments set rest_skip_on = (now() at time zone 'Asia/Tbilisi')::date
  where id = (
    select id from assignments
    where client_row_id = row_id and can_access_client(row_id)
      and start_date <= (now() at time zone 'Asia/Tbilisi')::date
      and (ended_on is null or ended_on > (now() at time zone 'Asia/Tbilisi')::date)
    order by start_date desc, id desc
    limit 1
  );
$$;
revoke all on function skip_rest_today(uuid) from public, anon;
grant execute on function skip_rest_today(uuid) to authenticated;

notify pgrst, 'reload schema';
