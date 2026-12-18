-- Admin panel, step 3: coaches list (Giorgi, 2026-11-02).
-- admin_coaches() now also gives: last login, active and invited clients, programs, and workouts
-- their clients finished in the last 7 days. Only counts: the admin never sees clients' food,
-- weights, photos or chats. Needs 41. Run in a new query. Safe to run again.

drop function if exists admin_coaches(text);
create function admin_coaches(status_filter text default null)
returns table (id uuid, full_name text, email text, coach_status text, created_at timestamptz, clients int,
  experience text, has_certificate boolean, certificate text, social_link text,
  last_sign_in_at timestamptz, invited int, programs int, workouts_7d int)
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
         and wl.performed_on >= (now() at time zone 'Asia/Tbilisi')::date - 6)::int
    from profiles p join auth.users u on u.id = p.id
    left join coach_applications a on a.user_id = p.id
    where p.role = 'coach' and (status_filter is null or p.coach_status = status_filter)
    order by p.created_at desc;
end $$;
revoke all on function admin_coaches(text) from public, anon;
grant execute on function admin_coaches(text) to authenticated;

notify pgrst, 'reload schema';
