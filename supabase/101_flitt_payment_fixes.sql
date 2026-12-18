-- 101: fixes to 100 from the security review (2026-11-19).
-- 1. A refund (Flitt "reversed") of a paid order takes the paid time back and stops automatic payments.
-- 2. An automatic payment never saves the card again (it could bring back a card the coach just removed),
--    and never turns a cancelled plan back on: the paid time is added, the plan stays cancelled.
-- 3. A code's discount for N months: on a yearly payment only those N months (max 12) get the discount,
--    not the whole year.
-- Run in a new query in Coach-app-EU. Safe to run again.

create or replace function billing_quote(coach uuid, p_plan text)
returns table (level int, amount_tetri int, discount_pct int)
language plpgsql stable security definer set search_path = public as $$
declare
  s subscriptions;
  n int := active_client_count(coach);
  lvl int;
  base int;
  monthly int;
  pct int;
  months int;
  off int := 0;
begin
  select * into s from subscriptions where coach_id = coach;
  lvl := case when s.paid_level is null then client_level(n) else next_level(s.paid_level, greatest(coalesce(s.peak_clients, 0), n), n) end;
  base := level_price_tetri(lvl, p_plan, coalesce(s.founding, false));
  monthly := level_price_tetri(lvl, 'monthly', coalesce(s.founding, false));
  pct := case when s.discount_pct is not null and (s.discount_months is null or s.discount_months > 0) then s.discount_pct end;
  if pct is not null then
    if p_plan = 'yearly' then
      -- a discount for life: the whole year; for N months: N monthly prices (at most 12, never more than the year)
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

  -- a refund of a paid order: the paid time goes back, automatic payments stop (fix 1)
  if p.status = 'approved' and p_status = 'reversed' then
    update payments set status = 'reversed', note = 'reversed' where order_id = p_order;
    if p.kind in ('first', 'renewal') then
      update subscriptions set
        paid_until = greatest(now(), paid_until - case when p.plan = 'yearly' then interval '1 year' else interval '1 month' end),
        pay_status = 'cancelled', updated_at = now()
      where coach_id = p.coach_id;
      delete from payment_cards where coach_id = p.coach_id;
    end if;
    return 'reversed';
  end if;
  if p.status = 'approved' then return 'already applied'; end if;
  if p.status = 'reversed' then return 'already reversed'; end if;

  if p_status <> 'approved' then
    if p_status in ('created', 'processing') then return 'waiting'; end if;
    update payments set status = case when p_status in ('declined', 'expired', 'reversed') then p_status else 'failed' end,
      flitt_payment_id = coalesce(p_payment_id, flitt_payment_id), note = p_status where order_id = p_order;
    if p.kind = 'renewal' then
      update subscriptions set pay_status = 'past_due', past_due_since = coalesce(past_due_since, now()), updated_at = now()
      where coach_id = p.coach_id and pay_status in ('active', 'past_due');
    end if;
    return 'not paid';
  end if;

  if p.kind = 'card' then
    if coalesce(p_rectoken, '') <> '' then
      insert into payment_cards (coach_id, rectoken, brand, last4, saved_at)
      values (p.coach_id, p_rectoken, nullif(p_card_type, ''), v_last4, now())
      on conflict (coach_id) do update set rectoken = excluded.rectoken, brand = excluded.brand, last4 = excluded.last4, saved_at = now();
    end if;
    update payments set status = 'approved', paid_at = now(), flitt_payment_id = p_payment_id,
      card_brand = nullif(p_card_type, ''), card_last4 = v_last4 where order_id = p_order;
    update subscriptions set updated_at = now() where coach_id = p.coach_id;
    return 'card saved';
  end if;

  if p_amount is distinct from p.amount_tetri then
    update payments set status = 'failed', note = 'amount ' || coalesce(p_amount::text, '?') || ' <> ' || p.amount_tetri where order_id = p_order;
    return 'wrong amount';
  end if;

  select * into s from subscriptions where coach_id = p.coach_id for update;
  start := case when p.kind = 'renewal' then greatest(coalesce(s.paid_until, now()), now() - interval '7 days') else greatest(now(), coalesce(s.paid_until, now())) end;
  update subscriptions set
    paid_until = start + case when p.plan = 'yearly' then interval '1 year' else interval '1 month' end,
    plan = p.plan, price_cents = p.amount_tetri, currency = 'GEL', provider = 'flitt',
    -- an automatic payment that lands after the coach cancelled: the time is added, the plan stays cancelled (fix 2)
    pay_status = case when p.kind = 'renewal' and s.pay_status = 'cancelled' then 'cancelled' else 'active' end,
    past_due_since = null,
    paid_level = p.level, peak_clients = active_client_count(p.coach_id),
    discount_months = case when p.discount_pct is null or discount_months is null then discount_months
                           else nullif(greatest(discount_months - case when p.plan = 'yearly' then 12 else 1 end, 0), 0) end,
    discount_pct = case when p.discount_pct is not null and discount_months is not null
                         and discount_months - case when p.plan = 'yearly' then 12 else 1 end <= 0 then null else discount_pct end,
    updated_at = now()
  where coach_id = p.coach_id;

  -- only the first payment saves the card; an automatic payment never does (fix 2)
  if p.kind = 'first' and coalesce(p_rectoken, '') <> '' then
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

notify pgrst, 'reload schema';
