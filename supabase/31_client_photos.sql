-- #8 Client profile (Giorgi, 2026-10-28): clients can add a profile photo (same "avatars" bucket as coaches,
-- from 16_coach_profile.sql). A coach can't read clients' profiles, so this function gives a coach
-- the photo of each of their own clients, and nothing else. Run in a new query. Safe to run again.

create or replace function get_client_avatars()
returns table (client_row_id uuid, avatar_path text)
language sql stable security definer set search_path = public as $$
  select c.id, p.avatar_path
  from clients c
  join profiles p on p.id = c.client_id
  where c.coach_id = auth.uid()
    and p.avatar_path is not null;
$$;

revoke all on function get_client_avatars() from public, anon;
grant execute on function get_client_avatars() to authenticated;

notify pgrst, 'reload schema';
