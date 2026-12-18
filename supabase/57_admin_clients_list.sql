-- Admin → Clients shows the list without typing (Giorgi, 2026-11-03): newest sign-ups first, up to 500.
-- Typing 2+ letters still searches by name or email. Accounts only, no private data (like 43).
-- The coach shown is a current one (active / paused); a client with no coach shows none.
-- The old admin_clients(search) stays for the app version before this change. Needs 43 and 52.
-- Run in a new query. Safe to run again.

create or replace function admin_clients_list(search text default '')
returns table (id uuid, full_name text, email text, coach_name text, link_status text, blocked boolean,
               last_sign_in_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  q text := trim(coalesce(search, ''));
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select p.id, p.full_name, u.email::text,
      (select cp.full_name from clients c join profiles cp on cp.id = c.coach_id
        where c.client_id = p.id and c.status in ('active', 'paused') order by c.created_at desc limit 1),
      (select c.status from clients c where c.client_id = p.id
        order by (c.status in ('active', 'paused')) desc, (c.status = 'solo') desc, c.created_at desc limit 1),
      p.blocked, u.last_sign_in_at, u.created_at
    from profiles p join auth.users u on u.id = p.id
    where p.role = 'client' and not exists (select 1 from admins a where a.user_id = p.id)
      and (char_length(q) < 2 or p.full_name ilike '%' || q || '%' or u.email ilike '%' || q || '%')
    order by u.created_at desc
    limit 500;
end $$;
revoke all on function admin_clients_list(text) from public, anon;
grant execute on function admin_clients_list(text) to authenticated;

notify pgrst, 'reload schema';
