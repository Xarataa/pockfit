-- Missed workouts (Giorgi, 2026-11-03). Under "Mark done – trained with me" the coach can mark
-- "Missed – counts as used": a finished workout log with missed = true.
--  * it counts as used in the session pack, and adds 1 to session_packs.missed (49)
--  * the client's program moves on to the next day right away
--  * only the coach can mark a workout missed or change a missed one
-- Needs 49. Run in a new query. Safe to run again.

alter table workout_logs add column if not exists missed boolean not null default false;

-- 1. session packs count finished workouts (27) and now missed ones too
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
    update session_packs set used = greatest(0, used + du), missed = greatest(0, missed + dm) where client_row_id = row_id;
  end if;
  return null;
end $$;

drop trigger if exists workout_logs_count_pack on workout_logs;
create trigger workout_logs_count_pack
after insert or update of completed, missed or delete on workout_logs
for each row execute function count_pack_sessions();

-- 2. only the client's coach marks a workout missed, or changes a missed one
create or replace function guard_missed_workout() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  row_id uuid;
begin
  if not new.missed and (tg_op = 'INSERT' or not old.missed) then return new; end if;
  select client_row_id into row_id from assignments where id = new.assignment_id;
  if not is_coach_of(row_id) then
    raise exception 'Only the coach can mark a workout as missed';
  end if;
  return new;
end $$;

drop trigger if exists workout_logs_guard_missed on workout_logs;
create trigger workout_logs_guard_missed
before insert or update on workout_logs
for each row execute function guard_missed_workout();

-- 3. which day the client trains today (38): a missed workout moves the order on at once
create or replace function client_today_day(row_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  with a as (
    select id, program_id, next_day_id, next_day_at from assignments
    where client_row_id = row_id and can_access_client(row_id)
      and start_date <= (now() at time zone 'Asia/Tbilisi')::date
      and (ended_on is null or ended_on > (now() at time zone 'Asia/Tbilisi')::date)
    order by start_date desc, id desc
    limit 1
  ),
  -- the program's days that have exercises, in order: 0, 1, 2, ...
  days as (
    select pd.id, row_number() over (order by pd.day_number, pd.id) - 1 as idx, count(*) over () as n
    from a join program_days pd on pd.program_id = a.program_id
    where exists (select 1 from program_exercises pe where pe.day_id = pd.id and not pe.hidden)
  ),
  anchor as (
    select d.idx, d.n, a.next_day_at from a join days d on d.id = a.next_day_id
  ),
  -- workouts trained since the pick (done, or with ticked sets)
  since_pick as (
    select wl.day_id, wl.started_at, wl.missed from workout_logs wl
    join a on wl.assignment_id = a.id
    join anchor on wl.started_at >= anchor.next_day_at
    where wl.completed or exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done)
  ),
  -- a missed workout moves the order on, but never keeps its day on screen for 12 hours
  picked as (
    select coalesce(
      (select day_id from since_pick where started_at > now() - interval '12 hours' and not missed order by started_at desc limit 1),
      (select d.id from days d, anchor where d.idx = (anchor.idx + (select count(*) from since_pick)) % anchor.n)
    ) as day_id
  ),
  current_log as (
    select wl.day_id from workout_logs wl join a on wl.assignment_id = a.id
    where wl.started_at > now() - interval '12 hours' and not wl.missed
      and (wl.completed or exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done))
    order by wl.started_at desc
    limit 1
  ),
  counts as (
    select pd.id, pd.day_number,
      count(wl.id) filter (
        where wl.completed
           or (wl.started_at <= now() - interval '12 hours'
               and exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done))
      ) as done
    from a
    join program_days pd on pd.program_id = a.program_id
    left join workout_logs wl on wl.day_id = pd.id and wl.assignment_id = a.id
    where exists (select 1 from program_exercises pe where pe.day_id = pd.id and not pe.hidden)
    group by pd.id, pd.day_number
  )
  select coalesce(
    (select day_id from picked),
    (select day_id from current_log),
    (select id from counts order by done, day_number, id limit 1)
  );
$$;

revoke all on function client_today_day(uuid) from public, anon;
grant execute on function client_today_day(uuid) to authenticated;

notify pgrst, 'reload schema';
