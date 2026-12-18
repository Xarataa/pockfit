-- Billing: the locked-coach lock also covers database FUNCTIONS (security review, 2026-11-13).
-- 85 locked the tables, but functions the app calls directly (Great work, marketplace requests and chats,
-- review replies, client lists...) run with their own rights and skip those table rules. Now one check runs
-- before EVERY request to the database's API: a locked coach may call only the few functions the locked
-- screen, the library and the profile need. Everything else answers "Your plan has ended."
--   * Nobody else is touched: i_am_locked() is false for trainees, the admin, free-forever coaches, coaches in
--     trial or paying, and for everyone while the 'billing' switch is off.
--   * Plain table requests are not checked here (85 and 86 already handle them). Any other address, also one
--     written in an unusual way, is closed to a locked coach unless it is exactly one of the allowed functions.
--   * If the check itself ever fails, the request goes on (the app must never stop because of this check).
-- A NEW function a locked coach must be able to call has to be added to the list below.
-- TO SWITCH THIS CHECK OFF (if anything looks wrong after running it), run these two lines:
--     alter role authenticator reset pgrst.db_pre_request;
--     notify pgrst, 'reload config';
-- Needs 85. Run in a new query. Safe to run again.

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

-- run it before every API request
alter role authenticator set pgrst.db_pre_request = 'public.check_request';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
