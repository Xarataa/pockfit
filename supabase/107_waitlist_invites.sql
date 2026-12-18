-- 107: invite the waitlist (Giorgi 2026-11-19). The waitlist is closed on the landing page; the people on it
-- get a personal email: their own secret link → sign-up filled in (email locked) → approved at once,
-- 14-day trial, 20% off for life (subscriptions.discount_pct 20, no end).
-- * waitlist.invite_token / invited_at / invite_expires (30 days) / joined_at.
-- * create_waitlist_invites(ids): server only (api/invite.js, after it checked the admin); null = everyone
--   not invited and not signed up yet. Gives back each person's own name, email, language and link token.
-- * invite_info(token): the sign-up page reads name + email for the link (anyone with the secret link).
-- * handle_new_user: a coach signing up with a valid token for THEIR email is approved at once.
-- * admin_waitlist: + invited_at.
-- Invites are sent only while billing is On for everyone (checked by api/invite.js), so the trial starts.
-- Run in a new query in Coach-app-EU. Safe to run again.

alter table waitlist add column if not exists invite_token text unique;
alter table waitlist add column if not exists invited_at timestamptz;
alter table waitlist add column if not exists invite_expires timestamptz;
alter table waitlist add column if not exists joined_at timestamptz;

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
    and not exists (select 1 from auth.users u where lower(u.email) = w.email)
    and (case when p_ids is null then w.invited_at is null else w.id = any(p_ids) end)
  returning w.id, w.full_name, w.email, w.lang, w.invite_token;
end;
$$;
revoke all on function create_waitlist_invites(bigint[]) from public, anon, authenticated;
grant execute on function create_waitlist_invites(bigint[]) to service_role;

create or replace function invite_info(p_token text)
returns table (full_name text, email text, lang text)
language sql stable security definer set search_path = public as $$
  select w.full_name, w.email, w.lang from waitlist w
  where w.invite_token = p_token and length(coalesce(p_token, '')) >= 32
    and w.invite_expires > now() and w.joined_at is null;
$$;
revoke all on function invite_info(text) from public;
grant execute on function invite_info(text) to anon, authenticated;

-- 86's version + the waitlist invite: approved at once, trial + 20% for life
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := coalesce(m->>'role', 'client');
  inv waitlist;
begin
  if r = 'coach' and coalesce(m->>'waitlist_invite', '') <> '' then
    select * into inv from waitlist w
    where w.invite_token = m->>'waitlist_invite' and w.invite_expires > now() and w.joined_at is null
      and w.email = lower(new.email);
  end if;

  insert into profiles (id, role, full_name, coach_status)
  values (new.id, r, coalesce(m->>'full_name', ''),
          case when r <> 'coach' then 'approved' when inv.id is not null then 'approved' else 'pending' end);

  if r = 'coach' then
    insert into coach_applications (user_id, experience, has_certificate, certificate, social_link, phone)
    values (
      new.id,
      case when m->>'experience' in ('lt1', '1-3', '3-5', '5+') then m->>'experience' end,
      case when m->>'has_certificate' in ('true', 'false') then (m->>'has_certificate')::boolean end,
      nullif(left(trim(coalesce(m->>'certificate', '')), 200), ''),
      coalesce(nullif(left(trim(coalesce(m->>'social_link', '')), 300), ''), left(inv.link, 300)),
      coalesce(nullif(left(regexp_replace(coalesce(m->>'phone', ''), '[^0-9+ ]', '', 'g'), 30), ''), left(inv.phone, 30))
    );
  end if;

  if inv.id is not null then
    update waitlist set joined_at = now(), updated_at = now() where id = inv.id;
    if feature_on_for('billing', new.id) then
      insert into subscriptions (coach_id, trial_ends, discount_pct, discount_months, last_code)
      values (new.id, now() + interval '14 days', 20, null, 'WAITLIST')
      on conflict (coach_id) do update set discount_pct = 20, discount_months = null, last_code = 'WAITLIST';
    end if;
  end if;
  return new;
end;
$$;

drop function if exists admin_waitlist();
create or replace function admin_waitlist()
returns table (id bigint, full_name text, email text, phone text, clients text, link text, lang text, created_at timestamptz,
               signed_up boolean, invited_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select w.id, w.full_name, w.email, w.phone, w.clients, w.link, w.lang, w.created_at,
      w.joined_at is not null or exists (select 1 from auth.users u join profiles p on p.id = u.id where lower(u.email) = w.email and p.role = 'coach'),
      w.invited_at
    from waitlist w
    order by w.created_at desc;
end;
$$;
revoke all on function admin_waitlist() from public, anon;
grant execute on function admin_waitlist() to authenticated;

notify pgrst, 'reload schema';
