-- Admin panel, step 1: access (Giorgi, 2026-11-01).
-- The admin is a separate account (not a coach). The list of admins is private: no one can read or
-- change it through the app, only here in the SQL Editor. Every admin feature checks is_admin()
-- inside the database, so a hidden page or button is never the only protection.
-- Run in a new query. Safe to run again.

create table if not exists admins (
  user_id uuid primary key references auth.users on delete cascade,
  added_at timestamptz not null default now()
);
alter table admins enable row level security;
-- no policies on purpose: the app can't read or write this table directly

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

revoke all on function is_admin() from public, anon;
grant execute on function is_admin() to authenticated;

notify pgrst, 'reload schema';
