-- Feature 2: a client can see their coach's profile.
-- Clients can't read other people's profiles (02_rls.sql), so this function returns
-- only the public parts of the signed-in client's coach: name, headline, bio,
-- certificates and photo. Needs 16_coach_profile.sql. Run in a new query. Safe to run again.

create or replace function get_my_coach()
returns table (coach_name text, headline text, bio text, certificates text[], avatar_path text)
language sql stable security definer set search_path = public as $$
  select p.full_name, p.headline, p.bio, p.certificates, p.avatar_path
  from clients c
  join profiles p on p.id = c.coach_id
  where c.client_id = auth.uid()
  order by c.created_at desc
  limit 1;
$$;

revoke all on function get_my_coach() from public, anon;
grant execute on function get_my_coach() to authenticated;

notify pgrst, 'reload schema';
