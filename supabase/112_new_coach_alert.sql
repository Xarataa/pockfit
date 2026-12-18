-- 112: shorter coach sign-up + an alert for the admin (Giorgi, 2026-11-22; mock-up marketing/signup-mockup-2.png).
-- 1. The waiting screen's questions no longer need a phone number or a certificate yes/no
--    (the certificate is one optional field; has_certificate = it was typed). Same function name and
--    arguments as 86, so the app still in people's browsers keeps working.
-- 2. "How did you hear about PockFit?" moved from the coach sign-up form to the waiting screen:
--    set_my_came_from saves the answer once, only when the app could not tell on its own.
-- 3. A new coach waiting for approval → one row here → the every-minute timer (api/nudges.js →
--    claim_new_coach_alerts) emails the admin at once (Vercel env ADMIN_ALERT_EMAIL, else info@pockfit.ge).
--    Approving still happens only in /admin, exactly as before.
-- Needs 41, 86, 98 and 102. Run in a new query. Safe to run again.

-- 1. the waiting screen's questions
create or replace function submit_coach_application(experience text, has_certificate boolean, certificate text, social_link text, phone text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  cert text := nullif(left(trim(coalesce(certificate, '')), 200), '');
  ph text := nullif(left(regexp_replace(coalesce(phone, ''), '[^0-9+ ]', '', 'g'), 30), '');
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'coach') then raise exception 'Coaches only.'; end if;
  if experience is null or experience not in ('lt1', '1-3', '3-5', '5+') then raise exception 'Choose your experience.'; end if;
  if char_length(trim(coalesce(social_link, ''))) < 4 then raise exception 'Add your Instagram, Facebook or website link.'; end if;
  insert into coach_applications as a (user_id, experience, has_certificate, certificate, social_link, phone, updated_at)
  values (auth.uid(), experience, coalesce(has_certificate, cert is not null), cert,
          nullif(left(trim(coalesce(social_link, '')), 300), ''), ph, now())
  on conflict (user_id) do update set experience = excluded.experience, has_certificate = excluded.has_certificate,
    certificate = excluded.certificate, social_link = excluded.social_link,
    phone = coalesce(excluded.phone, a.phone), updated_at = now();
end $$;
revoke all on function submit_coach_application(text, boolean, text, text, text) from public, anon;
grant execute on function submit_coach_application(text, boolean, text, text, text) to authenticated;

-- 2. "How did you hear about PockFit?" on the waiting screen: saved only if nothing is known yet
create or replace function set_my_came_from(v text) returns void
language sql security definer set search_path = public as $$
  update profiles set came_from = clean_came_from(v)
  where id = auth.uid() and came_from is null;
$$;
revoke all on function set_my_came_from(text) from public, anon;
grant execute on function set_my_came_from(text) to authenticated;

-- 3. the admin's alert
create table if not exists new_coach_alert (
  coach_id uuid primary key references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table new_coach_alert enable row level security;
-- no policies on purpose: only the timer (server key) uses it

create or replace function queue_new_coach_alert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'coach' and new.coach_status = 'pending' then
    insert into new_coach_alert (coach_id) values (new.id) on conflict (coach_id) do nothing;
  end if;
  return new;
end $$;
revoke all on function queue_new_coach_alert() from public, anon, authenticated;

drop trigger if exists profiles_new_coach_alert on profiles;
create trigger profiles_new_coach_alert after insert on profiles
for each row execute function queue_new_coach_alert();

-- the timer: the alerts to send now (marked as sent at once, so never twice). Only coaches who are
-- still waiting and signed up in the last 2 days; any hour of the day.
create or replace function claim_new_coach_alerts()
returns table (coach_id uuid, full_name text, experience text, social_link text, certificate text)
language plpgsql security definer set search_path = public as $$
begin
  return query
  with due as (
    update new_coach_alert n set sent_at = now()
    from profiles p
    where p.id = n.coach_id and n.sent_at is null and n.created_at > now() - interval '2 days'
      and p.role = 'coach' and p.coach_status = 'pending' and not p.blocked
    returning n.coach_id as cid, p.full_name as fname
  )
  select d.cid, d.fname, a.experience, a.social_link, a.certificate
  from due d left join coach_applications a on a.user_id = d.cid;
end $$;
revoke all on function claim_new_coach_alerts() from public, anon, authenticated;
grant execute on function claim_new_coach_alerts() to service_role;

notify pgrst, 'reload schema';
