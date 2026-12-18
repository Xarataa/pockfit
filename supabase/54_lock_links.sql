-- Two security fixes after the 2026-11-03 list (found by an automated review). Run in a new query. Safe to run again.
--
-- 1. Only the link functions may connect a person to a client row. Before this, a coach could
--    write any account's id into client_id on their own row, and then (53) read that person's
--    exercise notes, or show up as that person's coach. Now client_id can only be set by
--    accept_invite / my_solo_row (database functions), never straight from the app.
--    Database functions and automatic clean-ups run as the database owner, so they pass.
create or replace function guard_client_link() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and new.client_id is not null then
      raise exception 'A client is linked only through their invite link.';
    end if;
    if tg_op = 'UPDATE' and new.client_id is distinct from old.client_id then
      raise exception 'A client is linked only through their invite link.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists clients_guard_link on clients;
create trigger clients_guard_link
before insert or update of client_id on clients
for each row execute function guard_client_link();

-- 2. A client can't delete a workout the coach marked missed (that would lower the pack's
--    used / missed counts). The coach can (Undo). Deleting an account still works.
create or replace function guard_missed_delete() returns trigger
language plpgsql security invoker as $$
declare
  row_id uuid;
begin
  if not old.missed or current_user not in ('authenticated', 'anon') then return old; end if;
  select client_row_id into row_id from assignments where id = old.assignment_id;
  if not is_coach_of(row_id) then
    raise exception 'Only the coach can remove a missed workout';
  end if;
  return old;
end $$;

drop trigger if exists workout_logs_guard_missed_delete on workout_logs;
create trigger workout_logs_guard_missed_delete
before delete on workout_logs
for each row execute function guard_missed_delete();

notify pgrst, 'reload schema';
