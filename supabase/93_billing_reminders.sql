-- Billing step 8 (part 1): phone reminders before a coach's free trial ends (docs/BILLING_PLAN.md step 8).
--   'trial_3' = 3 days left · 'trial_1' = 1 day left · 'ended' = the trial (or paid / free time) has ended.
-- Only coaches with the 'billing' switch on for them (coach_access, 82/88) and a subscription row; each reminder
-- goes once per end date (a longer trial or new free time gives new reminders). Sent between 11:00 and 20:00
-- Georgian time by the existing every-minute timer (api/nudges.js → claim_due_billing_reminders).
-- Reminders for payments (card failed, plan renews) come with Flitt.
-- Needs 82, 88. Run in a new query. Safe to run again.

create table if not exists billing_reminders (
  coach_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('trial_3', 'trial_1', 'ended')),
  for_date date not null,
  sent_at timestamptz not null default now(),
  primary key (coach_id, kind, for_date)
);
alter table billing_reminders enable row level security;
-- no policies on purpose: only the function below uses it

create or replace function claim_due_billing_reminders()
returns table (to_coach uuid, kind text, days_left int)
language plpgsql security definer set search_path = public as $$
declare
  tnow time := (now() at time zone 'Asia/Tbilisi')::time;
begin
  if tnow < '11:00' or tnow >= '20:00' then return; end if;
  return query
  with due as (
    select s.coach_id, a.state, a.days_left, a.ends_at,
      case
        when a.state = 'trial' and a.days_left between 2 and 3 then 'trial_3'
        when a.state = 'trial' and a.days_left = 1 then 'trial_1'
        when a.state = 'locked' and a.ends_at > now() - interval '3 days' then 'ended'
      end as k
    from subscriptions s
    join profiles p on p.id = s.coach_id and p.role = 'coach' and p.coach_status = 'approved' and not p.blocked
    cross join lateral coach_access(s.coach_id) a
  ), ins as (
    insert into billing_reminders as br (coach_id, kind, for_date)
    select d.coach_id, d.k, (d.ends_at at time zone 'Asia/Tbilisi')::date from due d where d.k is not null and d.ends_at is not null
    on conflict do nothing
    returning br.coach_id, br.kind
  )
  select ins.coach_id, ins.kind, d.days_left from ins join due d on d.coach_id = ins.coach_id;
end $$;
revoke all on function claim_due_billing_reminders() from public, anon, authenticated;
grant execute on function claim_due_billing_reminders() to service_role;

notify pgrst, 'reload schema';
