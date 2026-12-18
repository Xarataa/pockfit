-- Fix 1: "read" marks never saved (rule allowed changing only messages you sent).
--        Now read marks go through mark_read(), which only sets read_at.
-- Fix 3: anyone in a chat could delete or edit messages; a client could delete
--        their program assignment; a user could change their own role.
-- Run AFTER 09_fix_client_write.sql (uses is_coach_of), in a new query. Safe to run again.

-- messages: read + send only; nobody edits or deletes from the app
drop policy if exists "access messages" on messages;
drop policy if exists "read messages" on messages;
drop policy if exists "send messages" on messages;
create policy "read messages" on messages for select
  using (can_access_client(client_row_id));
create policy "send messages" on messages for insert
  with check (can_access_client(client_row_id) and sender_id = auth.uid());

-- mark the other person's messages in this chat as read
create or replace function mark_read(chat uuid) returns void
language sql security definer set search_path = public as $$
  update messages set read_at = now()
  where client_row_id = chat
    and sender_id <> auth.uid()
    and read_at is null
    and can_access_client(chat);
$$;

-- assignments: client reads, only the coach creates, changes or deletes
drop policy if exists "access assignments" on assignments;
drop policy if exists "read assignments" on assignments;
drop policy if exists "coach manages assignments" on assignments;
create policy "read assignments" on assignments for select
  using (can_access_client(client_row_id));
create policy "coach manages assignments" on assignments for all
  using (is_coach_of(client_row_id)) with check (is_coach_of(client_row_id));

-- profiles: people can change their name but not their role
-- (you can still change roles yourself in the Supabase dashboard / SQL Editor)
create or replace function keep_role() returns trigger
language plpgsql as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    raise exception 'Role cannot be changed from the app.';
  end if;
  return new;
end $$;

drop trigger if exists profiles_keep_role on profiles;
create trigger profiles_keep_role before update on profiles
for each row execute function keep_role();

notify pgrst, 'reload schema';
