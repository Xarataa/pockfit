-- Fix: clients could edit their own nutrition targets and session packs.
-- Now: coach reads + writes, client reads only.
-- Run AFTER 06_nutrition.sql and 08_calendar.sql, in a new query.

-- helper: is the current user the coach of this client row?
create or replace function is_coach_of(row_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from clients c
    where c.id = row_id and c.coach_id = auth.uid()
  );
$$;

-- nutrition_targets
drop policy if exists "access targets" on nutrition_targets;
drop policy if exists "coach manages targets" on nutrition_targets;
drop policy if exists "client reads targets" on nutrition_targets;
create policy "coach manages targets" on nutrition_targets for all
  using (is_coach_of(client_row_id)) with check (is_coach_of(client_row_id));
create policy "client reads targets" on nutrition_targets for select
  using (can_access_client(client_row_id));

-- session_packs: coach_id must be you AND the client must be yours
drop policy if exists "access packs" on session_packs;
drop policy if exists "coach manages packs" on session_packs;
drop policy if exists "client reads packs" on session_packs;
create policy "coach manages packs" on session_packs for all
  using (coach_id = auth.uid() and is_coach_of(client_row_id))
  with check (coach_id = auth.uid() and is_coach_of(client_row_id));
create policy "client reads packs" on session_packs for select
  using (can_access_client(client_row_id));
