-- Update 1, module "Taken?" alternatives (Giorgi, 2026-11-06; docs section 11). Behind the switch
-- 'taken_alternatives' (63): machine busy → the client (or the coach in "Log sets") does another
-- exercise instead, for today only, before the first set of it is ticked. The program doesn't change.
--   program_exercises.alt_exercise_id = the coach's pick ("If taken, do:"), own exercise or starter
--   exercises.alt_exercise_id         = the admin's pick for a starter exercise (starter only)
--   set_logs.swapped_exercise_id      = what was done instead (empty = as planned); weights count for it
-- No foreign keys on purpose: a second link from program_exercises to exercises would confuse the
-- app's existing "program_exercises → exercises(name)" reads. Triggers check the values instead.
-- Needs 47 and 63. Run in a new query. Safe to run again.

alter table program_exercises add column if not exists alt_exercise_id uuid;
alter table exercises add column if not exists alt_exercise_id uuid;
alter table set_logs add column if not exists swapped_exercise_id uuid;

-- the coach's pick must be the coach's own exercise or a starter one, and not the exercise itself
create or replace function check_program_alt() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.alt_exercise_id is null then return new; end if;
  if new.alt_exercise_id = new.exercise_id then new.alt_exercise_id := null; return new; end if;
  if not exists (
    select 1 from exercises e
    join program_days pd on pd.id = new.day_id
    join programs p on p.id = pd.program_id
    where e.id = new.alt_exercise_id and (e.coach_id is null or e.coach_id = p.coach_id)
  ) then
    raise exception 'Pick one of your exercises or a starter exercise.';
  end if;
  return new;
end $$;
drop trigger if exists program_alt_check on program_exercises;
create trigger program_alt_check before insert or update of alt_exercise_id, exercise_id on program_exercises
  for each row execute function check_program_alt();

-- the admin's pick: starter exercises only, pointing to another starter exercise
create or replace function check_starter_alt() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.alt_exercise_id is null then return new; end if;
  if new.coach_id is not null or new.alt_exercise_id = new.id
     or not exists (select 1 from exercises e where e.id = new.alt_exercise_id and e.coach_id is null) then
    raise exception 'A starter exercise can only have another starter exercise as its alternative.';
  end if;
  return new;
end $$;
drop trigger if exists starter_alt_check on exercises;
create trigger starter_alt_check before insert or update of alt_exercise_id on exercises
  for each row execute function check_starter_alt();

-- a deleted exercise stops being anyone's alternative (history in set_logs keeps its id)
create or replace function clear_alt_refs() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update program_exercises set alt_exercise_id = null where alt_exercise_id = old.id;
  update exercises set alt_exercise_id = null where alt_exercise_id = old.id;
  return old;
end $$;
drop trigger if exists exercise_alt_cleanup on exercises;
create trigger exercise_alt_cleanup after delete on exercises
  for each row execute function clear_alt_refs();

-- a swap: only while the update is on for this person, and only to the coach's pick or a starter exercise
create or replace function check_swap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.swapped_exercise_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.swapped_exercise_id is not distinct from old.swapped_exercise_id then return new; end if;
  if not is_feature_on('taken_alternatives') then raise exception 'This update is not on yet.'; end if;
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
drop trigger if exists set_swap_check on set_logs;
create trigger set_swap_check before insert or update of swapped_exercise_id on set_logs
  for each row execute function check_swap();

-- clients read their coach's picks and the exercises they did instead (names, how-to, video)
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
    join assignments a on a.id = w.assignment_id
    join clients c on c.id = a.client_row_id
    where s.swapped_exercise_id = ex and c.client_id = auth.uid()
  );
$$;
revoke all on function client_can_read_alt(uuid) from public, anon;
grant execute on function client_can_read_alt(uuid) to authenticated;

drop policy if exists "client reads alternative exercises" on exercises;
create policy "client reads alternative exercises" on exercises for select to authenticated
  using (client_can_read_alt(id));

-- videos: clients open today's workout videos, now also of the coach's picks for today's exercises
-- (same as 29 plus alt_exercise_id; starter videos are open to everyone since 47)
drop policy if exists "coach reads own videos" on storage.objects;
create policy "coach reads own videos"
on storage.objects for select to authenticated
using (
  bucket_id = 'exercise-videos'
  and (
    (storage.foldername(objects.name))[1] = auth.uid()::text
    or exists (
      select 1 from clients c
      join program_exercises pe on pe.day_id = client_today_day(c.id) and not pe.hidden
      join exercises e on e.id = pe.exercise_id or e.id = pe.alt_exercise_id
      where c.client_id = auth.uid()
        and c.status <> 'ended'
        and e.video_path = objects.name
    )
  )
);

notify pgrst, 'reload schema';
