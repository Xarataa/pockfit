-- Admin panel, step 4: block / unblock accounts, delete test accounts (Giorgi, 2026-11-02).
-- Block: the account is logged out and can't log in again (auth ban until year 2999; 'infinity' broke Supabase login, see 44), and the app shows "blocked".
-- A blocked coach's clients keep their own access and history; nothing is deleted. Unblock undoes it.
-- Delete: for fake/test accounts only, permanent (like "Delete account" in the app).
-- The admin account can't be blocked or deleted, and only the admin changes "blocked".
-- Needs 42. Run in a new query. Safe to run again.

alter table profiles add column if not exists blocked boolean not null default false;

-- role, approval and blocked can't be changed from the app; only the admin can approve or block
create or replace function keep_role() returns trigger
language plpgsql as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    raise exception 'Role cannot be changed from the app.';
  end if;
  if new.coach_status is distinct from old.coach_status and auth.uid() is not null and not is_admin() then
    raise exception 'Only the admin can approve coaches.';
  end if;
  if new.blocked is distinct from old.blocked and auth.uid() is not null and not is_admin() then
    raise exception 'Only the admin can block accounts.';
  end if;
  return new;
end $$;

-- a blocked coach can't add clients, programs, exercises or videos either
create or replace function is_approved_coach() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'coach' and coach_status = 'approved' and not blocked);
$$;

create or replace function require_approved_coach() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and not is_approved_coach() then
    raise exception 'Your coach account is not active yet (waiting for approval or blocked).';
  end if;
  return new;
end $$;

-- admin: block or unblock one account (coach or client)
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

-- admin: delete a test account for good (its messages, client links, then the account; the rest goes with it)
create or replace function admin_delete_account(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if exists (select 1 from admins where user_id = target) then raise exception 'The admin account cannot be deleted.'; end if;
  delete from messages where sender_id = target;
  delete from clients where client_id = target;
  delete from auth.users where id = target;
end $$;
revoke all on function admin_delete_account(uuid) from public, anon;
grant execute on function admin_delete_account(uuid) to authenticated;

-- admin: find client accounts by name or email (only who they are and which coach, no private data)
create or replace function admin_clients(search text)
returns table (id uuid, full_name text, email text, coach_name text, link_status text, blocked boolean, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select p.id, p.full_name, u.email::text,
      (select cp.full_name from clients c join profiles cp on cp.id = c.coach_id
        where c.client_id = p.id order by (c.status = 'ended'), c.created_at desc limit 1),
      (select c.status from clients c where c.client_id = p.id order by (c.status = 'ended'), c.created_at desc limit 1),
      p.blocked, u.last_sign_in_at
    from profiles p join auth.users u on u.id = p.id
    where p.role = 'client' and not exists (select 1 from admins a where a.user_id = p.id)
      and char_length(trim(search)) >= 2
      and (p.full_name ilike '%' || trim(search) || '%' or u.email ilike '%' || trim(search) || '%')
    order by p.full_name
    limit 30;
end $$;
revoke all on function admin_clients(text) from public, anon;
grant execute on function admin_clients(text) to authenticated;

-- admin_coaches: also says whether the coach is blocked
drop function if exists admin_coaches(text);
create function admin_coaches(status_filter text default null)
returns table (id uuid, full_name text, email text, coach_status text, created_at timestamptz, clients int,
  experience text, has_certificate boolean, certificate text, social_link text,
  last_sign_in_at timestamptz, invited int, programs int, workouts_7d int, blocked boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select p.id, p.full_name, u.email::text, p.coach_status, p.created_at,
      (select count(*) from clients c where c.coach_id = p.id and c.status in ('active', 'paused'))::int,
      a.experience, a.has_certificate, a.certificate, a.social_link,
      u.last_sign_in_at,
      (select count(*) from clients c where c.coach_id = p.id and c.status = 'invited')::int,
      (select count(*) from programs g where g.coach_id = p.id and not g.archived)::int,
      (select count(*) from workout_logs wl
         join assignments s on s.id = wl.assignment_id
         join clients c on c.id = s.client_row_id
       where c.coach_id = p.id and wl.completed
         and wl.performed_on >= (now() at time zone 'Asia/Tbilisi')::date - 6)::int,
      p.blocked
    from profiles p join auth.users u on u.id = p.id
    left join coach_applications a on a.user_id = p.id
    where p.role = 'coach' and (status_filter is null or p.coach_status = status_filter)
    order by p.created_at desc;
end $$;
revoke all on function admin_coaches(text) from public, anon;
grant execute on function admin_coaches(text) to authenticated;

notify pgrst, 'reload schema';
