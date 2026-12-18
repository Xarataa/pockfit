-- Feature switches for the planned updates (Giorgi, 2026-11-06; docs section 11).
-- Every new module is built early and stays hidden behind its switch until update day.
-- Each switch is Off (nobody), Chosen (only the accounts the admin picks) or On (everyone).
-- Both tables are private (no policies): the app asks my_features(), the admin uses the admin_* functions.
-- Admin changes are written to the admin log (new column "detail" = which update).
-- Needs 40 and 46. Run in a new query. Safe to run again.

create table if not exists features (
  key text primary key,
  update_no int not null,
  sort int not null default 0,
  mode text not null default 'off' check (mode in ('off', 'chosen', 'on')),
  changed_at timestamptz not null default now()
);
alter table features enable row level security;
-- no policies on purpose

create table if not exists feature_accounts (
  feature text not null references features (key) on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  added_at timestamptz not null default now(),
  primary key (feature, user_id)
);
alter table feature_accounts enable row level security;
-- no policies on purpose

-- the planned modules (all start Off); a later module can add its own row the same way
insert into features (key, update_no, sort) values
  ('taken_alternatives', 1, 1), ('water_reminders', 1, 2), ('coach_guide', 1, 3),
  ('reviews', 2, 1), ('skins', 2, 2),
  ('marketplace', 3, 1),
  ('payment_tracker', 4, 1), ('weekly_checkin', 4, 2),
  ('habits', 5, 1), ('activities', 5, 2)
on conflict (key) do nothing;

-- is this module switched on for the person asking? (for later SQL files and the app)
create or replace function is_feature_on(feature_key text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from features f
    where f.key = feature_key
      and (f.mode = 'on' or (f.mode = 'chosen' and exists (
        select 1 from feature_accounts a where a.feature = f.key and a.user_id = auth.uid()))));
$$;
revoke all on function is_feature_on(text) from public, anon;
grant execute on function is_feature_on(text) to authenticated;

-- every module switched on for me (the app reads this once after login)
create or replace function my_features() returns setof text
language sql stable security definer set search_path = public as $$
  select f.key from features f
  where f.mode = 'on' or (f.mode = 'chosen' and exists (
    select 1 from feature_accounts a where a.feature = f.key and a.user_id = auth.uid()));
$$;
revoke all on function my_features() from public, anon;
grant execute on function my_features() to authenticated;

-- the admin log says which update changed
alter table admin_log add column if not exists detail text;

create or replace function log_feature_action(action text, feature_key text, target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into admin_log (admin_id, action, target, target_email, target_name, detail)
  select auth.uid(), action, target, u.email::text, p.full_name, feature_key
  from (select target as id) t
  left join auth.users u on u.id = t.id
  left join profiles p on p.id = t.id;
end $$;
revoke all on function log_feature_action(text, text, uuid) from public, anon, authenticated;

-- admin: every switch with its chosen accounts
create or replace function admin_features()
returns table (key text, update_no int, mode text, changed_at timestamptz, accounts jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select f.key, f.update_no, f.mode, f.changed_at,
      coalesce((select jsonb_agg(jsonb_build_object('id', a.user_id, 'full_name', p.full_name, 'email', u.email, 'role', p.role)
                                 order by a.added_at)
                from feature_accounts a
                left join profiles p on p.id = a.user_id
                left join auth.users u on u.id = a.user_id
                where a.feature = f.key), '[]'::jsonb)
    from features f
    order by f.update_no, f.sort, f.key;
end $$;
revoke all on function admin_features() from public, anon;
grant execute on function admin_features() to authenticated;

-- admin: Off / Chosen / On
create or replace function admin_set_feature_mode(feature_key text, new_mode text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if new_mode not in ('off', 'chosen', 'on') then raise exception 'Unknown mode.'; end if;
  update features set mode = new_mode, changed_at = now() where key = feature_key;
  if not found then raise exception 'Unknown update.'; end if;
  perform log_feature_action('feature ' || new_mode, feature_key, null);
end $$;
revoke all on function admin_set_feature_mode(text, text) from public, anon;
grant execute on function admin_set_feature_mode(text, text) to authenticated;

-- admin: give one account the module (used when the switch is on Chosen)
create or replace function admin_feature_add_account(feature_key text, account uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if not exists (select 1 from features where key = feature_key) then raise exception 'Unknown update.'; end if;
  if not exists (select 1 from profiles where id = account) then raise exception 'Unknown account.'; end if;
  insert into feature_accounts (feature, user_id) values (feature_key, account) on conflict do nothing;
  if found then perform log_feature_action('feature add', feature_key, account); end if;
end $$;
revoke all on function admin_feature_add_account(text, uuid) from public, anon;
grant execute on function admin_feature_add_account(text, uuid) to authenticated;

create or replace function admin_feature_remove_account(feature_key text, account uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  delete from feature_accounts where feature = feature_key and user_id = account;
  if found then perform log_feature_action('feature remove', feature_key, account); end if;
end $$;
revoke all on function admin_feature_remove_account(text, uuid) from public, anon;
grant execute on function admin_feature_remove_account(text, uuid) to authenticated;

-- admin: find coach or client accounts by name or email (2+ letters) to pick for a switch
create or replace function admin_find_accounts(search text)
returns table (id uuid, full_name text, email text, role text)
language plpgsql stable security definer set search_path = public as $$
declare
  q text := trim(coalesce(search, ''));
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  if char_length(q) < 2 then return; end if;
  return query
    select p.id, p.full_name, u.email::text, p.role
    from profiles p join auth.users u on u.id = p.id
    where not exists (select 1 from admins a where a.user_id = p.id)
      and (p.full_name ilike '%' || q || '%' or u.email ilike '%' || q || '%')
    order by p.full_name
    limit 20;
end $$;
revoke all on function admin_find_accounts(text) from public, anon;
grant execute on function admin_find_accounts(text) to authenticated;

-- admin log list now also returns "detail" (new return column, so drop and create again)
drop function if exists admin_log_list(int);
create function admin_log_list(max_rows int default 50)
returns table (at timestamptz, action text, target_email text, target_name text, detail text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select l.at, l.action, l.target_email, l.target_name, l.detail from admin_log l
    order by l.at desc, l.id desc
    limit least(greatest(max_rows, 1), 200);
end $$;
revoke all on function admin_log_list(int) from public, anon;
grant execute on function admin_log_list(int) to authenticated;

notify pgrst, 'reload schema';
