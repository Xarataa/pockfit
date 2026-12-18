-- Fix: welcome message never sent (client cannot send as coach, cannot read coach settings).
-- Now the server sends it inside accept_invite, only the first time a client joins.
-- Run AFTER 02_rls.sql and 07_automations.sql, in a new query.

create or replace function accept_invite(token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  target_id uuid;
  target_coach uuid;
  linked_before uuid;
  w_on boolean;
  w_text text;
begin
  select id, coach_id, client_id into target_id, target_coach, linked_before
  from clients where invite_token = token;
  if target_id is null then raise exception 'Invalid invite'; end if;

  update clients set client_id = auth.uid(), status = 'active'
  where id = target_id and (client_id is null or client_id = auth.uid());

  -- welcome only on first join (found = the update above changed the row)
  if found and linked_before is null then
    select welcome_on, welcome_text into w_on, w_text
    from automation_settings where coach_id = target_coach;
    if coalesce(w_on, true) then
      insert into messages (client_row_id, sender_id, body)
      values (target_id, target_coach, left(coalesce(w_text,
        'Hi, welcome! Your first week is ready under Today. Tell me about any aches before you start.'), 2000));
    end if;
  end if;

  return target_id;
end $$;
