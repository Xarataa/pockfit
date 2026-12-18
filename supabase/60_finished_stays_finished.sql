-- A finished workout stays finished (Giorgi, 2026-11-05). The client can still untick or fix sets,
-- but only the coach can open a finished workout again or remove it. Before, unticking a set of a
-- finished workout opened it again and took 1 off the session pack, so a full pack could be "refilled".
-- Deleting an account still works (it doesn't run as a signed-in user). Needs 59. Run in a new query.
-- Safe to run again.

create or replace function guard_finished_workout() returns trigger
language plpgsql security invoker as $$
declare
  row_id uuid;
begin
  if not old.completed or current_user not in ('authenticated', 'anon') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_op = 'UPDATE' and new.completed then return new; end if;
  select client_row_id into row_id from assignments where id = old.assignment_id;
  if not is_coach_of(row_id) then
    raise exception 'A finished workout stays finished. Ask your coach to change it.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

drop trigger if exists workout_logs_guard_finished on workout_logs;
create trigger workout_logs_guard_finished
before update of completed or delete on workout_logs
for each row execute function guard_finished_workout();

notify pgrst, 'reload schema';
