-- 145: welcome email right after sign-up (Giorgi, 2026-12-15). New trainees signed up and did nothing, and the
-- first "first step" email only came 24 hours later. Now:
-- * 'welcome': the same "first step" email (api/_email.js), about 5 minutes after the email is confirmed,
--   to a trainee on their own who has logged nothing yet. Replaces 'day2' (nobody gets both: an account that
--   already got 'day2' does not get 'welcome').
-- * 'day5' stays: 4-6 days after sign-up, nothing logged in the last 3 days.
-- Sent 11:00-20:00 Georgian time, so a night sign-up gets it at 11:00. Each once (trainee_emails).
-- Needs 141 and the code that knows 'welcome' (pushed before running this). Run in a new query. Safe to run again.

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
  -- trainees on their own, under 7 days old, email confirmed at least 5 minutes ago, emails on
  select array_agg(p.id) into ids
  from profiles p join auth.users u on u.id = p.id
  where p.role = 'client' and not p.blocked and p.tips_emails
    and u.email_confirmed_at is not null and u.email_confirmed_at <= now() - interval '5 minutes'
    and p.created_at > now() - interval '7 days'
    and not exists (select 1 from clients c where c.client_id = p.id and c.status in ('active', 'paused'));
  if ids is null then return; end if;
  return query
  with last_day as (
    select a.uid, max(a.day) as d from trainee_activity_days(ids, today - 14) a group by a.uid
  ), due as (
    select p.id, p.full_name as fname,
      case when p.created_at > now() - interval '3 days' then 'welcome' when p.created_at <= now() - interval '4 days' then 'day5' end as k,
      l.d
    from profiles p left join last_day l on l.uid = p.id
    where p.id = any(ids)
  ), pick as (
    select due.id, due.fname, due.k from due
    where (due.k = 'welcome' and due.d is null
           and not exists (select 1 from trainee_emails e where e.user_id = due.id and e.kind = 'day2'))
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

notify pgrst, 'reload schema';
