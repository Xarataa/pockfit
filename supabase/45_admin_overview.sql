-- Admin panel, step 5: overview numbers (Giorgi, 2026-11-02).
-- One call returns the counts for the dashboard. Counts only: no names, food, weights, photos or chats.
-- "This week" = the last 7 days. Needs 43. Run in a new query. Safe to run again.

create or replace function admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  since timestamptz := now() - interval '7 days';
  today date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return jsonb_build_object(
    'coaches_approved', (select count(*) from profiles where role = 'coach' and coach_status = 'approved' and not blocked),
    'coaches_waiting', (select count(*) from profiles where role = 'coach' and coach_status = 'pending' and not blocked),
    'coaches_blocked', (select count(*) from profiles where role = 'coach' and blocked),
    'coaches_active_7d', (select count(*) from profiles p join auth.users u on u.id = p.id
                           where p.role = 'coach' and not p.blocked and u.last_sign_in_at >= since),
    'client_accounts', (select count(*) from profiles p where p.role = 'client'
                         and not exists (select 1 from admins a where a.user_id = p.id)),
    'clients_active', (select count(*) from clients where status in ('active', 'paused')),
    'clients_invited', (select count(*) from clients where status = 'invited'),
    'new_coaches_7d', (select count(*) from profiles where role = 'coach' and created_at >= since),
    'new_clients_7d', (select count(*) from profiles p where p.role = 'client' and p.created_at >= since
                        and not exists (select 1 from admins a where a.user_id = p.id)),
    'workouts_7d', (select count(*) from workout_logs where completed and performed_on >= today - 6),
    'foods_7d', (select count(*) from food_logs where created_at >= since),
    'messages_7d', (select count(*) from messages where created_at >= since),
    'checkins_7d', (select count(*) from measurements where created_at >= since)
  );
end $$;
revoke all on function admin_overview() from public, anon;
grant execute on function admin_overview() to authenticated;

notify pgrst, 'reload schema';
