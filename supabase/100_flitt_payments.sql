-- 100: Flitt payments, part 1 (billing step 7, Giorgi 2026-11-19).
-- * payments: one row per Flitt order (first payment or automatic renewal). The coach reads their own.
-- * payment_cards: the saved card's Flitt token (rectoken) + brand + last 4 digits. NO policies: the token
--   never reaches the app; the app only gets brand + last 4 through my_card().
-- * Prices live here too (the server decides the amount, never the browser): level_price_tetri().
-- * Server-only functions (service role, called by /api/flitt): begin_payment(), apply_payment(),
--   claim_due_renewals(). Coach functions: my_card(), cancel_subscription(), remove_card().
-- Needs 82-93 (billing). Run in a new query in Coach-app-EU. Safe to run again.

create table if not exists payments (
  order_id text primary key,
  coach_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('first', 'renewal', 'card')),
  plan text not null check (plan in ('monthly', 'yearly')),
  level int not null check (level between 1 and 4),
  amount_tetri int not null check (amount_tetri > 0),
  discount_pct int,
  status text not null default 'created' check (status in ('created', 'approved', 'declined', 'expired', 'reversed', 'failed')),
  flitt_payment_id text,
  card_brand text,
  card_last4 text,
  note text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists payments_coach on payments (coach_id, created_at desc);
alter table payments enable row level security;
drop policy if exists "coach reads own payments" on payments;
create policy "coach reads own payments" on payments for select to authenticated using (coach_id = auth.uid());

create table if not exists payment_cards (
  coach_id uuid primary key references profiles(id) on delete cascade,
  rectoken text not null,
  brand text,
  last4 text,
  saved_at timestamptz not null default now()
);
alter table payment_cards enable row level security;
-- no policies on purpose

-- the price of a level in tetri (1 GEL = 100 tetri), the same as PRICE_LEVELS in src/lib/legal.ts
create or replace function level_price_tetri(lvl int, p_plan text, founding boolean) returns int
language sql immutable as $$
  select (case when founding then (array[1399, 2449, 3499, 6299])[least(4, greatest(1, lvl))]
               else (array[1999, 3499, 4999, 8999])[least(4, greatest(1, lvl))] end)
         * (case when p_plan = 'yearly' then 10 else 1 end);
$$;

-- what the coach pays next (server only): the level rule of 83 + founding + a code's discount
create or replace function billing_quote(coach uuid, p_plan text)
returns table (level int, amount_tetri int, discount_pct int)
language plpgsql stable security definer set search_path = public as $$
declare
  s subscriptions;
  n int := active_client_count(coach);
  lvl int;
  base int;
  pct int;
begin
  select * into s from subscriptions where coach_id = coach;
  lvl := case when s.paid_level is null then client_level(n) else next_level(s.paid_level, greatest(coalesce(s.peak_clients, 0), n), n) end;
  base := level_price_tetri(lvl, p_plan, coalesce(s.founding, false));
  pct := case when s.discount_pct is not null and (s.discount_months is null or s.discount_months > 0) then s.discount_pct end;
  return query select lvl, greatest(1, round(base * (100 - coalesce(pct, 0)) / 100.0)::int), pct;
end;
$$;
revoke all on function billing_quote(uuid, text) from public, anon, authenticated;

-- a new Flitt order for the coach's first payment (server only, after it checked the coach's login)
create or replace function begin_payment(coach uuid, p_plan text)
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
  select * into q from billing_quote(coach, p_plan);
  insert into payments (order_id, coach_id, kind, plan, level, amount_tetri, discount_pct)
  values (oid, coach, 'first', p_plan, q.level, q.amount_tetri, q.discount_pct);
  return query select oid, q.amount_tetri, q.level,
    'PockFit ' || case when p_plan = 'yearly' then 'yearly' else 'monthly' end || ', level ' || q.level;
end;
$$;
revoke all on function begin_payment(uuid, text) from public, anon, authenticated;

-- change the saved card (server only): a 1 GEL check that Flitt gives back at once (verification),
-- nothing else changes
create or replace function begin_card_change(coach uuid)
returns table (order_id text, amount_tetri int, order_desc text)
language plpgsql security definer set search_path = public as $$
declare
  oid text := 'pf_' || replace(gen_random_uuid()::text, '-', '');
  s subscriptions;
begin
  select * into s from subscriptions where coach_id = coach;
  if s.coach_id is null or s.pay_status not in ('active', 'past_due') or s.plan is null then
    raise exception 'Choose a plan first.';
  end if;
  insert into payments (order_id, coach_id, kind, plan, level, amount_tetri)
  values (oid, coach, 'card', s.plan, coalesce(s.paid_level, 1), 100);
  return query select oid, 100, 'PockFit card check (given back)'::text;
end;
$$;
revoke all on function begin_card_change(uuid) from public, anon, authenticated;

-- Flitt's answer for an order (server only, after it checked Flitt's signature). Safe to call twice.
create or replace function apply_payment(p_order text, p_status text, p_amount int, p_payment_id text,
                                         p_rectoken text, p_masked_card text, p_card_type text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  p payments;
  s subscriptions;
  start timestamptz;
  v_last4 text := nullif(right(regexp_replace(coalesce(p_masked_card, ''), '[^0-9]', '', 'g'), 4), '');
begin
  select * into p from payments where order_id = p_order for update;
  if p.order_id is null then return 'unknown order'; end if;
  if p.status = 'approved' then return 'already applied'; end if;

  if p_status <> 'approved' then
    if p_status in ('created', 'processing') then return 'waiting'; end if;
    update payments set status = case when p_status in ('declined', 'expired', 'reversed') then p_status else 'failed' end,
      flitt_payment_id = coalesce(p_payment_id, flitt_payment_id), note = p_status where order_id = p_order;
    -- a failed automatic payment: 7 more days, then locked (coach_state in 88)
    if p.kind = 'renewal' then
      update subscriptions set pay_status = 'past_due', past_due_since = coalesce(past_due_since, now()), updated_at = now()
      where coach_id = p.coach_id and pay_status in ('active', 'past_due');
    end if;
    return 'not paid';
  end if;

  -- a card change: only the new card is saved (the 1 GEL check is given back by Flitt)
  if p.kind = 'card' then
    if coalesce(p_rectoken, '') <> '' then
      insert into payment_cards (coach_id, rectoken, brand, last4, saved_at)
      values (p.coach_id, p_rectoken, nullif(p_card_type, ''), v_last4, now())
      on conflict (coach_id) do update set rectoken = excluded.rectoken, brand = excluded.brand, last4 = excluded.last4, saved_at = now();
    end if;
    update payments set status = 'approved', paid_at = now(), flitt_payment_id = p_payment_id,
      card_brand = nullif(p_card_type, ''), card_last4 = v_last4 where order_id = p_order;
    -- a failed automatic payment gets tried again with the new card at the next minute
    update subscriptions set updated_at = now() where coach_id = p.coach_id;
    return 'card saved';
  end if;

  if p_amount is distinct from p.amount_tetri then
    update payments set status = 'failed', note = 'amount ' || coalesce(p_amount::text, '?') || ' <> ' || p.amount_tetri where order_id = p_order;
    return 'wrong amount';
  end if;

  select * into s from subscriptions where coach_id = p.coach_id for update;
  -- the paid month (or year) starts today for a first payment, and right after the last one for a renewal
  start := case when p.kind = 'renewal' then greatest(coalesce(s.paid_until, now()), now() - interval '7 days') else greatest(now(), coalesce(s.paid_until, now())) end;
  update subscriptions set
    paid_until = start + case when p.plan = 'yearly' then interval '1 year' else interval '1 month' end,
    plan = p.plan, price_cents = p.amount_tetri, currency = 'GEL', provider = 'flitt',
    pay_status = 'active', past_due_since = null,
    paid_level = p.level, peak_clients = active_client_count(p.coach_id),
    discount_months = case when p.discount_pct is null or discount_months is null then discount_months
                           else nullif(greatest(discount_months - case when p.plan = 'yearly' then 12 else 1 end, 0), 0) end,
    discount_pct = case when p.discount_pct is not null and discount_months is not null
                         and discount_months - case when p.plan = 'yearly' then 12 else 1 end <= 0 then null else discount_pct end,
    updated_at = now()
  where coach_id = p.coach_id;

  if coalesce(p_rectoken, '') <> '' then
    insert into payment_cards (coach_id, rectoken, brand, last4, saved_at)
    values (p.coach_id, p_rectoken, nullif(p_card_type, ''), v_last4, now())
    on conflict (coach_id) do update set rectoken = excluded.rectoken, brand = excluded.brand, last4 = excluded.last4, saved_at = now();
  end if;

  update payments set status = 'approved', paid_at = now(), flitt_payment_id = p_payment_id,
    card_brand = nullif(p_card_type, ''), card_last4 = v_last4 where order_id = p_order;
  return 'paid';
end;
$$;
revoke all on function apply_payment(text, text, int, text, text, text, text) from public, anon, authenticated;

-- automatic payments that are due (server only, from the every-minute timer): makes the renewal order and
-- hands back the token. Active: from 1 hour before the paid time ends. Failed: one more try a day, 7 days.
create or replace function claim_due_renewals()
returns table (order_id text, coach_id uuid, amount_tetri int, rectoken text, order_desc text)
language plpgsql security definer set search_path = public as $$
declare
  r record;
  q record;
  oid text;
begin
  for r in
    select s.coach_id as cid, s.plan as pl, c.rectoken as tok from subscriptions s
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

-- coach: my saved card (brand + last 4 only)
create or replace function my_card() returns table (brand text, last4 text)
language sql stable security definer set search_path = public as $$
  select brand, last4 from payment_cards where coach_id = auth.uid();
$$;
revoke all on function my_card() from public, anon;
grant execute on function my_card() to authenticated;

-- coach: stop the automatic payments and forget the card (the popup says so); the paid time stays
create or replace function cancel_subscription() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from payment_cards where coach_id = auth.uid();
  update subscriptions set pay_status = 'cancelled', updated_at = now()
  where coach_id = auth.uid() and pay_status in ('active', 'past_due');
end;
$$;
revoke all on function cancel_subscription() from public, anon;
grant execute on function cancel_subscription() to authenticated;

-- coach: forget the saved card (the token is deleted here); automatic payments stop, the paid time stays
create or replace function remove_card() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from payment_cards where coach_id = auth.uid();
  update subscriptions set pay_status = 'cancelled', updated_at = now()
  where coach_id = auth.uid() and pay_status in ('active', 'past_due');
end;
$$;
revoke all on function remove_card() from public, anon;
grant execute on function remove_card() to authenticated;

notify pgrst, 'reload schema';

-- check: should show 2 rows (payments, payment_cards)
-- select table_name from information_schema.tables where table_name in ('payments', 'payment_cards');
