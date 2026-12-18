-- Session packs count themselves (Giorgi, 2026-10-26): every finished workout of the client
-- (on their own, with the coach, or finished with sets skipped) adds 1 to "used".
-- Opening a finished workout again, or undoing it, takes 1 off. Only changes from now on count;
-- the coach can still correct "used" by hand. Needs 26. Run in a new query. Safe to run again.

create or replace function count_pack_sessions() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  row_id uuid;
  delta int := 0;
begin
  if tg_op = 'INSERT' then
    if new.completed then delta := 1; end if;
    select client_row_id into row_id from assignments where id = new.assignment_id;
  elsif tg_op = 'UPDATE' then
    if new.completed and not old.completed then delta := 1;
    elsif old.completed and not new.completed then delta := -1;
    end if;
    select client_row_id into row_id from assignments where id = new.assignment_id;
  else
    if old.completed then delta := -1; end if;
    select client_row_id into row_id from assignments where id = old.assignment_id;
  end if;
  if delta <> 0 and row_id is not null then
    update session_packs set used = greatest(0, used + delta) where client_row_id = row_id;
  end if;
  return null;
end $$;

drop trigger if exists workout_logs_count_pack on workout_logs;
create trigger workout_logs_count_pack
after insert or update of completed or delete on workout_logs
for each row execute function count_pack_sessions();

notify pgrst, 'reload schema';
