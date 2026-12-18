-- Admin → Billing: set a coach's trial EXACTLY (Giorgi, 2026-11-13). Until now the admin could only ADD days,
-- so a mistake (114 days typed instead of 14) could not be fixed, and a trial could not be ended for a test.
--   admin_set_trial(coach, days)              = as before: starts a trial for a free-forever coach, or adds days
--   admin_set_trial(coach, days, exact => true) = the trial ends `days` days from now (0 = ends now)
-- Needs 88. Run in a new query. Safe to run again.

drop function if exists admin_set_trial(uuid, int);
create or replace function admin_set_trial(coach uuid, days int, exact boolean default false) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform billing_target(coach);
  if exact then
    if days is null or days not between 0 and 365 then raise exception 'Choose 0 to 365 days.'; end if;
    update subscriptions set trial_ends = now() + make_interval(days => days), updated_at = now() where coach_id = coach;
    if not found then raise exception 'This coach has no billing record. Use "Start trial" first.'; end if;
    perform log_admin_action('billing: trial set to end in ' || days || ' days', coach);
    return;
  end if;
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
revoke all on function admin_set_trial(uuid, int, boolean) from public, anon;
grant execute on function admin_set_trial(uuid, int, boolean) to authenticated;

notify pgrst, 'reload schema';
