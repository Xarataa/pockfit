-- 105: switch between monthly and yearly (Giorgi 2026-11-19). The switch starts at the next payment, never
-- in the middle: a coach who paid a year keeps the year (no refund, as in the terms), then pays monthly.
-- * subscriptions.next_plan: the plan the next automatic payment uses (null = same as now).
-- * set_next_plan(p_plan): the coach, while automatic payment is on. Choosing the plan they already have
--   undoes the switch. Cleared by itself once a payment uses it.
-- * claim_due_renewals and claim_billing_emails (the reminder shows the new amount) use it.
-- Run in a new query in Coach-app-EU. Safe to run again.

alter table subscriptions add column if not exists next_plan text check (next_plan is null or next_plan in ('monthly', 'yearly'));

create or replace function set_next_plan(p_plan text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_plan not in ('monthly', 'yearly') then raise exception 'Choose monthly or yearly.'; end if;
  if not exists (select 1 from subscriptions s join payment_cards c on c.coach_id = s.coach_id
                 where s.coach_id = auth.uid() and s.pay_status = 'active' and s.plan is not null) then
    raise exception 'Automatic payment is not on.';
  end if;
  update subscriptions set next_plan = case when plan = p_plan then null else p_plan end, updated_at = now()
  where coach_id = auth.uid();
end;
$$;
revoke all on function set_next_plan(text) from public, anon;
grant execute on function set_next_plan(text) to authenticated;

-- the app: the plan of the next payment (null = no switch)
create or replace function my_next_plan() returns text
language sql stable security definer set search_path = public as $$
  select next_plan from subscriptions where coach_id = auth.uid();
$$;
revoke all on function my_next_plan() from public, anon;
grant execute on function my_next_plan() to authenticated;

-- once a payment uses the new plan (or the coach cancels), the switch is done
create or replace function clear_next_plan() returns trigger
language plpgsql as $$
begin
  if new.next_plan is not null and (new.next_plan = new.plan or new.pay_status = 'cancelled') then
    new.next_plan := null;
  end if;
  return new;
end;
$$;
drop trigger if exists clear_next_plan on subscriptions;
create trigger clear_next_plan before update on subscriptions
  for each row execute function clear_next_plan();

create or replace function claim_due_renewals()
returns table (order_id text, coach_id uuid, amount_tetri int, rectoken text, order_desc text)
language plpgsql security definer set search_path = public as $$
declare
  r record;
  q record;
  oid text;
begin
  for r in
    select s.coach_id as cid, coalesce(s.next_plan, s.plan) as pl, c.rectoken as tok from subscriptions s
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
    select * into q from billing_quote(r.cid, r.pl);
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
    select s.coach_id as cid, coalesce(s.next_plan, s.plan) as pl, s.plan as cur, s.paid_until as pu, c.last4 as l4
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
  cross join lateral billing_quote(d.cid, d.pl) q;
end;
$$;
revoke all on function claim_billing_emails() from public, anon, authenticated;
grant execute on function claim_billing_emails() to service_role;

notify pgrst, 'reload schema';
