-- 75: coach marketplace, part 4 (Update 3, switch 'marketplace'): "Start working together", Report, Block.
--  * In an accepted chat either side presses "Start working together"; the other side must accept. Then the
--    client becomes the coach's client like after an invite link: a new active client row (joined_at = now,
--    so the 2 weeks before a review start here), the client's "no coach" row closes, the coach's welcome
--    message goes out, and the client's other open chats from Find a coach close (one coach at a time).
--  * Report coach: the client's report goes to the admin (Admin → Reviews, as a private note).
--  * Block client: the coach closes the chat and that client can't send them a request again.
--  * Admin can hide a before & after.
-- Needs 46, 55, 69, 72, 73 and 74. Run in a new query. Safe to run again.

alter table market_requests add column if not exists start_by uuid;
alter table market_requests add column if not exists start_at timestamptz;
alter table market_requests add column if not exists client_row_id uuid references clients(id) on delete set null;
alter table market_requests drop constraint if exists market_requests_status_check;
alter table market_requests add constraint market_requests_status_check check (status in ('pending', 'accepted', 'declined', 'closed', 'started'));

create table if not exists market_blocks (
  coach_id uuid not null references profiles(id) on delete cascade,
  client_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (coach_id, client_id)
);
alter table market_blocks enable row level security;
-- no policies: only the functions below use it

-- 1. start working together
create or replace function propose_market_start(req uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_feature_on('marketplace') then raise exception 'The marketplace is not open yet.'; end if;
  update market_requests set start_by = auth.uid(), start_at = now(), last_at = now()
  where id = req and auth.uid() in (client_id, coach_id) and status = 'accepted' and start_by is null;
  if not found then raise exception 'This chat can''t start working together right now.'; end if;
end $$;
revoke all on function propose_market_start(uuid) from public, anon;
grant execute on function propose_market_start(uuid) to authenticated;

-- the one who asked takes it back, or the other one says "Not now"
create or replace function cancel_market_start(req uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update market_requests set start_by = null, start_at = null
  where id = req and auth.uid() in (client_id, coach_id) and status = 'accepted' and start_by is not null;
end $$;
revoke all on function cancel_market_start(uuid) from public, anon;
grant execute on function cancel_market_start(uuid) to authenticated;

create or replace function accept_market_start(req uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  r market_requests;
  row_id uuid;
  w_on boolean;
  w_text text;
begin
  if not is_feature_on('marketplace') then raise exception 'The marketplace is not open yet.'; end if;
  select * into r from market_requests where id = req for update;
  if r.id is null or auth.uid() not in (r.client_id, r.coach_id) then raise exception 'This chat is not available.'; end if;
  if r.status <> 'accepted' or r.start_by is null then raise exception 'Nobody asked to start working together yet.'; end if;
  if r.start_by = auth.uid() then raise exception 'The other person has to accept.'; end if;
  if exists (select 1 from clients where client_id = r.client_id and status in ('active', 'paused')) then
    raise exception 'This client already works with a coach.';
  end if;

  insert into clients (coach_id, client_id, display_name, status)
  select r.coach_id, r.client_id, coalesce(nullif(trim(p.full_name), ''), 'Client'), 'active'
  from profiles p where p.id = r.client_id
  returning id into row_id;

  -- the client's own "no coach" row closes (its food stays theirs), like after an invite link (52, 55)
  update clients set status = 'ended' where client_id = r.client_id and coach_id is null and status = 'solo';

  update market_requests set status = 'started', client_row_id = row_id, last_at = now() where id = req;
  -- one coach at a time: the client's other open chats from Find a coach close
  update market_requests set status = 'closed', closed_at = now(), closed_by = r.client_id
  where client_id = r.client_id and id <> req and status in ('pending', 'accepted');

  -- the coach's welcome message, like after an invite link
  select welcome_on, welcome_text into w_on, w_text from automation_settings where coach_id = r.coach_id;
  if coalesce(w_on, true) then
    insert into messages (client_row_id, sender_id, body)
    values (row_id, r.coach_id, left(coalesce(w_text,
      'Hi, welcome! Your first week is ready under Today. Tell me about any aches before you start.'), 2000));
  end if;
  return row_id;
end $$;
revoke all on function accept_market_start(uuid) from public, anon;
grant execute on function accept_market_start(uuid) to authenticated;

-- 2. report a coach (client) → a private note to the admin (Admin → Reviews)
create or replace function report_market_coach(coach uuid, reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  txt text := nullif(trim(coalesce(reason, '')), '');
begin
  if not exists (select 1 from market_requests where client_id = auth.uid() and coach_id = coach) then
    raise exception 'You can report a coach you messaged.';
  end if;
  if txt is null then raise exception 'Tell us what happened.'; end if;
  if (select count(*) from admin_feedback f where f.from_id = auth.uid() and f.created_at > now() - interval '1 day') >= 5 then
    raise exception 'You sent many notes today. Try again tomorrow.';
  end if;
  insert into admin_feedback (from_id, coach_id, body) values (auth.uid(), coach, left('Report from Find a coach: ' || txt, 2000));
end $$;
revoke all on function report_market_coach(uuid, text) from public, anon;
grant execute on function report_market_coach(uuid, text) to authenticated;

-- 3. block a client (coach): the chat closes and no new requests from them
create or replace function block_market_client(req uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  cl uuid;
begin
  select client_id into cl from market_requests where id = req and coach_id = auth.uid();
  if cl is null then raise exception 'This chat is not available.'; end if;
  insert into market_blocks (coach_id, client_id) values (auth.uid(), cl) on conflict do nothing;
  update market_requests set status = 'closed', closed_at = now(), closed_by = auth.uid()
  where coach_id = auth.uid() and client_id = cl and status in ('pending', 'accepted');
end $$;
revoke all on function block_market_client(uuid) from public, anon;
grant execute on function block_market_client(uuid) to authenticated;

-- a blocked client can't send that coach a request (same as 74, plus the block)
create or replace function send_market_request(coach uuid, note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  txt text := nullif(trim(coalesce(note, '')), '');
  today date := (now() at time zone 'Asia/Tbilisi')::date;
  req uuid;
  msg uuid;
begin
  if not can_browse_market() then raise exception 'Find a coach is only for clients without a coach.'; end if;
  if not market_visible(coach) then raise exception 'This coach is not in Find a coach right now.'; end if;
  if exists (select 1 from market_blocks where coach_id = coach and client_id = auth.uid()) then
    raise exception 'This coach can''t take you right now. Try another coach.';
  end if;
  if txt is null then raise exception 'Write a short message to the coach.'; end if;
  if char_length(txt) > 500 then raise exception 'Keep the message under 500 characters.'; end if;
  perform pg_advisory_xact_lock(hashtext('market:' || auth.uid()::text));
  if exists (select 1 from market_requests where client_id = auth.uid() and coach_id = coach and status in ('pending', 'accepted')) then
    raise exception 'You already have a chat with this coach.';
  end if;
  if exists (select 1 from market_requests where client_id = auth.uid() and coach_id = coach and status = 'declined'
             and answered_at > now() - interval '30 days') then
    raise exception 'This coach can''t take you right now. Try another coach.';
  end if;
  if (select count(*) from market_requests where client_id = auth.uid()
      and (created_at at time zone 'Asia/Tbilisi')::date = today) >= 3 then
    raise exception 'You can send 3 new requests a day. Try again tomorrow.';
  end if;
  insert into market_requests (client_id, coach_id) values (auth.uid(), coach) returning id into req;
  insert into market_messages (request_id, sender_id, body) values (req, auth.uid(), txt) returning id into msg;
  return msg;
end $$;

-- 4. my chats now also say who asked to start, and (coach) the new client row
drop function if exists my_market_chats();
create function my_market_chats()
returns table (id uuid, other_id uuid, other_name text, other_avatar text, i_am_coach boolean, status text,
               last_body text, last_from_me boolean, last_at timestamptz, unread int, phone text,
               start_by_me boolean, client_row_id uuid)
language sql stable security definer set search_path = public as $$
  select r.id,
    case when r.coach_id = auth.uid() then r.client_id else r.coach_id end,
    p.full_name, p.avatar_path, r.coach_id = auth.uid(), r.status,
    m.body, m.sender_id = auth.uid(), r.last_at,
    (select count(*)::int from market_messages x where x.request_id = r.id and x.sender_id <> auth.uid() and x.read_at is null),
    case when r.client_id = auth.uid() and r.status in ('accepted', 'started') then (select l.phone from coach_listings l where l.coach_id = r.coach_id) end,
    case when r.start_by is null then null else r.start_by = auth.uid() end,
    case when r.coach_id = auth.uid() then r.client_row_id end
  from market_requests r
  join profiles p on p.id = case when r.coach_id = auth.uid() then r.client_id else r.coach_id end
  left join lateral (select body, sender_id from market_messages where request_id = r.id order by created_at desc limit 1) m on true
  where auth.uid() in (r.client_id, r.coach_id) and is_feature_on('marketplace')
  order by (r.status in ('pending', 'accepted')) desc, r.last_at desc;
$$;
revoke all on function my_market_chats() from public, anon;
grant execute on function my_market_chats() to authenticated;

-- 5. admin: a coach's before & afters, and hide / show one
create or replace function admin_coach_results(coach uuid)
returns table (id uuid, before_path text, after_path text, caption text, client_name text, hidden boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query select r.id, r.before_path, r.after_path, r.caption, r.client_name, r.hidden, r.created_at
    from coach_results r where r.coach_id = coach order by r.created_at desc;
end $$;
revoke all on function admin_coach_results(uuid) from public, anon;
grant execute on function admin_coach_results(uuid) to authenticated;

create or replace function admin_set_result_hidden(result uuid, hide boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  coach uuid;
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  update coach_results set hidden = hide where id = result returning coach_id into coach;
  if coach is null then raise exception 'Not found.'; end if;
  insert into admin_log (admin_id, action, target, target_email, target_name, detail)
  select auth.uid(), case when hide then 'hide_result' else 'show_result' end, coach, u.email::text, p.full_name, null
  from (select coach as id) t left join auth.users u on u.id = t.id left join profiles p on p.id = t.id;
end $$;
revoke all on function admin_set_result_hidden(uuid, boolean) from public, anon;
grant execute on function admin_set_result_hidden(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
