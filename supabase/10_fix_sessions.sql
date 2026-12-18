-- Fix: clients could delete (and see the rule cover) their own calendar sessions.
-- Now: coach reads + writes own sessions, client reads only.
-- Run AFTER 09_fix_client_write.sql (uses is_coach_of), in a new query.

drop policy if exists "access sessions" on sessions;
drop policy if exists "coach manages sessions" on sessions;
drop policy if exists "client reads sessions" on sessions;

-- open slots have no client; booked ones must be your client
create policy "coach manages sessions" on sessions for all
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and (client_row_id is null or is_coach_of(client_row_id)));

create policy "client reads sessions" on sessions for select
  using (client_row_id is not null and can_access_client(client_row_id));
