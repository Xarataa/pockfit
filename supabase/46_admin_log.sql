-- Admin panel, step 6: admin log (Giorgi, 2026-11-02).
-- Every admin action (approve, reject, block, unblock, delete) is written down with the time and the
-- person's email, so later you can see who was changed and when. The log is private (no policies);
-- the admin reads it through admin_log_list(). Needs 44. Run in a new query. Safe to run again.

create table if not exists admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin_id uuid,
  action text not null,
  target uuid,
  target_email text,
  target_name text
);
alter table admin_log enable row level security;
-- no policies on purpose: only the functions below write and read it

-- writes one line; only called from the admin functions below
create or replace function log_admin_action(action text, target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into admin_log (admin_id, action, target, target_email, target_name)
  select auth.uid(), action, target, u.email::text, p.full_name
  from (select target as id) t
  left join auth.users u on u.id = t.id
  left join profiles p on p.id = t.id;
end $$;
revoke all on function log_admin_action(text, uuid) from public, anon, authenticated;

create or replace function admin_set_coach_status(coach uuid, status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if status not in ('pending', 'approved', 'rejected') then raise exception 'Unknown status.'; end if;
  update profiles set coach_status = status where id = coach and role = 'coach';
  perform log_admin_action(case status when 'approved' then 'approve' when 'rejected' then 'reject' else 'set waiting' end, coach);
end $$;
revoke all on function admin_set_coach_status(uuid, text) from public, anon;
grant execute on function admin_set_coach_status(uuid, text) to authenticated;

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
  perform log_admin_action(case when block then 'block' else 'unblock' end, target);
end $$;
revoke all on function admin_set_blocked(uuid, boolean) from public, anon;
grant execute on function admin_set_blocked(uuid, boolean) to authenticated;

create or replace function admin_delete_account(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if exists (select 1 from admins where user_id = target) then raise exception 'The admin account cannot be deleted.'; end if;
  perform log_admin_action('delete', target); -- before deleting, so the email is still known
  delete from messages where sender_id = target;
  delete from clients where client_id = target;
  delete from auth.users where id = target;
end $$;
revoke all on function admin_delete_account(uuid) from public, anon;
grant execute on function admin_delete_account(uuid) to authenticated;

-- admin: the latest actions, newest first
create or replace function admin_log_list(max_rows int default 50)
returns table (at timestamptz, action text, target_email text, target_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select l.at, l.action, l.target_email, l.target_name from admin_log l
    order by l.at desc, l.id desc
    limit least(greatest(max_rows, 1), 200);
end $$;
revoke all on function admin_log_list(int) from public, anon;
grant execute on function admin_log_list(int) to authenticated;

notify pgrst, 'reload schema';
