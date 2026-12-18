-- 106: the coach may choose a HIGHER level than their clients need (Giorgi 2026-11-19), e.g. 5 clients today but
-- expecting 15+, or 30 clients at sign-up. Option 2 (no change to the terms): the chosen level counts for ONE
-- payment (a month, or a year); after that the normal rule (client count) applies again unless chosen again.
-- Never lower than the rule gives (the server takes the higher of the two).
-- * billing_quote(coach, plan, min_level): the chosen level as a minimum.
-- * begin_payment(coach, plan, level): first payment at the chosen level.
-- * subscriptions.next_level_choice + set_next_payment(plan, level): coaches who already pay choose the level
--   (and monthly/yearly) of their next automatic payment; cleared once a payment is made.
-- * my_next_payment(): the app reads both.
-- Run in a new query in Coach-app-EU. Safe to run again.

alter table subscriptions add column if not exists next_level_choice int check (next_level_choice is null or next_level_choice between 1 and 4);

drop function if exists billing_quote(uuid, text);
create or replace function billing_quote(coach uuid, p_plan text, p_min_level int default null)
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
  -- a higher level the coach chose for this payment (never lower than the rule gives)
  lvl := least(4, greatest(lvl, coalesce(p_min_level, 0)));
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
revoke all on function billing_quote(uuid, text, int) from public, anon, authenticated;

drop function if exists begin_payment(uuid, text);
create or replace function begin_payment(coach uuid, p_plan text, p_level int default null)
returns table (order_id text, amount_tetri int, level int, order_desc text)
language plpgsql security definer set search_path = public as $$
declare
  st text;
  q record;
  oid text := 'pf_' || replace(gen_random_uuid()::text, '-', '');
begin
  if p_plan not in ('monthly', 'yearly') then raise exception 'Choose monthly or yearly.'; end if;
  if not exists (select 1 from profiles where id = coach and role = 'coach' and coach_status = 'approved' and not blocked) then
    raise exception 'Only approved coaches can pay.';
  end if;
  select a.state into st from coach_access(coach) a;
  if st is null or st = 'off' then raise exception 'Payments are not on for this account yet.'; end if;
  if exists (select 1 from subscriptions where coach_id = coach and free_forever) then raise exception 'This account is free forever.'; end if;
  if st = 'active' and exists (select 1 from payment_cards where coach_id = coach) then raise exception 'You already pay automatically.'; end if;
  select * into q from billing_quote(coach, p_plan, p_level);
  insert into payments (order_id, coach_id, kind, plan, level, amount_tetri, discount_pct)
  values (oid, coach, 'first', p_plan, q.level, q.amount_tetri, q.discount_pct);
  return query select oid, q.amount_tetri, q.level,
    'PockFit ' || case when p_plan = 'yearly' then 'yearly' else 'monthly' end || ', level ' || q.level;
end;
$$;
revoke all on function begin_payment(uuid, text, int) from public, anon, authenticated;

create or replace function claim_due_renewals()
returns table (order_id text, coach_id uuid, amount_tetri int, rectoken text, order_desc text)
language plpgsql security definer set search_path = public as $$
declare
  r record;
  q record;
  oid text;
begin
  for r in
    select s.coach_id as cid, coalesce(s.next_plan, s.plan) as pl, s.next_level_choice as lv, c.rectoken as tok from subscriptions s
    join payment_cards c on c.coach_id = s.coach_id
    join profiles pr on pr.id = s.coach_id and pr.role = 'coach' and pr.coach_status = 'approved' and not pr.blocked
    where s.provider = 'flitt' and not s.free_forever and s.plan in ('monthly', 'yearly')
      and ((s.pay_status = 'active' and s.paid_until <= now() + interval '1 hour')
        or (s.pay_status = 'past_due' and s.past_due_since > now() - interval '7 days'))
      and feature_on_for('billing', s.coach_id)
      and not exists (select 1 from payments p where p.coach_id = s.coach_id and p.kind = 'renewal'
                      and p.created_at > now() - interval '23 hours'
                      and p.created_at > c.saved_at)
    for update of s skip locked
  loop
    select * into q from billing_quote(r.cid, r.pl, r.lv);
    oid := 'pf_' || replace(gen_random_uuid()::text, '-', '');
    insert into payments (order_id, coach_id, kind, plan, level, amount_tetri, discount_pct)
    values (oid, r.cid, 'renewal', r.pl, q.level, q.amount_tetri, q.discount_pct);
    order_id := oid; coach_id := r.cid; amount_tetri := q.amount_tetri; rectoken := r.tok;
    order_desc := 'PockFit ' || r.pl || ', level ' || q.level;
    return next;
  end loop;
end;
$$;
revoke all on function claim_due_renewals() from public, anon, authenticated;

create or replace function claim_billing_emails()
returns table (kind text, coach_id uuid, amount_tetri int, plan text, on_date timestamptz, last4 text)
language plpgsql security definer set search_path = public as $$
declare
  tnow time := (now() at time zone 'Asia/Tbilisi')::time;
  today date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  -- receipts and failed payments: right away, any time of day
  return query
  with done as (
    update payments p set email_sent_at = now()
    where p.email_sent_at is null and p.created_at > now() - interval '2 days'
      and ((p.status = 'approved' and p.kind in ('first', 'renewal'))
        or (p.status in ('declined', 'failed', 'expired') and p.kind = 'renewal'))
    returning p.coach_id as cid, p.status as st, p.amount_tetri as amt, p.plan as pl, p.card_last4 as l4
  )
  select case when d.st = 'approved' then 'receipt' else 'failed' end, d.cid, d.amt, d.pl, s.paid_until, coalesce(d.l4, c.last4)
  from done d
  left join subscriptions s on s.coach_id = d.cid
  left join payment_cards c on c.coach_id = d.cid;

  -- the notice before an automatic payment: only in the daytime
  if tnow < '11:00' or tnow >= '20:00' then return; end if;
  return query
  with due as (
    -- the amount and plan of the NEXT payment (a monthly/yearly switch counts); the notice time follows the period now running
    select s.coach_id as cid, coalesce(s.next_plan, s.plan) as pl, s.next_level_choice as lv, s.plan as cur, s.paid_until as pu, c.last4 as l4
    from subscriptions s
    join payment_cards c on c.coach_id = s.coach_id
    join profiles pr on pr.id = s.coach_id and pr.role = 'coach' and pr.coach_status = 'approved' and not pr.blocked
    where s.provider = 'flitt' and s.pay_status = 'active' and not s.free_forever
      and feature_on_for('billing', s.coach_id)
      and (s.paid_until at time zone 'Asia/Tbilisi')::date - today
          between 0 and case when s.plan = 'yearly' then 30 else 7 end
  ), ins as (
    insert into billing_reminders as br (coach_id, kind, for_date)
    select d.cid, 'charge_soon', (d.pu at time zone 'Asia/Tbilisi')::date from due d
    on conflict do nothing
    returning br.coach_id
  )
  select 'charge_soon'::text, d.cid, q.amount_tetri, d.pl, d.pu, d.l4
  from ins join due d on d.cid = ins.coach_id
  cross join lateral billing_quote(d.cid, d.pl, d.lv) q;
end;
$$;
revoke all on function claim_billing_emails() from public, anon, authenticated;
grant execute on function claim_billing_emails() to service_role;

-- coach, while automatic payment is on: plan and level of the next payment (level null or not higher = no choice)
create or replace function set_next_payment(p_plan text, p_level int) returns void
language plpgsql security definer set search_path = public as $$
declare
  rule int;
begin
  if p_plan not in ('monthly', 'yearly') then raise exception 'Choose monthly or yearly.'; end if;
  if not exists (select 1 from subscriptions s join payment_cards c on c.coach_id = s.coach_id
                 where s.coach_id = auth.uid() and s.pay_status = 'active' and s.plan is not null) then
    raise exception 'Automatic payment is not on.';
  end if;
  select q.level into rule from billing_quote(auth.uid(), p_plan) q;
  update subscriptions set
    next_plan = case when plan = p_plan then null else p_plan end,
    next_level_choice = case when p_level is not null and p_level between 1 and 4 and p_level > rule then p_level end,
    updated_at = now()
  where coach_id = auth.uid();
end;
$$;
revoke all on function set_next_payment(text, int) from public, anon;
grant execute on function set_next_payment(text, int) to authenticated;

create or replace function my_next_payment() returns table (plan text, level_choice int)
language sql stable security definer set search_path = public as $$
  select next_plan, next_level_choice from subscriptions where coach_id = auth.uid();
$$;
revoke all on function my_next_payment() from public, anon;
grant execute on function my_next_payment() to authenticated;

-- a made payment (or cancelling) uses up the choices
create or replace function clear_next_plan() returns trigger
language plpgsql as $$
begin
  if new.next_plan is not null and (new.next_plan = new.plan or new.pay_status = 'cancelled') then
    new.next_plan := null;
  end if;
  if new.next_level_choice is not null and (new.pay_status = 'cancelled'
      or new.paid_until is distinct from old.paid_until and new.paid_until > coalesce(old.paid_until, '-infinity')) then
    new.next_level_choice := null;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
