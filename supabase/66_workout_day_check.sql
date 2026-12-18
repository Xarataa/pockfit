-- Security fix for 65 ("Taken?"), 2026-11-06. 65 checked that a swapped set's exercise is on its
-- workout's day, but a client could still create a workout log with a day from another program (the
-- workout_logs rule only checks the assignment). Now:
--   1. a workout log's day must belong to its assignment's program (new trigger on workout_logs)
--   2. check_swap and client_can_read_alt also require day ↔ assignment's program
-- Existing rows are not touched. Needs 65. Run in a new query. Safe to run again.

create or replace function check_workout_day() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.day_id is null then return new; end if;
  if not exists (
    select 1 from program_days pd join assignments a on a.program_id = pd.program_id
    where pd.id = new.day_id and a.id = new.assignment_id
  ) then
    raise exception 'This day is not part of the assigned program.';
  end if;
  return new;
end $$;
drop trigger if exists workout_day_check on workout_logs;
create trigger workout_day_check before insert or update of day_id, assignment_id on workout_logs
  for each row execute function check_workout_day();

create or replace function check_swap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.swapped_exercise_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.swapped_exercise_id is not distinct from old.swapped_exercise_id then return new; end if;
  if not is_feature_on('taken_alternatives') then raise exception 'This update is not on yet.'; end if;
  -- the exercise row must be on this workout's day, and that day in the workout's assigned program
  if not exists (
    select 1 from program_exercises pe
    join workout_logs w on w.day_id = pe.day_id
    join program_days pd on pd.id = w.day_id
    join assignments a on a.id = w.assignment_id and a.program_id = pd.program_id
    where pe.id = new.program_exercise_id and w.id = new.workout_log_id
  ) then
    raise exception 'This exercise is not part of this workout.';
  end if;
  if exists (select 1 from program_exercises pe where pe.id = new.program_exercise_id and pe.exercise_id = new.swapped_exercise_id) then
    new.swapped_exercise_id := null; -- "swapped" to the planned exercise = no swap
    return new;
  end if;
  if not exists (select 1 from exercises e where e.id = new.swapped_exercise_id and e.coach_id is null)
     and not exists (select 1 from program_exercises pe where pe.id = new.program_exercise_id and pe.alt_exercise_id = new.swapped_exercise_id) then
    raise exception 'Pick one of the suggested exercises.';
  end if;
  return new;
end $$;

create or replace function client_can_read_alt(ex uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from program_exercises pe
    join program_days pd on pd.id = pe.day_id
    join assignments a on a.program_id = pd.program_id
    join clients c on c.id = a.client_row_id
    where pe.alt_exercise_id = ex and c.client_id = auth.uid()
  ) or exists (
    select 1 from set_logs s
    join workout_logs w on w.id = s.workout_log_id
    join program_exercises pe on pe.id = s.program_exercise_id and pe.day_id = w.day_id
    join program_days pd on pd.id = w.day_id
    join assignments a on a.id = w.assignment_id and a.program_id = pd.program_id
    join clients c on c.id = a.client_row_id
    where s.swapped_exercise_id = ex and c.client_id = auth.uid()
  );
$$;

notify pgrst, 'reload schema';
