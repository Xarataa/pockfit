-- 121: Program builder, part 2 (docs/PROGRAM_SHOP_PLAN.md section 12, mock-up marketing/mockups/program-builder-weeks.png screen 4).
-- Each program exercise can now:
--   measure   = what it counts: 'reps' (as before), 'time' (reps holds seconds, e.g. plank 180) or 'distance' (reps holds metres)
--   link_next = done as a superset with the next exercise of the same day (A1 + A2, then rest)
--   drops     = 0-3 drop sets after the last set (lighter weight, no rest)
-- set_logs.reps keeps the seconds or metres the trainee did. Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

alter table program_exercises add column if not exists measure text not null default 'reps';
alter table program_exercises add column if not exists link_next boolean not null default false;
alter table program_exercises add column if not exists drops smallint not null default 0;
do $$ begin
  alter table program_exercises add constraint program_exercises_measure_check check (measure in ('reps', 'time', 'distance'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table program_exercises add constraint program_exercises_drops_check check (drops between 0 and 3);
exception when duplicate_object then null; end $$;

-- copying a day or a week keeps the new settings; "+1 rep" only changes exercises counted in reps
create or replace function copy_day_exercises(from_day uuid, to_day uuid, add_reps int, add_sets int) returns void
language sql security definer set search_path = public as $$
  insert into program_exercises (day_id, exercise_id, position, sets, reps, notes, alt_exercise_id, measure, link_next, drops)
  select to_day, exercise_id, position, greatest(1, sets + add_sets),
         case when measure = 'reps' then bump_reps(reps, add_reps) else reps end,
         notes, alt_exercise_id, measure, link_next, drops
  from program_exercises where day_id = from_day and not hidden;
$$;
revoke all on function copy_day_exercises(uuid, uuid, int, int) from public, anon, authenticated;
