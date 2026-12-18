-- 74: coach marketplace, part 3 (Update 3, switch 'marketplace'): message requests + chat before working together.
--  * A client without a coach sends a coach a request with a short note (max 3 new requests a day; one open
--    chat per coach; several coaches at the same time is fine). After a decline, not the same coach again
--    for 30 days.
--  * The coach accepts (the chat opens, and the coach's phone shows to the client if the coach added one) or
--    declines (the client gets a polite note). Either side can close the chat.
--  * "Start working together" and Report / Block come in part 4.
-- Tables are read by the two people in the chat; every change goes through the functions below.
-- Needs 72 and 73. Run in a new query. Safe to run again.

create table if not exists market_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references profiles(id) on delete cascade,
  coach_id uuid not null references profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'closed')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  closed_at timestamptz,
  closed_by uuid,
  last_at timestamptz not null default now()
);
-- one open chat per client + coach
create unique index if not exists market_requests_open on market_requests (client_id, coach_id) where status in ('pending', 'accepted');
create index if not exists market_requests_coach on market_requests (coach_id, last_at desc);
create index if not exists market_requests_client on market_requests (client_id, last_at desc);
alter table market_requests enable row level security;

create table if not exists market_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references market_requests(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists market_messages_request on market_messages (request_id, created_at);
alter table market_messages enable row level security;

-- the two people in a chat
create or replace function in_market_chat(req uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from market_requests r where r.id = req and auth.uid() in (r.client_id, r.coach_id));
$$;
revoke all on function in_market_chat(uuid) from public, anon;
grant execute on function in_market_chat(uuid) to authenticated;

drop policy if exists "read own market chats" on market_requests;
create policy "read own market chats" on market_requests for select to authenticated
  using (auth.uid() in (client_id, coach_id));

drop policy if exists "read market messages" on market_messages;
create policy "read market messages" on market_messages for select to authenticated
  using (in_market_chat(request_id));
-- writing: only in an accepted chat, as yourself, while the switch is on
drop policy if exists "write market messages" on market_messages;
create policy "write market messages" on market_messages for insert to authenticated
  with check (sender_id = auth.uid() and is_feature_on('marketplace')
              and exists (select 1 from market_requests r where r.id = request_id and r.status = 'accepted'
                          and auth.uid() in (r.client_id, r.coach_id)));

-- a new message moves the chat to the top
create or replace function market_message_touch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update market_requests set last_at = new.created_at where id = new.request_id;
  return new;
end $$;
drop trigger if exists market_messages_touch on market_messages;
create trigger market_messages_touch after insert on market_messages
for each row execute function market_message_touch();

-- client: send a request (returns the note's message id, for the phone notification)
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
revoke all on function send_market_request(uuid, text) from public, anon;
grant execute on function send_market_request(uuid, text) to authenticated;

-- coach: accept or decline (a decline sends a polite note)
create or replace function answer_market_request(req uuid, accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_feature_on('marketplace') then raise exception 'The marketplace is not open yet.'; end if;
  update market_requests set status = case when accept then 'accepted' else 'declined' end, answered_at = now(), last_at = now()
  where id = req and coach_id = auth.uid() and status = 'pending';
  if not found then raise exception 'This request was already answered.'; end if;
  if not accept then
    insert into market_messages (request_id, sender_id, body)
    values (req, auth.uid(), 'Thanks for your message! I can''t take new clients right now. Good luck with your training!');
  end if;
end $$;
revoke all on function answer_market_request(uuid, boolean) from public, anon;
grant execute on function answer_market_request(uuid, boolean) to authenticated;

-- either side: close the chat
create or replace function close_market_chat(req uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update market_requests set status = 'closed', closed_at = now(), closed_by = auth.uid()
  where id = req and auth.uid() in (client_id, coach_id) and status in ('pending', 'accepted');
  if not found then raise exception 'This chat is already closed.'; end if;
end $$;
revoke all on function close_market_chat(uuid) from public, anon;
grant execute on function close_market_chat(uuid) to authenticated;

-- mark the other person's messages as read
create or replace function read_market_chat(req uuid) returns void
language sql security definer set search_path = public as $$
  update market_messages set read_at = now()
  where request_id = req and sender_id <> auth.uid() and read_at is null and in_market_chat(req);
$$;
revoke all on function read_market_chat(uuid) from public, anon;
grant execute on function read_market_chat(uuid) to authenticated;

-- my chats from Find a coach (client: with coaches; coach: with clients), newest first
create or replace function my_market_chats()
returns table (id uuid, other_id uuid, other_name text, other_avatar text, i_am_coach boolean, status text,
               last_body text, last_from_me boolean, last_at timestamptz, unread int, phone text)
language sql stable security definer set search_path = public as $$
  select r.id,
    case when r.coach_id = auth.uid() then r.client_id else r.coach_id end,
    p.full_name, p.avatar_path, r.coach_id = auth.uid(), r.status,
    m.body, m.sender_id = auth.uid(), r.last_at,
    (select count(*)::int from market_messages x where x.request_id = r.id and x.sender_id <> auth.uid() and x.read_at is null),
    case when r.client_id = auth.uid() and r.status = 'accepted' then (select l.phone from coach_listings l where l.coach_id = r.coach_id) end
  from market_requests r
  join profiles p on p.id = case when r.coach_id = auth.uid() then r.client_id else r.coach_id end
  left join lateral (select body, sender_id from market_messages where request_id = r.id order by created_at desc limit 1) m on true
  where auth.uid() in (r.client_id, r.coach_id) and is_feature_on('marketplace')
  order by (r.status in ('pending', 'accepted')) desc, r.last_at desc;
$$;
revoke all on function my_market_chats() from public, anon;
grant execute on function my_market_chats() to authenticated;

-- live chat: new messages reach the open screen (the read rule above still applies)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'market_messages') then
    alter publication supabase_realtime add table market_messages;
  end if;
end $$;

notify pgrst, 'reload schema';
