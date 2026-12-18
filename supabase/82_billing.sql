-- Billing step 1: who has access until when (Giorgi, 2026-11-11; docs/BILLING_PLAN.md sections 3 and 7).
-- Behind the new switch 'billing' (Admin → Updates → Launch, Off). Nothing is locked by this file:
-- the lock in the database comes with the locked screen (step 2).
--   subscriptions = one row per coach: trial end, paid until, free until / free forever, plan, price, founding,
--                   the payment company's ids (Flitt for Georgian coaches, Creem later). Coaches read their own row;
--                   only database functions (admin, payment webhooks) write it.
--   A coach with NO row = free forever: everyone approved before billing starts (Giorgi and his friend).
--   The 14-day trial starts when the admin approves a coach while billing is on for that coach.
--   my_access() = the coach's state for the app: off / free / trial / active / cancelled / past_due / locked.
-- Needs 41, 63 and 67 (feature_on_for). Run in a new query. Safe to run again.

insert into features (key, update_no, sort) values ('billing', 0, 1) on conflict (key) do nothing;

create table if not exists subscriptions (
  coach_id uuid primary key references profiles(id) on delete cascade,
  trial_ends timestamptz,
  paid_until timestamptz,
  free_until timestamptz,
  free_forever boolean not null default false,
  pay_status text not null default 'none' check (pay_status in ('none', 'active', 'cancelled', 'past_due')),
  past_due_since timestamptz,
  plan text check (plan is null or plan in ('monthly', 'yearly')),
  price_cents int check (price_cents is null or price_cents between 0 and 1000000),
  currency text check (currency is null or currency in ('GEL', 'USD', 'EUR')),
  founding boolean not null default false,
  provider text check (provider is null or provider in ('flitt', 'creem')),
  provider_customer_id text,
  provider_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table subscriptions enable row level security;

drop policy if exists "coach reads own subscription" on subscriptions;
create policy "coach reads own subscription" on subscriptions for select to authenticated
  using (coach_id = auth.uid());
-- no insert / update / delete policies: only security-definer functions write

-- the trial starts when the admin approves a coach (only while billing is on for that coach)
create or replace function start_trial_on_approval() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role = 'coach' and new.coach_status = 'approved' and old.coach_status is distinct from 'approved'
     and feature_on_for('billing', new.id) then
    insert into subscriptions (coach_id, trial_ends) values (new.id, now() + interval '14 days')
    on conflict (coach_id) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists start_trial_on_approval on profiles;
create trigger start_trial_on_approval after update of coach_status on profiles
  for each row execute function start_trial_on_approval();

-- a coach's access right now. The latest end date wins (trial, paid time, free time, 7 days after a failed card).
-- state: 'off' = billing not switched on for this coach (the app shows nothing), 'free' (no row, free forever or
-- free time), 'trial', 'active', 'cancelled' (paid time left), 'past_due' (card failed, 7 days), 'locked'.
create or replace function coach_access(coach uuid)
returns table (state text, ends_at timestamptz, days_left int, founding boolean, plan text, price_cents int, currency text)
language plpgsql stable security definer set search_path = public as $$
declare
  s subscriptions;
  grace timestamptz;
  best timestamptz;
  st text;
begin
  if not feature_on_for('billing', coach) then
    return query select 'off'::text, null::timestamptz, null::int, false, null::text, null::int, null::text; return;
  end if;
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
revoke all on function coach_access(uuid) from public, anon, authenticated;

-- for the app: my own access (coaches only; trainees and the admin get 'off')
create or replace function my_access()
returns table (state text, ends_at timestamptz, days_left int, founding boolean, plan text, price_cents int, currency text)
language sql stable security definer set search_path = public as $$
  select a.* from profiles p cross join lateral coach_access(p.id) a
  where p.id = auth.uid() and p.role = 'coach'
  union all
  select 'off', null, null, false, null, null, null
  where not exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'coach');
$$;
revoke all on function my_access() from public, anon;
grant execute on function my_access() to authenticated;

notify pgrst, 'reload schema';
