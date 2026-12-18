-- 122: Program builder, part 3 (docs/PROGRAM_SHOP_PLAN.md section 12, mock-up program-builder-weeks.png screen 5).
-- After the last day the program starts again (loop, as before) or stops ("program finished").
-- Weight increase: every N rounds the trainee's Today suggests last time's weight + add_kg (e.g. +1.25 kg every 2 rounds).
-- A "round" = how many times the trainee already did today's day. Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

alter table programs add column if not exists after_last text not null default 'loop';
alter table programs add column if not exists add_kg numeric(5,2) not null default 0;
alter table programs add column if not exists add_every smallint not null default 2;
do $$ begin
  alter table programs add constraint programs_after_last_check check (after_last in ('loop', 'stop'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table programs add constraint programs_add_kg_check check (add_kg between 0 and 50);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table programs add constraint programs_add_every_check check (add_every between 1 and 12);
exception when duplicate_object then null; end $$;

-- for the trainee's Today: which round today's day is in, whether a "stop" program is finished, and the rule
create or replace function client_program_round(row_id uuid) returns json
language sql stable security definer set search_path = public as $$
  with a as (
    select asg.id, asg.program_id, p.after_last, p.add_kg, p.add_every from assignments asg
    join programs p on p.id = asg.program_id
    where asg.client_row_id = row_id and can_access_client(row_id)
      and asg.start_date <= (now() at time zone 'Asia/Tbilisi')::date
      and (asg.ended_on is null or asg.ended_on > (now() at time zone 'Asia/Tbilisi')::date)
    order by asg.start_date desc, asg.id desc
    limit 1
  ),
  -- workouts that count: finished, missed, or with a ticked set
  logs as (
    select wl.day_id, wl.started_at from workout_logs wl join a on wl.assignment_id = a.id
    where wl.completed or wl.missed or exists (select 1 from set_logs s where s.workout_log_id = wl.id and s.done)
  ),
  days as (
    select pd.id from a join program_days pd on pd.program_id = a.program_id
    where exists (select 1 from program_exercises pe where pe.day_id = pd.id and not pe.hidden)
  ),
  today as (select client_today_day(row_id) as id)
  select json_build_object(
    'round', (select count(*) from logs, today where logs.day_id = today.id and logs.started_at <= now() - interval '12 hours'),
    'finished', (select a.after_last = 'stop' from a)
      and exists (select 1 from days)
      and not exists (select 1 from days d where not exists (select 1 from logs l where l.day_id = d.id))
      and not exists (select 1 from logs where started_at > now() - interval '12 hours'),
    'add_kg', (select add_kg from a),
    'add_every', (select add_every from a)
  )
  from (select 1) one where exists (select 1 from a);
$$;
revoke all on function client_program_round(uuid) from public, anon;
grant execute on function client_program_round(uuid) to authenticated;

notify pgrst, 'reload schema';
