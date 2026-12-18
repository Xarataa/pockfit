-- 110: welcome email for new coaches (Giorgi, 2026-11-21; mock-up https://claude.ai/artifact/2N3yrUGSuGM3XbQm7r3yJQ).
-- When a coach becomes approved (by the admin, or at once with a waitlist invite), a row waits here. The
-- every-minute timer (api/nudges.js → claim_welcome_emails) sends ONE email through Resend: thanks, the
-- 3 first steps and a "Book a call" button (Vercel env COACH_CALL_URL). Sent between 10:00 and 21:00
-- Georgian time; a coach approved more than 3 days ago is not emailed any more (no late "welcome").
-- Coaches approved before this file runs get nothing (see the optional line at the end).
-- Needs 01, 41 and 102. Run in a new query. Safe to run again.

create table if not exists coach_welcome (
  coach_id uuid primary key references profiles(id) on delete cascade,
  approved_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table coach_welcome enable row level security;
-- no policies on purpose: only the timer (server key) uses it

create or replace function queue_coach_welcome() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'coach' and new.coach_status = 'approved'
     and (tg_op = 'INSERT' or old.coach_status is distinct from 'approved') then
    insert into coach_welcome (coach_id) values (new.id) on conflict (coach_id) do nothing;
  end if;
  return new;
end $$;
revoke all on function queue_coach_welcome() from public, anon, authenticated;

drop trigger if exists profiles_coach_welcome on profiles;
create trigger profiles_coach_welcome after insert or update of coach_status on profiles
for each row execute function queue_coach_welcome();

-- the timer: the welcomes to send now (marked as sent at once, so never twice)
create or replace function claim_welcome_emails()
returns table (coach_id uuid, full_name text)
language plpgsql security definer set search_path = public as $$
declare
  tnow time := (now() at time zone 'Asia/Tbilisi')::time;
begin
  if tnow < '10:00' or tnow >= '21:00' then return; end if;
  return query
  with due as (
    update coach_welcome w set sent_at = now()
    from profiles p
    where p.id = w.coach_id and w.sent_at is null and w.approved_at > now() - interval '3 days'
      and p.role = 'coach' and p.coach_status = 'approved' and not p.blocked
    returning w.coach_id as cid, p.full_name as fname
  )
  select d.cid, d.fname from due d;
end $$;
revoke all on function claim_welcome_emails() from public, anon, authenticated;
grant execute on function claim_welcome_emails() to service_role;

notify pgrst, 'reload schema';

-- OPTIONAL (only if you want it): also welcome the coaches approved in the last 3 days who have no
-- trainees yet. Remove the two dashes at the start of the next 4 lines, then run them.
-- insert into coach_welcome (coach_id, approved_at)
-- select p.id, now() from profiles p
-- where p.role = 'coach' and p.coach_status = 'approved' and p.created_at > now() - interval '14 days'
--   and not exists (select 1 from clients c where c.coach_id = p.id) on conflict (coach_id) do nothing;
