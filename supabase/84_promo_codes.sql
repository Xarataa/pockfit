-- Billing step 4: promo codes (docs/BILLING_PLAN.md 4.5 and 5.3, Giorgi OK'd the mock-ups 2026-11-13).
-- The admin makes codes (Admin → Codes); a coach redeems one in Profile → Billing. Every rule is checked here
-- in the database, never in the browser.
--   kinds:  free_days  = value days free (added after the trial / paid / free time that is already running)
--           trial_days = the trial becomes value days long in total (only before the first payment)
--           discount   = value % off for `months` months (empty = for life); used by the payment step (Flitt)
--           founding   = the founding price (30% off for life)
--   rules:  valid until a date (empty = no end), max uses (empty = no limit), one use per coach, admin can
--           switch a code off. Free-forever coaches (no subscription row) have nothing to redeem.
-- Also: subscriptions gets discount_pct / discount_months / last_code, and my_billing() returns the discount.
-- Needs 46 (admin log) and 83. Run in a new query. Safe to run again.

create table if not exists promo_codes (
  code text primary key check (code ~ '^[A-Z0-9]{3,30}$'),
  kind text not null check (kind in ('free_days', 'trial_days', 'discount', 'founding')),
  value int not null default 0 check (value between 0 and 3650),
  months int check (months is null or months between 1 and 120),
  valid_until date,
  max_uses int check (max_uses is null or max_uses between 1 and 100000),
  uses int not null default 0,
  active boolean not null default true,
  note text check (note is null or length(note) <= 200),
  created_at timestamptz not null default now(),
  check (kind <> 'discount' or value between 1 and 100),
  check (kind not in ('free_days', 'trial_days') or value between 1 and 3650)
);
alter table promo_codes enable row level security;

create table if not exists promo_redemptions (
  id bigint generated always as identity primary key,
  code text not null references promo_codes(code) on delete cascade,
  coach_id uuid not null references profiles(id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  unique (code, coach_id)
);
alter table promo_redemptions enable row level security;
-- no policies on purpose: only the functions below read and write codes

alter table subscriptions add column if not exists discount_pct int check (discount_pct is null or discount_pct between 1 and 100);
alter table subscriptions add column if not exists discount_months int check (discount_months is null or discount_months between 1 and 120);
alter table subscriptions add column if not exists last_code text;

-- a coach redeems a code. Returns what they got; a wrong code raises a clear message.
create or replace function redeem_code(code_text text)
returns table (kind text, value int, months int, ends_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  c promo_codes;
  s subscriptions;
  k text := upper(regexp_replace(coalesce(code_text, ''), '\s', '', 'g'));
  start timestamptz;
begin
  if not exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'coach' and p.coach_status = 'approved') then
    raise exception 'Only coaches can redeem codes.';
  end if;
  select * into c from promo_codes where promo_codes.code = k for update;
  if c.code is null then raise exception 'This code does not exist. Check the spelling.'; end if;
  if not c.active or (c.valid_until is not null and c.valid_until < (now() at time zone 'Asia/Tbilisi')::date) then
    raise exception 'This code has expired.';
  end if;
  if c.max_uses is not null and c.uses >= c.max_uses then raise exception 'This code has been used up.'; end if;
  if exists (select 1 from promo_redemptions r where r.code = k and r.coach_id = auth.uid()) then
    raise exception 'You already used this code.';
  end if;
  select * into s from subscriptions where coach_id = auth.uid() for update;
  if s.coach_id is null or s.free_forever then raise exception 'Your account is already free. You don''t need a code.'; end if;

  if c.kind = 'free_days' then
    start := greatest(now(), coalesce(s.trial_ends, now()), coalesce(s.paid_until, now()), coalesce(s.free_until, now()));
    update subscriptions set free_until = start + make_interval(days => c.value), last_code = k, updated_at = now()
      where coach_id = auth.uid();
    return query select c.kind, c.value, c.months, start + make_interval(days => c.value);
  elsif c.kind = 'trial_days' then
    if s.paid_until is not null then raise exception 'This code is only for coaches in their free trial.'; end if;
    update subscriptions
      set trial_ends = greatest(coalesce(trial_ends, now()), created_at + make_interval(days => c.value)), last_code = k, updated_at = now()
      where coach_id = auth.uid()
      returning trial_ends into start;
    return query select c.kind, c.value, c.months, start;
  elsif c.kind = 'discount' then
    update subscriptions set discount_pct = c.value, discount_months = c.months, last_code = k, updated_at = now()
      where coach_id = auth.uid();
    return query select c.kind, c.value, c.months, null::timestamptz;
  else
    update subscriptions set founding = true, last_code = k, updated_at = now() where coach_id = auth.uid();
    return query select c.kind, c.value, c.months, null::timestamptz;
  end if;
  insert into promo_redemptions (code, coach_id) values (k, auth.uid());
  update promo_codes set uses = uses + 1 where promo_codes.code = k;
end;
$$;
revoke all on function redeem_code(text) from public, anon;
grant execute on function redeem_code(text) to authenticated;

-- my_billing (83) now also tells the discount
drop function if exists my_billing();
create or replace function my_billing()
returns table (active_clients int, peak_clients int, current_level int, paid_level int, next_level int, perks boolean,
               discount_pct int, discount_months int)
language plpgsql stable security definer set search_path = public as $$
declare
  n int;
  s subscriptions;
begin
  if not exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'coach') then return; end if;
  n := active_client_count(auth.uid());
  select * into s from subscriptions where coach_id = auth.uid();
  return query select n,
    greatest(coalesce(s.peak_clients, 0), n),
    client_level(n),
    s.paid_level,
    next_level(s.paid_level, greatest(coalesce(s.peak_clients, 0), n), n),
    greatest(coalesce(s.paid_level, 0), client_level(n)) >= 2,
    s.discount_pct,
    s.discount_months;
end;
$$;
revoke all on function my_billing() from public, anon;
grant execute on function my_billing() to authenticated;

-- admin: every code with how many used it and who (coach name and email only, billing facts)
create or replace function admin_codes()
returns table (code text, kind text, value int, months int, valid_until date, max_uses int, uses int, active boolean,
               note text, created_at timestamptz, used_by jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select c.code, c.kind, c.value, c.months, c.valid_until, c.max_uses, c.uses, c.active, c.note, c.created_at,
      coalesce((select jsonb_agg(jsonb_build_object('name', p.full_name, 'email', u.email, 'at', r.redeemed_at) order by r.redeemed_at desc)
        from promo_redemptions r left join profiles p on p.id = r.coach_id left join auth.users u on u.id = r.coach_id
        where r.code = c.code), '[]'::jsonb)
    from promo_codes c
    order by c.created_at desc;
end;
$$;
revoke all on function admin_codes() from public, anon;
grant execute on function admin_codes() to authenticated;

-- admin: make a code
create or replace function admin_create_code(code_text text, kind text, value int, months int, valid_until date, max_uses int, note text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  k text := upper(regexp_replace(coalesce(code_text, ''), '\s', '', 'g'));
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if k !~ '^[A-Z0-9]{3,30}$' then raise exception 'A code is 3 to 30 letters or numbers, no spaces.'; end if;
  if exists (select 1 from promo_codes c where c.code = k) then raise exception 'This code already exists.'; end if;
  insert into promo_codes (code, kind, value, months, valid_until, max_uses, note)
  values (k, kind, case when kind = 'founding' then 0 else value end, case when kind = 'discount' then months end,
          valid_until, max_uses, nullif(trim(note), ''));
  perform log_admin_action('code ' || k || ' created', null);
  return k;
end;
$$;
revoke all on function admin_create_code(text, text, int, int, date, int, text) from public, anon;
grant execute on function admin_create_code(text, text, int, int, date, int, text) to authenticated;

-- admin: switch a code off or on again
create or replace function admin_set_code_active(code_text text, on_off boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  update promo_codes set active = on_off where code = upper(code_text);
  perform log_admin_action('code ' || upper(code_text) || case when on_off then ' switched on' else ' switched off' end, null);
end;
$$;
revoke all on function admin_set_code_active(text, boolean) from public, anon;
grant execute on function admin_set_code_active(text, boolean) to authenticated;

notify pgrst, 'reload schema';
