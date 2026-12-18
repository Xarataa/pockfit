-- Billing step 5: Admin → Billing (docs/BILLING_PLAN.md 5.1 and 5.2; mock-up OK'd 2026-11-13).
-- The admin sees every coach's billing facts (never clients' private data: only how many clients) and can
-- give free time, extend or start a trial, give the founding price or a personal discount, and remove them.
-- Every action is written to the admin log.
--   coach_state(coach)  = the coach's state WITHOUT looking at the 'billing' switch (for the admin list, so
--                         things can be prepared before billing is switched on)
--   coach_access(coach) = the same, but 'off' while the switch is off for that coach (as before, 82)
--   admin_billing()     = the list for the Billing tab
--   admin_give_free / admin_remove_free / admin_set_trial / admin_set_founding / admin_set_discount
-- A coach with no subscription row is free forever (approved before billing). "Start trial" gives such a coach
-- a row, so they become a normal trial coach; "Free forever" on a coach with a row sets free_forever.
-- Also: check_request() (87) made stricter.
-- Needs 46, 82, 83, 84, 87. Run in a new query. Safe to run again.

-- the state, whatever the switch says
create or replace function coach_state(coach uuid)
returns table (state text, ends_at timestamptz, days_left int, founding boolean, plan text, price_cents int, currency text)
language plpgsql stable security definer set search_path = public as $$
declare
  s subscriptions;
  grace timestamptz;
  best timestamptz;
  st text;
begin
  select * into s from subscriptions where coach_id = coach;
  if s.coach_id is null or s.free_forever then
    return query select 'free'::text, null::timestamptz, null::int, coalesce(s.founding, false), s.plan, s.price_cents, s.currency; return;
  end if;
  grace := case when s.pay_status = 'past_due' and s.past_due_since is not null then s.past_due_since + interval '7 days' end;
  best := greatest(s.trial_ends, s.paid_until, s.free_until, grace);
  if best is null or best <= now() then
    st := 'locked';
  elsif s.pay_status = 'past_due' and grace > now() then
    st := 'past_due';
  elsif s.paid_until > now() and s.pay_status = 'active' then
    st := 'active';
  elsif s.paid_until > now() and s.pay_status = 'cancelled' then
    st := 'cancelled';
  elsif s.free_until is not null and s.free_until = best then
    st := 'free';
  elsif s.trial_ends is not null and s.trial_ends = best then
    st := 'trial';
  else
    st := 'active';
  end if;
  return query select st, best,
    case when best is null then null else greatest(0, ceil(extract(epoch from (best - now())) / 86400))::int end,
    s.founding, s.plan, s.price_cents, s.currency;
end;
$$;
revoke all on function coach_state(uuid) from public, anon, authenticated;

-- for the app and the lock: 'off' while billing is not switched on for this coach (same answers as 82)
create or replace function coach_access(coach uuid)
returns table (state text, ends_at timestamptz, days_left int, founding boolean, plan text, price_cents int, currency text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not feature_on_for('billing', coach) then
    return query select 'off'::text, null::timestamptz, null::int, false, null::text, null::int, null::text; return;
  end if;
  return query select * from coach_state(coach);
end;
$$;
revoke all on function coach_access(uuid) from public, anon, authenticated;

-- the Billing tab's list: approved coaches with their billing facts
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
      n.cnt, greatest(coalesce(s.peak_clients, 0), n.cnt), client_level(n.cnt), s.paid_level,
      next_level(s.paid_level, greatest(coalesce(s.peak_clients, 0), n.cnt), n.cnt),
      s.discount_pct, s.discount_months, s.last_code,
      coalesce(s.free_forever, false), s.trial_ends, s.paid_until, s.free_until
    from profiles p
    join auth.users u on u.id = p.id
    left join subscriptions s on s.coach_id = p.id
    cross join lateral coach_state(p.id) a
    cross join lateral (select active_client_count(p.id) as cnt) n
    where p.role = 'coach' and p.coach_status = 'approved'
    order by p.full_name;
end;
$$;
revoke all on function admin_billing() from public, anon;
grant execute on function admin_billing() to authenticated;

-- only approved coaches can be changed
create or replace function billing_target(coach uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if not exists (select 1 from profiles where id = coach and role = 'coach' and coach_status = 'approved') then
    raise exception 'This is not an approved coach.';
  end if;
end;
$$;
revoke all on function billing_target(uuid) from public, anon, authenticated;

-- free time: + days (after whatever is already running), until a date, or forever
create or replace function admin_give_free(coach uuid, days int default null, until date default null, forever boolean default false)
returns void
language plpgsql security definer set search_path = public as $$
declare
  s subscriptions;
  start timestamptz;
begin
  perform billing_target(coach);
  select * into s from subscriptions where coach_id = coach;
  if s.coach_id is null then raise exception 'This coach is already free forever.'; end if;
  if forever then
    update subscriptions set free_forever = true, updated_at = now() where coach_id = coach;
    perform log_admin_action('billing: free forever', coach);
  elsif until is not null then
    if until <= (now() at time zone 'Asia/Tbilisi')::date then raise exception 'Choose a date in the future.'; end if;
    -- until the end of that day in Georgia
    update subscriptions set free_until = ((until + 1)::timestamp at time zone 'Asia/Tbilisi'), updated_at = now() where coach_id = coach;
    perform log_admin_action('billing: free until ' || until, coach);
  elsif days is not null and days between 1 and 3650 then
    start := greatest(now(), coalesce(s.trial_ends, now()), coalesce(s.paid_until, now()), coalesce(s.free_until, now()));
    update subscriptions set free_until = start + make_interval(days => days), updated_at = now() where coach_id = coach;
    perform log_admin_action('billing: +' || days || ' free days', coach);
  else
    raise exception 'Choose how much free time to give.';
  end if;
end;
$$;
revoke all on function admin_give_free(uuid, int, date, boolean) from public, anon;
grant execute on function admin_give_free(uuid, int, date, boolean) to authenticated;

-- takes away free time and "free forever" (the trial and paid time stay)
create or replace function admin_remove_free(coach uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform billing_target(coach);
  update subscriptions set free_until = null, free_forever = false, updated_at = now() where coach_id = coach;
  if not found then raise exception 'This coach has no billing record. Use "Start trial" first.'; end if;
  perform log_admin_action('billing: free time removed', coach);
end;
$$;
revoke all on function admin_remove_free(uuid) from public, anon;
grant execute on function admin_remove_free(uuid) to authenticated;

-- trial: for a coach with no billing record it STARTS one (they stop being free forever);
-- for a coach with a record it adds days to the trial
create or replace function admin_set_trial(coach uuid, days int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform billing_target(coach);
  if days is null or days not between 1 and 365 then raise exception 'Choose 1 to 365 days.'; end if;
  if exists (select 1 from subscriptions where coach_id = coach) then
    update subscriptions set trial_ends = greatest(coalesce(trial_ends, now()), now()) + make_interval(days => days), updated_at = now()
      where coach_id = coach;
    perform log_admin_action('billing: trial +' || days || ' days', coach);
  else
    insert into subscriptions (coach_id, trial_ends) values (coach, now() + make_interval(days => days));
    perform log_admin_action('billing: trial started (' || days || ' days)', coach);
  end if;
end;
$$;
revoke all on function admin_set_trial(uuid, int) from public, anon;
grant execute on function admin_set_trial(uuid, int) to authenticated;

-- founding price (30% off for life) on or off
create or replace function admin_set_founding(coach uuid, on_off boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform billing_target(coach);
  update subscriptions set founding = on_off, updated_at = now() where coach_id = coach;
  if not found then raise exception 'This coach has no billing record. Use "Start trial" first.'; end if;
  perform log_admin_action(case when on_off then 'billing: founding price given' else 'billing: founding price removed' end, coach);
end;
$$;
revoke all on function admin_set_founding(uuid, boolean) from public, anon;
grant execute on function admin_set_founding(uuid, boolean) to authenticated;

-- personal discount: pct % for some months (months empty = for life); pct empty = remove it
create or replace function admin_set_discount(coach uuid, pct int default null, months int default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform billing_target(coach);
  if pct is not null and pct not between 1 and 100 then raise exception 'A discount is 1 to 100 percent.'; end if;
  if months is not null and months not between 1 and 120 then raise exception 'Choose 1 to 120 months.'; end if;
  update subscriptions set discount_pct = pct, discount_months = case when pct is null then null else months end, updated_at = now()
    where coach_id = coach;
  if not found then raise exception 'This coach has no billing record. Use "Start trial" first.'; end if;
  perform log_admin_action(case when pct is null then 'billing: discount removed'
    else 'billing: discount ' || pct || '%' || coalesce(' for ' || months || ' months', ' for life') end, coach);
end;
$$;
revoke all on function admin_set_discount(uuid, int, int) from public, anon;
grant execute on function admin_set_discount(uuid, int, int) to authenticated;

-- the request check from 87, made stricter (security review, 2026-11-13): only plain table addresses and the
-- exact allowed functions pass without the lock check; anything else is closed to a locked coach
create or replace function check_request() returns void
language plpgsql security definer set search_path = public as $$
declare
  path text := coalesce(current_setting('request.path', true), '');
  locked boolean := false;
begin
  -- a plain table request ("/clients"): 85 and 86 handle those
  if path ~ '^/[a-z0-9_]*$' then return; end if;
  -- what a locked coach still needs: plan info, codes, account type, switches, log out / delete account
  if path ~ '^/rpc/(my_access|my_billing|redeem_code|i_am_locked|is_admin|my_features|save_push_subscription|delete_my_account)$' then
    return;
  end if;
  -- everything else (any other function, and any address written in an unusual way) is closed to a locked coach
  begin
    locked := i_am_locked();
  exception when others then
    locked := false; -- never stop the app because this check broke
  end;
  if locked then
    raise exception 'Your plan has ended. Choose a plan to continue.' using errcode = '42501';
  end if;
end;
$$;
revoke all on function check_request() from public;
grant execute on function check_request() to anon, authenticated, service_role;

notify pgrst, 'reload schema';
