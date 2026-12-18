-- 103: 7-day grace period for levels (Flitt payments part 4, Giorgi 2026-11-17: "strict on policies, softer
-- in practice"; the terms are NOT changed). A paying coach moves up a level only if the active-client count
-- stays above the paid level for 7 days in a row. A short spike (e.g. 11 clients for 2 days on level 1)
-- changes nothing. Going down works as before (the count on payment day).
-- * subscriptions.above_since / above_max: since when the count is above the paid level, and the highest
--   count in that stretch. Kept by the clients trigger; cleared when the count is back inside the level.
-- * grace_counts(coach): the counts the level rule uses (83's next_level is unchanged):
--   now_count is capped at the paid level's top (10 / 30 / 50) while the stretch is shorter than 7 days;
--   peak includes a stretch only once it lasted 7 days.
-- * billing_quote (what is charged), my_billing (the app) and admin_billing (admin) all use it.
-- Run in a new query in Coach-app-EU. Safe to run again.

alter table subscriptions add column if not exists above_since timestamptz;
alter table subscriptions add column if not exists above_max int;

create or replace function grace_counts(coach uuid) returns table (now_count int, peak int)
language plpgsql stable security definer set search_path = public as $$
declare
  n int := active_client_count(coach);
  s subscriptions;
  confirmed boolean;
  top int;
  eff int;
begin
  select * into s from subscriptions where coach_id = coach;
  confirmed := s.above_since is not null and s.above_since <= now() - interval '7 days';
  top := case s.paid_level when 1 then 10 when 2 then 30 when 3 then 50 else n end;
  eff := case when s.paid_level is not null and client_level(n) > s.paid_level and not confirmed then least(n, top) else n end;
  return query select eff, greatest(coalesce(s.peak_clients, 0), case when confirmed then coalesce(s.above_max, 0) else 0 end, eff);
end;
$$;
revoke all on function grace_counts(uuid) from public, anon, authenticated;

-- the clients trigger (replaces 83's): inside the paid level the peak goes up as before; above it, the
-- stretch is only noted, and counts once it lasted 7 days
create or replace function track_peak_clients() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  c uuid;
  n int;
  paid int;
begin
  foreach c in array array[
    case when tg_op <> 'DELETE' then new.coach_id end,
    case when tg_op <> 'INSERT' then old.coach_id end] loop
    if c is not null then
      select s.paid_level into paid from subscriptions s where s.coach_id = c;
      if found then
        n := active_client_count(c);
        if paid is null or client_level(n) <= paid then
          update subscriptions set
            peak_clients = greatest(peak_clients, n,
              case when above_since is not null and above_since <= now() - interval '7 days' then coalesce(above_max, 0) else 0 end),
            above_since = null, above_max = null, updated_at = now()
          where coach_id = c;
        else
          update subscriptions set above_since = coalesce(above_since, now()), above_max = greatest(coalesce(above_max, 0), n), updated_at = now()
          where coach_id = c;
        end if;
      end if;
    end if;
  end loop;
  return null;
end;
$$;

-- a new paid period starts a new count: if the coach is still above the new level, a new stretch starts now
create or replace function reset_grace_on_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  if new.paid_until is distinct from old.paid_until and new.paid_until > coalesce(old.paid_until, '-infinity') then
    n := active_client_count(new.coach_id);
    if new.paid_level is not null and client_level(n) > new.paid_level then
      new.above_since := now();
      new.above_max := n;
    else
      new.above_since := null;
      new.above_max := null;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists reset_grace_on_payment on subscriptions;
create trigger reset_grace_on_payment before update on subscriptions
  for each row execute function reset_grace_on_payment();

-- what is charged (101's version, with the grace counts)
create or replace function billing_quote(coach uuid, p_plan text)
returns table (level int, amount_tetri int, discount_pct int)
language plpgsql stable security definer set search_path = public as $$
declare
  s subscriptions;
  g record;
  lvl int;
  base int;
  monthly int;
  pct int;
  months int;
  off int := 0;
begin
  select * into s from subscriptions where coach_id = coach;
  select * into g from grace_counts(coach);
  lvl := case when s.paid_level is null then client_level(g.now_count) else next_level(s.paid_level, g.peak, g.now_count) end;
  base := level_price_tetri(lvl, p_plan, coalesce(s.founding, false));
  monthly := level_price_tetri(lvl, 'monthly', coalesce(s.founding, false));
  pct := case when s.discount_pct is not null and (s.discount_months is null or s.discount_months > 0) then s.discount_pct end;
  if pct is not null then
    if p_plan = 'yearly' then
      months := case when s.discount_months is null then null else least(s.discount_months, 12) end;
      off := case when months is null then round(base * pct / 100.0)::int
                  else least(base, round(monthly * months * pct / 100.0)::int) end;
    else
      off := round(base * pct / 100.0)::int;
    end if;
  end if;
  return query select lvl, greatest(1, base - off), pct;
end;
$$;
revoke all on function billing_quote(uuid, text) from public, anon, authenticated;

-- the app's numbers (84's version, with the grace counts; "Most this period" = the peak that counts)
create or replace function my_billing()
returns table (active_clients int, peak_clients int, current_level int, paid_level int, next_level int, perks boolean,
               discount_pct int, discount_months int)
language plpgsql stable security definer set search_path = public as $$
declare
  n int;
  s subscriptions;
  g record;
begin
  if not exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'coach') then return; end if;
  n := active_client_count(auth.uid());
  select * into s from subscriptions where coach_id = auth.uid();
  select * into g from grace_counts(auth.uid());
  return query select n,
    g.peak,
    client_level(n),
    s.paid_level,
    next_level(s.paid_level, g.peak, g.now_count),
    greatest(coalesce(s.paid_level, 0), client_level(n)) >= 2,
    s.discount_pct,
    s.discount_months;
end;
$$;
revoke all on function my_billing() from public, anon;
grant execute on function my_billing() to authenticated;

-- the admin's Billing tab (88's version, with the grace counts)
create or replace function admin_billing()
returns table (id uuid, full_name text, email text, coach_since timestamptz, billing_on boolean, has_row boolean,
               state text, ends_at timestamptz, days_left int, founding boolean, plan text,
               active_clients int, peak_clients int, level int, paid_level int, next_level int,
               discount_pct int, discount_months int, last_code text,
               free_forever boolean, trial_ends timestamptz, paid_until timestamptz, free_until timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select p.id, p.full_name, u.email::text, p.created_at, feature_on_for('billing', p.id), s.coach_id is not null,
      a.state, a.ends_at, a.days_left, a.founding, a.plan,
      n.cnt, g.peak, client_level(n.cnt), s.paid_level,
      next_level(s.paid_level, g.peak, g.now_count),
      s.discount_pct, s.discount_months, s.last_code,
      coalesce(s.free_forever, false), s.trial_ends, s.paid_until, s.free_until
    from profiles p
    join auth.users u on u.id = p.id
    left join subscriptions s on s.coach_id = p.id
    cross join lateral coach_state(p.id) a
    cross join lateral (select active_client_count(p.id) as cnt) n
    cross join lateral grace_counts(p.id) g
    where p.role = 'coach' and p.coach_status = 'approved'
    order by p.full_name;
end;
$$;
revoke all on function admin_billing() from public, anon;
grant execute on function admin_billing() to authenticated;

notify pgrst, 'reload schema';
