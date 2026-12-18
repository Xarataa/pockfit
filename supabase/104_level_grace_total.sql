-- 104: the grace period counts 7 days IN TOTAL above the paid level within the paid period, not 7 in a row
-- (security review of 103, Giorgi 2026-11-19: a coach could pause a client for a moment every 6 days and
-- never move up). A short spike still changes nothing; dips no longer start the count again. Only a new
-- paid period does.
-- * subscriptions.above_secs: seconds spent above the paid level in finished stretches this period.
--   above_since = the stretch now running (if above right now); above_max = highest count above, this period.
-- Run in a new query in Coach-app-EU. Safe to run again.

alter table subscriptions add column if not exists above_secs int not null default 0;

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
  confirmed := coalesce(s.above_secs, 0)
    + case when s.above_since is not null then extract(epoch from now() - s.above_since) else 0 end >= 7 * 86400;
  top := case s.paid_level when 1 then 10 when 2 then 30 when 3 then 50 else n end;
  eff := case when s.paid_level is not null and client_level(n) > s.paid_level and not confirmed then least(n, top) else n end;
  return query select eff, greatest(coalesce(s.peak_clients, 0), case when confirmed then coalesce(s.above_max, 0) else 0 end, eff);
end;
$$;
revoke all on function grace_counts(uuid) from public, anon, authenticated;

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
          -- back inside the level: the stretch is added to the total (above_max is kept for this period)
          update subscriptions set
            peak_clients = greatest(peak_clients, n),
            above_secs = coalesce(above_secs, 0) + case when above_since is not null then extract(epoch from now() - above_since)::int else 0 end,
            above_since = null, updated_at = now()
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

-- a new paid period starts the count from zero
create or replace function reset_grace_on_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  if new.paid_until is distinct from old.paid_until and new.paid_until > coalesce(old.paid_until, '-infinity') then
    n := active_client_count(new.coach_id);
    new.above_secs := 0;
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

notify pgrst, 'reload schema';
