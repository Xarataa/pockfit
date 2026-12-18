-- 108: the waitlist is closed (Giorgi 2026-11-19, the landing page has no form any more). Security review of
-- 107: while join_waitlist stayed open, anyone could still add an email through the API and later get an
-- invite with instant approval and 20% for life. Now nobody can join; the existing rows stay for the invites.
-- Run in a new query in Coach-app-EU. Safe to run again.

revoke execute on function join_waitlist(text, text, text, text, text, text, text) from public, anon, authenticated;
do $$ begin
  revoke execute on function join_waitlist(text, text, text, text, text, text) from public, anon, authenticated;
exception when undefined_function then null;
end $$;

-- invites only go to people who joined before the waitlist closed
create or replace function create_waitlist_invites(p_ids bigint[] default null)
returns table (id bigint, full_name text, email text, lang text, token text)
language plpgsql security definer set search_path = public as $$
begin
  return query
  update waitlist w set
    invite_token = case when w.invite_token is not null and w.invite_expires > now() then w.invite_token
                        else replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') end,
    invited_at = now(),
    invite_expires = now() + interval '30 days',
    updated_at = now()
  where w.joined_at is null
    and w.created_at < '2026-11-20 00:00:00+04'
    and not exists (select 1 from auth.users u where lower(u.email) = w.email)
    and (case when p_ids is null then w.invited_at is null else w.id = any(p_ids) end)
  returning w.id, w.full_name, w.email, w.lang, w.invite_token;
end;
$$;
revoke all on function create_waitlist_invites(bigint[]) from public, anon, authenticated;
grant execute on function create_waitlist_invites(bigint[]) to service_role;

notify pgrst, 'reload schema';
