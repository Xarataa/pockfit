-- 143: ONE-TIME "one tap left" email for the people who had signed up but never confirmed their email by
-- 2026-12-12 (Giorgi). New sign-ups after that are not included: they use the normal code email.
-- The button is a personal login link (api/_email.js sendConfirmReminders, Supabase generateLink): one tap
-- confirms the email and logs them in. Supabase → Auth → Email OTP expiration was raised to 24 hours for
-- this; set it back to 3600 the next day. Sent by the every-minute timer, 20 a minute, 11:00-20:00 Georgian
-- time, once per account (trainee_emails kind 'confirm'). Needs 141. Run in a new query. Safe to run again.

create or replace function claim_confirm_reminders()
returns table (user_id uuid, full_name text, role text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  tnow time := (now() at time zone 'Asia/Tbilisi')::time;
begin
  if tnow < '11:00' or tnow >= '20:00' then return; end if;
  return query
  with due as (
    select u.id
    from auth.users u join profiles p on p.id = u.id
    where u.email_confirmed_at is null and not p.blocked and p.tips_emails
      and u.created_at < '2026-12-12 12:00:00+00' -- 16:00 Georgian time, 2026-12-12
      and not exists (select 1 from trainee_emails e where e.user_id = u.id and e.kind = 'confirm')
    limit 20
  ), ins as (
    insert into trainee_emails (user_id, kind) select due.id, 'confirm' from due
    on conflict do nothing
    returning trainee_emails.user_id as uid
  )
  select ins.uid, p.full_name, p.role from ins join profiles p on p.id = ins.uid;
end $$;
revoke all on function claim_confirm_reminders() from public, anon, authenticated;
grant execute on function claim_confirm_reminders() to service_role;

notify pgrst, 'reload schema';
