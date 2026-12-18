-- Coaches can't bring an ended client back on their own (security review, 2026-11-03).
-- Before: "Restart coaching" set an ended client straight back to active, so the client's app
-- quietly switched back to that coach (their food, notes and the solo row went with it).
-- Now a restart only makes the link wait ('invited'); the client says yes by opening the
-- coach's invite link again (accept_invite). Needs 52 and 54. Run in a new query. Safe to run again.

-- 1. status changes straight from the app (coaches): only these steps for a joined client
--    active <-> paused, active / paused / invited -> ended, ended -> invited. 'solo' is never set
--    or changed from the app. Database functions run as the owner and pass.
create or replace function guard_client_link() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      if new.client_id is not null then
        raise exception 'A client is linked only through their invite link.';
      end if;
      if new.status in ('active', 'paused', 'solo') then
        raise exception 'A new client starts as invited.';
      end if;
    else
      if new.client_id is distinct from old.client_id then
        raise exception 'A client is linked only through their invite link.';
      end if;
      if new.status is distinct from old.status then
        if new.status = 'solo' or old.status = 'solo' then
          raise exception 'This status can''t be changed here.';
        end if;
        if old.client_id is not null and not (
             (old.status = 'active' and new.status in ('paused', 'ended'))
          or (old.status = 'paused' and new.status in ('active', 'ended'))
          or (old.status = 'invited' and new.status = 'ended')
          or (old.status = 'ended' and new.status = 'invited')
        ) then
          raise exception 'The client restarts by opening your invite link again.';
        end if;
      end if;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists clients_guard_link on clients;
create trigger clients_guard_link
before insert or update of client_id, status on clients
for each row execute function guard_client_link();

-- 2. joining (52): a restarted link of my old coach is accepted by me opening it again;
--    only a current (active / paused) coach blocks joining another one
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
  if linked_before = auth.uid() and target_status <> 'invited' then return target_id; end if;
  if linked_before is not null and linked_before <> auth.uid() then
    raise exception 'This link was already used. Ask your coach for a new link.';
  end if;

  if exists (
    select 1 from clients where client_id = auth.uid() and id <> target_id and status in ('active', 'paused')
  ) then
    raise exception 'Your account is already linked to a coach. Use a different email for this coach.';
  end if;

  -- my old coach restarted our coaching (55): I said yes by opening the link
  if linked_before = auth.uid() then
    update clients set status = 'active' where id = target_id;
    update clients set status = 'ended' where client_id = auth.uid() and coach_id is null and status = 'solo';
    return target_id;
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

notify pgrst, 'reload schema';
