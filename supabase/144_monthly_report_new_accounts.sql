-- 144: fix (2026-12-15): the one-off monthly report (142) kept sending "your November" to every NEW account
-- a minute after sign-up, because the run never ends and new accounts have no 'month:2026-11' mark yet.
-- Now only accounts that existed when the run was started get it. Same function as 142, one line added
-- (marked FIX). Also closes the November run. Run in a new query. Safe to run again.

create or replace function claim_monthly_reports()
returns table (user_id uuid, kind text, full_name text,
               active_days int, workouts int, kg_lifted numeric, meals int, weight_change numeric,
               best_name text, best_kg numeric,
               active_clients int, client_workouts int, client_food_days int, new_clients int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  run monthly_report_runs;
  tnow time := (now() at time zone 'Asia/Tbilisi')::time;
  today date := (now() at time zone 'Asia/Tbilisi')::date;
  m_start date;
  m_end date;
  tag text;
  pick uuid[];
  ids uuid[];
begin
  select * into run from monthly_report_runs order by started_at desc limit 1;
  if run.month is null or tnow < '11:00' or tnow >= '21:00' then return; end if;
  m_start := (run.month || '-01')::date;
  m_end := (m_start + interval '1 month')::date - 1;
  tag := 'month:' || run.month;

  -- the next 20 accounts that may get it and haven't yet
  select array_agg(x.id) into pick from (
    select p.id
    from profiles p join auth.users u on u.id = p.id
    where not p.blocked and p.tips_emails and u.email_confirmed_at is not null
      and (p.role = 'client' or (p.role = 'coach' and p.coach_status = 'approved'))
      and (run.only_email is null or lower(u.email) = lower(run.only_email))
      and not exists (select 1 from trainee_emails e where e.user_id = p.id and e.kind = tag)
      and p.created_at < run.started_at   -- FIX 144: only accounts that existed when the run started
    order by p.created_at
    limit 20
  ) x;
  if pick is null then return; end if;
  insert into trainee_emails (user_id, kind) select unnest(pick), tag on conflict do nothing;

  select array_agg(p.id) into ids from profiles p where p.id = any(pick) and p.role = 'client';

  return query
  with act as (
    select a.uid, count(distinct a.day) filter (where a.day between m_start and m_end)::int as nov_days,
           count(distinct a.day)::int as all_days
    from trainee_activity_days(coalesce(ids, '{}'), '2026-01-01') a group by a.uid
  ), t as (
    select p.id, p.full_name, p.created_at::date as joined,
      case when coalesce(act.nov_days, 0) > 0 then 'active' when coalesce(act.all_days, 0) > 0 then 'first' else 'new' end as k
    from profiles p left join act on act.uid = p.id
    where p.id = any(coalesce(ids, '{}'))
  ), tp as (
    -- the period each trainee's numbers cover
    select t.*, case when t.k = 'active' then m_start else t.joined end as d0, case when t.k = 'active' then m_end else today end as d1 from t
  ), rows_of as (
    select c.client_id as uid, c.id as rid from clients c where c.client_id = any(coalesce(ids, '{}'))
  )
  select tp.id, tp.k, tp.full_name,
    (select count(distinct a.day)::int from trainee_activity_days(array[tp.id], tp.d0) a where a.day <= tp.d1),
    (select count(*)::int from workout_logs w join assignments a on a.id = w.assignment_id join rows_of r on r.rid = a.client_row_id
       where r.uid = tp.id and w.completed and w.performed_on between tp.d0 and tp.d1),
    (select coalesce(sum(s.weight_kg * s.reps), 0) from set_logs s join workout_logs w on w.id = s.workout_log_id
       join assignments a on a.id = w.assignment_id join rows_of r on r.rid = a.client_row_id
       where r.uid = tp.id and s.done and w.performed_on between tp.d0 and tp.d1),
    (select count(*)::int from food_logs f join rows_of r on r.rid = f.client_row_id where r.uid = tp.id and f.logged_on between tp.d0 and tp.d1),
    (select round(lw.w - fw.w, 1) from
       (select m.weight_kg w from measurements m join rows_of r on r.rid = m.client_row_id where r.uid = tp.id and m.weight_kg is not null and m.measured_on between tp.d0 and tp.d1 order by m.measured_on asc limit 1) fw,
       (select m.weight_kg w from measurements m join rows_of r on r.rid = m.client_row_id where r.uid = tp.id and m.weight_kg is not null and m.measured_on between tp.d0 and tp.d1 order by m.measured_on desc limit 1) lw,
       (select count(*) n from measurements m join rows_of r on r.rid = m.client_row_id where r.uid = tp.id and m.weight_kg is not null and m.measured_on between tp.d0 and tp.d1) cnt
     where cnt.n >= 2),
    b.name, b.kg,
    null::int, null::int, null::int, null::int
  from tp
  left join lateral (
    select coalesce(ex2.name, ex.name) as name, s.weight_kg as kg
    from set_logs s join workout_logs w on w.id = s.workout_log_id
    join assignments a on a.id = w.assignment_id join rows_of r on r.rid = a.client_row_id
    join program_exercises pe on pe.id = s.program_exercise_id join exercises ex on ex.id = pe.exercise_id
    left join exercises ex2 on ex2.id = s.swapped_exercise_id
    where r.uid = tp.id and s.done and s.weight_kg > 0 and w.performed_on between tp.d0 and tp.d1
    order by s.weight_kg desc limit 1
  ) b on true
  union all
  select p.id, 'coach', p.full_name, null, null, null, null, null, null, null,
    (select count(*)::int from clients c where c.coach_id = p.id and c.status in ('active', 'paused')),
    (select count(*)::int from workout_logs w join assignments a on a.id = w.assignment_id join clients c on c.id = a.client_row_id
       where c.coach_id = p.id and w.completed and w.performed_on between m_start and m_end),
    (select count(*)::int from (select distinct f.client_row_id, f.logged_on from food_logs f join clients c on c.id = f.client_row_id
       where c.coach_id = p.id and f.logged_on between m_start and m_end) x),
    (select count(*)::int from clients c where c.coach_id = p.id and c.client_id is not null and c.created_at::date between m_start and m_end)
  from profiles p where p.id = any(pick) and p.role = 'coach';
end $$;
revoke all on function claim_monthly_reports() from public, anon, authenticated;
grant execute on function claim_monthly_reports() to service_role;

notify pgrst, 'reload schema';

-- November is done (sent to everyone on 2026-12-12): close the run so nothing more goes out.
delete from monthly_report_runs where month = '2026-11';
