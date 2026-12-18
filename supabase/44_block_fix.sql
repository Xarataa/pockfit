-- Fix for 43 (Giorgi, 2026-11-02): blocking stored banned_until = 'infinity'. Supabase's login service
-- can't read that value, so a blocked person saw "Database error querying schema" instead of
-- "blocked". Now blocking uses a far-future date (year 2999), which the login service understands
-- ("user is banned"). Accounts already blocked are switched to the new date.
-- Needs 43. Run in a new query. Safe to run again.

create or replace function admin_set_blocked(target uuid, block boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if exists (select 1 from admins where user_id = target) then raise exception 'The admin account cannot be blocked.'; end if;
  update profiles set blocked = block where id = target;
  update auth.users set banned_until = case when block then '2999-01-01 00:00:00+00'::timestamptz else null end where id = target;
  if block then
    begin
      delete from auth.sessions where user_id = target; -- logs them out everywhere
    exception when others then null; -- older Supabase setups: the ban still stops the next login
    end;
  end if;
end $$;
revoke all on function admin_set_blocked(uuid, boolean) from public, anon;
grant execute on function admin_set_blocked(uuid, boolean) to authenticated;

-- accounts blocked with the old value
update auth.users set banned_until = '2999-01-01 00:00:00+00'::timestamptz where banned_until = 'infinity'::timestamptz;

notify pgrst, 'reload schema';
