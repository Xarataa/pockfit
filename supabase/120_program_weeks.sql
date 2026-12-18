-- 120: Program builder, part 1 (docs/PROGRAM_SHOP_PLAN.md section 12, mock-up marketing/mockups/program-builder-weeks.png).
-- A program is "same every week" (as before: Day 1, Day 2... in a loop) or "different each week": every day belongs to
-- a week. The order stays one list (day_number), so Today, history and best lifts work unchanged:
-- in weekly programs day_number = week * 100 + the day's place in that week (Week 2 Day 3 = 203).
-- Copy a day, copy a week (with +reps / +sets). Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

alter table programs add column if not exists weekly boolean not null default false;
alter table program_days add column if not exists week int check (week between 1 and 52);

-- owner check used below: the coach who owns the program (later also the admin for PockFit programs)
create or replace function my_program(prog uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from programs where id = prog and coach_id = auth.uid());
$$;
revoke all on function my_program(uuid) from public, anon;
grant execute on function my_program(uuid) to authenticated;

-- "10" + 1 = "11", "8-12" + 1 = "9-13"; anything else ("3 min", "AMRAP") stays as it is
create or replace function bump_reps(r text, n int) returns text
language sql immutable as $$
  select case
    when n = 0 then r
    when r ~ '^\s*\d+\s*$' then (trim(r)::int + n)::text
    when r ~ '^\s*\d+\s*-\s*\d+\s*$' then (split_part(r, '-', 1)::int + n)::text || '-' || (split_part(r, '-', 2)::int + n)::text
    else r end;
$$;

-- switch a program between "same every week" and "different each week"
create or replace function set_program_weekly(prog uuid, on_off boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not my_program(prog) then raise exception 'This program is not yours.'; end if;
  if on_off then
    -- every existing day goes into Week 1, in the same order
    update program_days d set week = 1, day_number = 100 + x.rn
    from (select id, row_number() over (order by day_number) rn from program_days where program_id = prog) x
    where d.id = x.id;
  else
    if (select count(distinct week) from program_days where program_id = prog and week is not null) > 1 then
      raise exception 'Keep one week first: delete the other weeks, then switch.';
    end if;
    update program_days d set week = null, day_number = x.rn
    from (select id, row_number() over (order by day_number) rn from program_days where program_id = prog) x
    where d.id = x.id;
  end if;
  update programs set weekly = on_off where id = prog;
end $$;
revoke all on function set_program_weekly(uuid, boolean) from public, anon;
grant execute on function set_program_weekly(uuid, boolean) to authenticated;

-- copy one day's exercises into another day
create or replace function copy_day_exercises(from_day uuid, to_day uuid, add_reps int, add_sets int) returns void
language sql security definer set search_path = public as $$
  insert into program_exercises (day_id, exercise_id, position, sets, reps, notes, alt_exercise_id)
  select to_day, exercise_id, position, greatest(1, sets + add_sets), bump_reps(reps, add_reps), notes, alt_exercise_id
  from program_exercises where day_id = from_day and not hidden;
$$;
revoke all on function copy_day_exercises(uuid, uuid, int, int) from public, anon, authenticated;

-- copy a day: the copy goes right after the last day of the same week (or at the end)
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
  insert into program_days (program_id, day_number, name, week) values (d.program_id, n, d.name, d.week) returning id into nid;
  perform copy_day_exercises(d.id, nid, 0, 0);
  return nid;
end $$;
revoke all on function copy_program_day(uuid) from public, anon;
grant execute on function copy_program_day(uuid) to authenticated;

-- copy a week into the next new weeks: copies = how many new weeks; each new week adds the change again
-- (Week 1 4×8 → Week 2 4×9 → Week 3 4×10 with +1 rep). Returns the first new week's number.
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
      insert into program_days (program_id, day_number, name, week)
      values (prog, w * 100 + (src.day_number % 100), src.name, w) returning id into nid;
      perform copy_day_exercises(src.id, nid, add_reps * k, add_sets * k);
    end loop;
  end loop;
  return first_new;
end $$;
revoke all on function copy_program_week(uuid, int, int, int, int) from public, anon;
grant execute on function copy_program_week(uuid, int, int, int, int) to authenticated;
