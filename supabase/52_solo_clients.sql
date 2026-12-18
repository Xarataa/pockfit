-- Clients with no coach (Giorgi, 2026-11-03, item 6a).
-- A client who signs up without an invite, or whose coaching ended, gets their own row in clients:
-- coach_id is null and status = 'solo'. Food, targets, weights and photos hang on it as usual, so they
-- can use Nutrition and set their own calories and macros. Nobody else can see this row.
-- Joining a coach (accept_invite) closes it ('ended'); a coach ending training opens it again.
-- A new coach never sees the food from the solo time. Needs 41 and 18. Run in a new query. Safe to run again.

-- 1. a row may have no coach (then it must belong to a client), and 'solo' is a status
alter table clients alter column coach_id drop not null;
alter table clients drop constraint if exists clients_status_check;
alter table clients add constraint clients_status_check check (status in ('invited', 'active', 'paused', 'ended', 'solo'));
alter table clients drop constraint if exists clients_solo_is_client;
alter table clients add constraint clients_solo_is_client check (coach_id is not null or client_id is not null);
-- at most one "no coach" row per person
create unique index if not exists clients_one_solo on clients (client_id) where coach_id is null;

-- 2. the approved-coach check (41) is for coaches adding clients, not for a client's own row
create or replace function require_approved_coach() returns trigger
language plpgsql as $$
begin
  if tg_table_name = 'clients' and new.coach_id is null then return new; end if;
  if auth.uid() is not null and not is_approved_coach() then
    raise exception 'Your coach account is waiting for approval.';
  end if;
  return new;
end $$;

-- 3. my "no coach" row: made or opened again when I have no current coach; null when I have one
create or replace function my_solo_row() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r uuid;
  my_role text;
  my_name text;
begin
  if auth.uid() is null then return null; end if;
  select role, full_name into my_role, my_name from profiles where id = auth.uid();
  if my_role is distinct from 'client' then return null; end if;
  if exists (select 1 from clients where client_id = auth.uid() and coach_id is not null and status in ('active', 'paused')) then
    return null;
  end if;
  insert into clients (coach_id, client_id, display_name, status, invite_token)
  values (null, auth.uid(), left(coalesce(nullif(trim(my_name), ''), 'Me'), 80), 'solo', null)
  on conflict (client_id) where coach_id is null do nothing;
  select id into r from clients where client_id = auth.uid() and coach_id is null;
  update clients set status = 'solo' where id = r and status <> 'solo';
  return r;
end $$;
revoke all on function my_solo_row() from public, anon;
grant execute on function my_solo_row() to authenticated;

-- 4. a client with no coach sets their own calories and macros
drop policy if exists "solo client manages targets" on nutrition_targets;
create policy "solo client manages targets" on nutrition_targets for all
  using (exists (select 1 from clients c where c.id = client_row_id and c.client_id = auth.uid() and c.coach_id is null))
  with check (exists (select 1 from clients c where c.id = client_row_id and c.client_id = auth.uid() and c.coach_id is null));

-- 5. joining a coach (18): a "no coach" row doesn't block it, and it closes on join
create or replace function accept_invite(token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  target_id uuid;
  target_coach uuid;
  target_status text;
  linked_before uuid;
  my_role text;
  w_on boolean;
  w_text text;
begin
  if auth.uid() is null then raise exception 'Please log in first, then open the link again.'; end if;

  select role into my_role from profiles where id = auth.uid();
  if my_role is distinct from 'client' then
    raise exception 'This link is for clients. Log out of your coach account and open it again.';
  end if;

  select id, coach_id, client_id, status into target_id, target_coach, linked_before, target_status
  from clients where invite_token = token;
  if target_id is null then raise exception 'Bad link. Ask your coach for a new link.'; end if;
  if target_status = 'ended' then raise exception 'This link is no longer active. Ask your coach for a new link.'; end if;

  -- opening your own link again is fine (and does not un-pause you); someone else's used link is not
  if linked_before = auth.uid() then return target_id; end if;
  if linked_before is not null then
    raise exception 'This link was already used. Ask your coach for a new link.';
  end if;

  if exists (
    select 1 from clients where client_id = auth.uid() and id <> target_id and status not in ('ended', 'solo')
  ) then
    raise exception 'Your account is already linked to a coach. Use a different email for this coach.';
  end if;

  update clients set client_id = auth.uid(), status = 'active'
  where id = target_id and client_id is null;
  -- someone else joined with this link at the same moment
  if not found then raise exception 'This link was already used. Ask your coach for a new link.'; end if;

  -- my own "no coach" row closes; its food stays mine, its exercise notes move on with me (52)
  update clients set status = 'ended' where client_id = auth.uid() and coach_id is null and status = 'solo';

  -- welcome (only reached on first join)
  select welcome_on, welcome_text into w_on, w_text
  from automation_settings where coach_id = target_coach;
  if coalesce(w_on, true) then
    insert into messages (client_row_id, sender_id, body)
    values (target_id, target_coach, left(coalesce(w_text,
      'Hi, welcome! Your first week is ready under Today. Tell me about any aches before you start.'), 2000));
  end if;

  return target_id;
end $$;

-- 6. my coach (18): only a current one (after coaching ends the client is on their own)
create or replace function get_my_coach()
returns table (coach_name text, headline text, bio text, certificates text[], avatar_path text)
language sql stable security definer set search_path = public as $$
  select p.full_name, p.headline, p.bio, p.certificates, p.avatar_path
  from clients c
  join profiles p on p.id = c.coach_id
  where c.client_id = auth.uid() and c.status in ('active', 'paused')
  order by c.created_at desc
  limit 1;
$$;

notify pgrst, 'reload schema';
