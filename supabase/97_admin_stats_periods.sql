-- Admin → Home overview with a period picker (Giorgi, 2026-11-15; mock-up https://claude.ai/artifact/7FGnFys4Xw9Hs6SrpvnZXh).
-- admin_stats(period) = 'today' | '7d' | '30d' | 'year' | 'all'. It returns the numbers for that period ("now")
-- and for the same length of time just before it ("before"), so the app can show ▲ / ▼. 'all' has no "before".
-- Periods are whole Tbilisi days ending today: 7d = today + the 6 days before. Today is compared with
-- yesterday up to the same time of day.
-- "Active people" = anyone who did something in the period: a finished workout, food, water, a message,
-- a check-in, a habit, an activity, or a sign-in. (The installed app stays logged in, so sign-ins alone miss people.)
-- Counts only: no names, food, weights or chats. Admin only. admin_overview() from 45 stays as it was.
-- Run in a new query. Safe to run again.

-- the numbers for one stretch of time [t0, t1)
create or replace function admin_stats_between(t0 timestamptz, t1 timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  d0 date := (t0 at time zone 'Asia/Tbilisi')::date;
  -- workouts only have a date: a stretch that ends during a day counts that whole day
  d1 date := (t1 at time zone 'Asia/Tbilisi')::date
             + case when (t1 at time zone 'Asia/Tbilisi')::time = '00:00' then 0 else 1 end;
  r jsonb;
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  with doers as (
    select c.client_id as uid from workout_logs w join assignments a on a.id = w.assignment_id join clients c on c.id = a.client_row_id
      where w.completed and w.performed_on >= d0 and w.performed_on < d1
    union select c.client_id from food_logs f join clients c on c.id = f.client_row_id where f.created_at >= t0 and f.created_at < t1
    union select c.client_id from water_logs x join clients c on c.id = x.client_row_id where x.created_at >= t0 and x.created_at < t1
    union select c.client_id from measurements m join clients c on c.id = m.client_row_id where m.created_at >= t0 and m.created_at < t1
    union select sender_id from messages where created_at >= t0 and created_at < t1
    union select h.owner_id from habit_logs l join habits h on h.id = l.habit_id where l.updated_at >= t0 and l.updated_at < t1
    union select owner_id from activity_logs where created_at >= t0 and created_at < t1
    union select id from auth.users where last_sign_in_at >= t0 and last_sign_in_at < t1
  ),
  people as (
    select p.id, p.role from doers d join profiles p on p.id = d.uid
    where d.uid is not null and not exists (select 1 from admins a where a.user_id = p.id)
  )
  select jsonb_build_object(
    'active', (select count(*) from people),
    'coaches_active', (select count(*) from people where role = 'coach'),
    'new_coaches', (select count(*) from profiles where role = 'coach' and created_at >= t0 and created_at < t1),
    'new_clients', (select count(*) from profiles p where p.role = 'client' and p.created_at >= t0 and p.created_at < t1
                     and not exists (select 1 from admins a where a.user_id = p.id)),
    'workouts', (select count(*) from workout_logs where completed and performed_on >= d0 and performed_on < d1),
    'foods', (select count(*) from food_logs where created_at >= t0 and created_at < t1),
    'messages', (select count(*) from messages where created_at >= t0 and created_at < t1),
    'checkins', (select count(*) from measurements where created_at >= t0 and created_at < t1)
  ) into r;
  return r;
end $$;
revoke all on function admin_stats_between(timestamptz, timestamptz) from public, anon;
grant execute on function admin_stats_between(timestamptz, timestamptz) to authenticated;

create or replace function admin_stats(period text default '7d') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  midnight timestamptz := date_trunc('day', now() at time zone 'Asia/Tbilisi') at time zone 'Asia/Tbilisi';
  t1 timestamptz := now();
  len interval;
  t0 timestamptz;
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if period = 'today' then
    len := interval '1 day';
  elsif period = '7d' then
    len := interval '7 days';
  elsif period = '30d' then
    len := interval '30 days';
  elsif period = 'year' then
    len := interval '365 days';
  elsif period = 'all' then
    t0 := '2000-01-01'::timestamptz;
  else
    raise exception 'Unknown period.';
  end if;
  if len is not null then t0 := midnight + interval '1 day' - len; end if;
  return jsonb_build_object(
    'coaches_approved', (select count(*) from profiles where role = 'coach' and coach_status = 'approved' and not blocked),
    'coaches_waiting', (select count(*) from profiles where role = 'coach' and coach_status = 'pending' and not blocked),
    'coaches_blocked', (select count(*) from profiles where role = 'coach' and blocked),
    'client_accounts', (select count(*) from profiles p where p.role = 'client'
                         and not exists (select 1 from admins a where a.user_id = p.id)),
    'clients_active', (select count(*) from clients where status in ('active', 'paused')),
    'clients_invited', (select count(*) from clients where status = 'invited'),
    'now', admin_stats_between(t0, t1),
    -- today: yesterday from midnight to the same time of day; others: the same length just before
    'before', case when len is null then null
                   when period = 'today' then admin_stats_between(midnight - len, t1 - len)
                   else admin_stats_between(t0 - len, t0) end
  );
end $$;
revoke all on function admin_stats(text) from public, anon;
grant execute on function admin_stats(text) to authenticated;

notify pgrst, 'reload schema';
