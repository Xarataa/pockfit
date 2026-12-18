-- Security fix for 64 ("Taken?"), 2026-11-06. A swapped set must belong to an exercise of that workout's
-- own day. Before this, a client could save a set in their workout pointing to another program's
-- exercise row and so read another coach's private exercise (name, how-to, video) through the
-- "client reads alternative exercises" policy. Now both the swap check and the read rule require the
-- program exercise to be on the workout's day. Needs 64. Run in a new query. Safe to run again.

create or replace function check_swap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.swapped_exercise_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.swapped_exercise_id is not distinct from old.swapped_exercise_id then return new; end if;
  if not is_feature_on('taken_alternatives') then raise exception 'This update is not on yet.'; end if;
  -- the exercise row must be on this workout's day
  if not exists (
    select 1 from program_exercises pe join workout_logs w on w.day_id = pe.day_id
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

-- a client reads a done-instead exercise only through a set of their own workout whose exercise row is
-- on that workout's day (and the coach's picks of their assigned programs, as before)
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
    join assignments a on a.id = w.assignment_id
    join clients c on c.id = a.client_row_id
    where s.swapped_exercise_id = ex and c.client_id = auth.uid()
  );
$$;

notify pgrst, 'reload schema';
