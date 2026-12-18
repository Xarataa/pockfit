-- Billing: price levels by number of clients (Giorgi, 2026-11-11; docs/BILLING_PLAN.md section 2a).
-- Counts ACTIVE clients = status 'active' or 'paused' (invited, ended and solo don't count).
--   Level 1 = 1-10, level 2 = 11-30, level 3 = 31-50, level 4 = 51 and more (exactly 10 / 30 / 50 stay lower).
-- Adds to subscriptions:
--   paid_level   = the level of the last payment (empty until the first payment)
--   peak_clients = the most active clients since the last payment (or since the trial started)
-- Which level the NEXT payment uses:
--   going UP   = if the most clients this period went above the paid level -> the level of that highest count
--   going DOWN = otherwise the level of the count on payment day (the coach already paid for the old count)
--   no payment yet (trial) = the level of the count on payment day
-- The payment step (Flitt, later) sets paid_level and resets peak_clients to the current count after each payment.
-- my_billing() = the numbers for the app's banners, plans list and Billing page.
-- Needs 82. Run in a new query. Safe to run again.

alter table subscriptions add column if not exists paid_level int check (paid_level is null or paid_level between 1 and 4);
alter table subscriptions add column if not exists peak_clients int not null default 0 check (peak_clients >= 0);

-- the level for a number of active clients
create or replace function client_level(n int) returns int
language sql immutable as $$
  select case when coalesce(n, 0) <= 10 then 1 when n <= 30 then 2 when n <= 50 then 3 else 4 end;
$$;

-- a coach's active clients right now
create or replace function active_client_count(coach uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from clients where coach_id = coach and status in ('active', 'paused');
$$;
revoke all on function active_client_count(uuid) from public, anon, authenticated;

-- keep the highest count up to date whenever a client is added, changes status, moves or is deleted
create or replace function track_peak_clients() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  c uuid;
begin
  foreach c in array array[
    case when tg_op <> 'DELETE' then new.coach_id end,
    case when tg_op <> 'INSERT' then old.coach_id end] loop
    if c is not null then
      update subscriptions set peak_clients = greatest(peak_clients, active_client_count(c)), updated_at = now()
      where coach_id = c and peak_clients < active_client_count(c);
    end if;
  end loop;
  return null;
end;
$$;
drop trigger if exists track_peak_clients on clients;
create trigger track_peak_clients after insert or delete or update of status, coach_id on clients
  for each row execute function track_peak_clients();

-- a new trial starts counting from the clients the coach already has
create or replace function start_peak_on_new_subscription() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.peak_clients := greatest(new.peak_clients, active_client_count(new.coach_id));
  return new;
end;
$$;
drop trigger if exists start_peak_on_new_subscription on subscriptions;
create trigger start_peak_on_new_subscription before insert on subscriptions
  for each row execute function start_peak_on_new_subscription();

-- fill in the highest count for subscriptions that already exist
update subscriptions s set peak_clients = active_client_count(s.coach_id)
where s.peak_clients < active_client_count(s.coach_id);

-- the next payment's level, by the rule at the top of this file
create or replace function next_level(paid int, peak int, now_count int) returns int
language sql immutable as $$
  select case when paid is not null and client_level(greatest(peak, now_count)) > paid
    then client_level(greatest(peak, now_count)) else client_level(now_count) end;
$$;

-- for the app: my clients, levels and perks (coaches only; others get nothing)
create or replace function my_billing()
returns table (active_clients int, peak_clients int, current_level int, paid_level int, next_level int, perks boolean)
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
    -- perks (early access, priority support) = level 2 and above: the paid level, or the client count's level
    greatest(coalesce(s.paid_level, 0), client_level(n)) >= 2;
end;
$$;
revoke all on function my_billing() from public, anon;
grant execute on function my_billing() to authenticated;

notify pgrst, 'reload schema';
