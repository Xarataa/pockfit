-- 141: emails that bring trainees back (Giorgi, 2026-12-12). Most new trainees on their own logged nothing
-- and never came back, and only a few have phone notifications on, so email does the reminding:
-- * day 2: a trainee on their own who has logged nothing yet ("start with one small step")
-- * day 5: a trainee on their own with nothing logged in the last 3 days
-- * every Monday: "your week in numbers" (workouts, days with food, average kcal, weight change) for
--   every trainee who logged something last week (with a coach too)
-- The every-minute timer (api/nudges.js → claim_trainee_reminders / claim_weekly_summaries) sends them
-- through Resend between 11:00 and 20:00 Georgian time, plus a phone notification where it is on.
-- Each email is marked in trainee_emails at once, so it never goes twice. Profile → Emails turns them off
-- (profiles.tips_emails). Needs 01, 06, 43 (blocked) and 52 (solo rows). Run in a new query. Safe to run again.

alter table profiles add column if not exists tips_emails boolean not null default true;

create table if not exists trainee_emails (
  user_id uuid not null references profiles(id) on delete cascade,
  kind text not null, -- 'day2', 'day5' or 'week:2026-12-14' (the Monday it was sent for)
  sent_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table trainee_emails enable row level security;
-- no policies on purpose: only the timer (server key) uses it

-- every day a trainee did something (food, a workout, a measurement), over all their client rows
create or replace function trainee_activity_days(uids uuid[], since date)
returns table (uid uuid, day date)
language sql stable security definer set search_path = public as $$
  select c.client_id, x.d
  from clients c
  join lateral (
    select f.logged_on as d from food_logs f where f.client_row_id = c.id and f.logged_on >= since
    union
    select w.performed_on from workout_logs w join assignments a on a.id = w.assignment_id
      where a.client_row_id = c.id and w.performed_on >= since
    union
    select m.measured_on from measurements m where m.client_row_id = c.id and m.measured_on >= since
  ) x on true
  where c.client_id = any(uids);
$$;
revoke all on function trainee_activity_days(uuid[], date) from public, anon, authenticated;

-- day 2 and day 5 reminders to send now
create or replace function claim_trainee_reminders()
returns table (user_id uuid, kind text, full_name text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  tnow time := (now() at time zone 'Asia/Tbilisi')::time;
  today date := (now() at time zone 'Asia/Tbilisi')::date;
  ids uuid[];
begin
  if tnow < '11:00' or tnow >= '20:00' then return; end if;
  -- trainees on their own, 1 to 7 days old, email confirmed, emails on
  select array_agg(p.id) into ids
  from profiles p join auth.users u on u.id = p.id
  where p.role = 'client' and not p.blocked and p.tips_emails and u.email_confirmed_at is not null
    and p.created_at <= now() - interval '1 day' and p.created_at > now() - interval '7 days'
    and not exists (select 1 from clients c where c.client_id = p.id and c.status in ('active', 'paused'));
  if ids is null then return; end if;
  return query
  with last_day as (
    select a.uid, max(a.day) as d from trainee_activity_days(ids, today - 14) a group by a.uid
  ), due as (
    select p.id, p.full_name as fname,
      case when p.created_at > now() - interval '3 days' then 'day2' when p.created_at <= now() - interval '4 days' then 'day5' end as k,
      l.d
    from profiles p left join last_day l on l.uid = p.id
    where p.id = any(ids)
  ), pick as (
    select due.id, due.fname, due.k from due
    where (due.k = 'day2' and due.d is null)
       or (due.k = 'day5' and (due.d is null or due.d < today - 2))
  ), ins as (
    insert into trainee_emails (user_id, kind)
    select pick.id, pick.k from pick
    on conflict do nothing
    returning trainee_emails.user_id as uid, trainee_emails.kind as k
  )
  select ins.uid, ins.k, pick.fname from ins join pick on pick.id = ins.uid;
end $$;
revoke all on function claim_trainee_reminders() from public, anon, authenticated;
grant execute on function claim_trainee_reminders() to service_role;

-- Monday summaries to send now, with last week's numbers (Monday to Sunday, Georgian time)
create or replace function claim_weekly_summaries()
returns table (user_id uuid, full_name text, workouts int, food_days int, avg_kcal int,
               weight_now numeric, weight_change numeric, active_days int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  tnow timestamp := now() at time zone 'Asia/Tbilisi';
  wk_end date := (now() at time zone 'Asia/Tbilisi')::date - 1; -- Sunday
  wk_start date := (now() at time zone 'Asia/Tbilisi')::date - 7; -- last Monday
  tag text := 'week:' || ((now() at time zone 'Asia/Tbilisi')::date)::text;
  ids uuid[];
begin
  if extract(isodow from tnow) <> 1 or tnow::time < '11:00' or tnow::time >= '20:00' then return; end if;
  select array_agg(p.id) into ids
  from profiles p join auth.users u on u.id = p.id
  where p.role = 'client' and not p.blocked and p.tips_emails and u.email_confirmed_at is not null
    and not exists (select 1 from trainee_emails e where e.user_id = p.id and e.kind = tag);
  if ids is null then return; end if;
  return query
  with act as (
    select a.uid, count(distinct a.day)::int as n from trainee_activity_days(ids, wk_start) a
    where a.day <= wk_end group by a.uid
  ), ins as (
    insert into trainee_emails (user_id, kind)
    select act.uid, tag from act where act.n > 0
    on conflict do nothing
    returning trainee_emails.user_id as uid
  ), rows_of as (
    select c.client_id as uid, c.id as rid from clients c join ins on ins.uid = c.client_id
  )
  select ins.uid, p.full_name,
    (select count(*)::int from workout_logs w join assignments a on a.id = w.assignment_id join rows_of r on r.rid = a.client_row_id
       where r.uid = ins.uid and w.completed and w.performed_on between wk_start and wk_end),
    (select count(distinct f.logged_on)::int from food_logs f join rows_of r on r.rid = f.client_row_id
       where r.uid = ins.uid and f.logged_on between wk_start and wk_end),
    (select (sum(f.kcal) / nullif(count(distinct f.logged_on), 0))::int from food_logs f join rows_of r on r.rid = f.client_row_id
       where r.uid = ins.uid and f.logged_on between wk_start and wk_end),
    wn.w,
    case when wn.w is not null and wb.w is not null then round(wn.w - wb.w, 1) end,
    act.n
  from ins
  join profiles p on p.id = ins.uid
  join act on act.uid = ins.uid
  -- newest weight up to Sunday, and the newest one before last week (for the change)
  left join lateral (select m.weight_kg as w from measurements m join rows_of r on r.rid = m.client_row_id
    where r.uid = ins.uid and m.weight_kg is not null and m.measured_on <= wk_end order by m.measured_on desc limit 1) wn on true
  left join lateral (select m.weight_kg as w from measurements m join rows_of r on r.rid = m.client_row_id
    where r.uid = ins.uid and m.weight_kg is not null and m.measured_on < wk_start order by m.measured_on desc limit 1) wb on true;
end $$;
revoke all on function claim_weekly_summaries() from public, anon, authenticated;
grant execute on function claim_weekly_summaries() to service_role;

notify pgrst, 'reload schema';
