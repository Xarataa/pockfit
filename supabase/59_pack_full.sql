-- Session pack full (Giorgi, 2026-11-05). A pack never goes over its total (it showed 13 of 12).
-- When used = total, the client's program is paused until the coach taps "Paid" (pack starts again
-- at 0 of the same total) or "Not paid" (coaching ends, the app's normal End coaching).
--  * "used" stops at the total
--  * a client can't start a new program workout while their pack is full (the coach still can)
-- Needs 50. Run in a new query. Safe to run again.

-- 1. packs already over their total go back to the total
update session_packs set used = total where used > total;

-- 2. counting finished workouts (27, 50) now stops at the total
create or replace function count_pack_sessions() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  row_id uuid;
  du int := 0;
  dm int := 0;
begin
  if tg_op <> 'DELETE' then
    if new.completed then du := du + 1; end if;
    if new.completed and new.missed then dm := dm + 1; end if;
    select client_row_id into row_id from assignments where id = new.assignment_id;
  end if;
  if tg_op <> 'INSERT' then
    if old.completed then du := du - 1; end if;
    if old.completed and old.missed then dm := dm - 1; end if;
    if row_id is null then select client_row_id into row_id from assignments where id = old.assignment_id; end if;
  end if;
  if (du <> 0 or dm <> 0) and row_id is not null then
    update session_packs
      set used = greatest(0, least(total, used + du)), missed = greatest(0, least(999, missed + dm))
      where client_row_id = row_id;
  end if;
  return null;
end $$;

-- 3. a client with a full pack can't start a new workout of the program
create or replace function guard_pack_full() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  row_id uuid;
begin
  select client_row_id into row_id from assignments where id = new.assignment_id;
  if row_id is null or is_coach_of(row_id) then return new; end if;
  if exists (select 1 from session_packs p where p.client_row_id = row_id and p.total > 0 and p.used >= p.total) then
    raise exception 'Your session pack is used up. Your coach will renew it.';
  end if;
  return new;
end $$;

drop trigger if exists workout_logs_pack_full on workout_logs;
create trigger workout_logs_pack_full
before insert on workout_logs
for each row execute function guard_pack_full();

-- 4. when coaching ends, the client keeps the calories and macros their coach set (52 started the
--    "no coach" row empty). Copied once, when the row becomes "no coach"; after that they change them.
create or replace function my_solo_row() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r uuid;
  was text;
  my_role text;
  my_name text;
begin
  if auth.uid() is null then return null; end if;
  select role, full_name into my_role, my_name from profiles where id = auth.uid();
  if my_role is distinct from 'client' then return null; end if;
  if exists (select 1 from clients where client_id = auth.uid() and coach_id is not null and status in ('active', 'paused')) then
    return null;
  end if;
  select id, status into r, was from clients where client_id = auth.uid() and coach_id is null;
  if r is null then
    insert into clients (coach_id, client_id, display_name, status, invite_token)
    values (null, auth.uid(), left(coalesce(nullif(trim(my_name), ''), 'Me'), 80), 'solo', null)
    on conflict (client_id) where coach_id is null do nothing;
    select id into r from clients where client_id = auth.uid() and coach_id is null;
  end if;
  if was is distinct from 'solo' then
    update clients set status = 'solo' where id = r;
    insert into nutrition_targets (client_row_id, kcal, protein_g, carbs_g, fat_g)
    select r, nt.kcal, nt.protein_g, nt.carbs_g, nt.fat_g
      from nutrition_targets nt join clients c on c.id = nt.client_row_id
      where c.client_id = auth.uid() and c.coach_id is not null and c.status = 'ended'
      order by nt.updated_at desc, c.created_at desc
      limit 1
    on conflict (client_row_id) do update
      set kcal = excluded.kcal, protein_g = excluded.protein_g, carbs_g = excluded.carbs_g, fat_g = excluded.fat_g, updated_at = now();
  end if;
  return r;
end $$;
revoke all on function my_solo_row() from public, anon;
grant execute on function my_solo_row() to authenticated;

notify pgrst, 'reload schema';
