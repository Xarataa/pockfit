-- Fix: accept_invite did not check who is joining, and said OK even when the link was already used.
-- Now: only a logged-in client can join, a used link gives a clear error,
-- and one client account links to one coach (the app shows one coach per client).
-- Keeps the welcome message from 12_welcome_on_join.sql. Run in a new query.

create or replace function accept_invite(token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  target_id uuid;
  target_coach uuid;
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

  select id, coach_id, client_id into target_id, target_coach, linked_before
  from clients where invite_token = token;
  if target_id is null then raise exception 'Bad link. Ask your coach for a new link.'; end if;

  -- opening your own link again is fine (and does not un-pause you); someone else's used link is not
  if linked_before = auth.uid() then return target_id; end if;
  if linked_before is not null then
    raise exception 'This link was already used. Ask your coach for a new link.';
  end if;

  if exists (
    select 1 from clients where client_id = auth.uid() and id <> target_id
  ) then
    raise exception 'Your account is already linked to a coach. Use a different email for this coach.';
  end if;

  update clients set client_id = auth.uid(), status = 'active'
  where id = target_id and client_id is null;
  -- someone else joined with this link at the same moment
  if not found then raise exception 'This link was already used. Ask your coach for a new link.'; end if;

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
