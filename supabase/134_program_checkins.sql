-- 134: Program shop: check-ins with the author ("reach outs"), mock-up marketing/mockups/shop-checkins.png.
-- A shop program can include N check-ins (Admin → Programs → "Check-ins with the author"). The trainee starts one
-- from Chat (under the coach link) while their shop program runs. One check-in = one conversation:
--  * it opens with the trainee's first message and counts as used;
--  * only one open at a time;
--  * the author closes it, or it closes by itself 48 h after the last message (once the author has answered);
--  * no answer from the author in 72 h = closed and given back (not counted);
--  * unused check-ins end with the program (the card only shows while the program runs or waits to start).
-- The author answers from Inbox → "Programs" and sees only the trainee's first name + last initial.
-- Needs 128-133. Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

create table if not exists program_checkins (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references program_purchases(id) on delete cascade,
  buyer_id uuid not null references profiles(id) on delete cascade,
  author_id uuid not null references profiles(id) on delete cascade,
  number int not null check (number between 1 and 10),
  opened_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  answered_at timestamptz,
  closed_at timestamptz,
  closed_by text check (closed_by in ('author', 'auto', 'no_answer')),
  given_back boolean not null default false
);
create unique index if not exists program_checkins_one_open on program_checkins (purchase_id) where closed_at is null;
create index if not exists program_checkins_author on program_checkins (author_id, last_message_at desc);
create index if not exists program_checkins_buyer on program_checkins (buyer_id);
alter table program_checkins enable row level security;

create table if not exists program_checkin_messages (
  id uuid primary key default gen_random_uuid(),
  checkin_id uuid not null references program_checkins(id) on delete cascade,
  sender_id uuid not null references profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists program_checkin_messages_chat on program_checkin_messages (checkin_id, created_at);
alter table program_checkin_messages enable row level security;

-- reading (for live new messages): only the trainee and the author of that check-in. Writing only through the functions.
create or replace function in_checkin(chk uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from program_checkins c where c.id = chk and auth.uid() in (c.buyer_id, c.author_id));
$$;
revoke all on function in_checkin(uuid) from public, anon;
grant execute on function in_checkin(uuid) to authenticated;

drop policy if exists "read my checkins" on program_checkins;
create policy "read my checkins" on program_checkins for select to authenticated
  using (auth.uid() in (buyer_id, author_id));
drop policy if exists "read checkin messages" on program_checkin_messages;
create policy "read checkin messages" on program_checkin_messages for select to authenticated
  using (in_checkin(checkin_id));

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'program_checkin_messages') then
    alter publication supabase_realtime add table program_checkin_messages;
  end if;
end $$;

-- the time rules, applied whenever someone looks (private)
create or replace function checkin_tidy() returns void
language plpgsql security definer set search_path = public as $$
begin
  -- no answer from the author in 72 h: closed and given back
  update program_checkins set closed_at = now(), closed_by = 'no_answer', given_back = true
  where closed_at is null and answered_at is null and opened_at < now() - interval '72 hours';
  -- answered, then quiet for 48 h: closes by itself
  update program_checkins set closed_at = last_message_at + interval '48 hours', closed_by = 'auto'
  where closed_at is null and answered_at is not null and last_message_at < now() - interval '48 hours';
end $$;
revoke all on function checkin_tidy() from public, anon, authenticated;

-- first name + first letter of the last name ("Nino B.")
create or replace function short_name(full_name text) returns text
language sql immutable set search_path = public as $$
  select trim(split_part(trim(coalesce(full_name, '')), ' ', 1)
    || case when split_part(trim(coalesce(full_name, '')), ' ', 2) <> '' then ' ' || left(split_part(trim(full_name), ' ', 2), 1) || '.' else '' end);
$$;
revoke all on function short_name(text) from public, anon, authenticated;

-- my running shop program that has check-ins (private helper): purchase, shop, author
create or replace function my_checkin_program(out p_purchase uuid, out p_shop uuid, out p_author uuid, out p_total int)
language plpgsql security definer set search_path = public as $$
declare
  v json := my_shop_program();
begin
  if v is null or (v->>'state') not in ('running', 'upcoming') then return; end if;
  select b.id, s.id, s.author_id, s.checkins into p_purchase, p_shop, p_author, p_total
  from program_purchases b join shop_programs s on s.id = b.shop_id
  where b.id = (v->>'purchase_id')::uuid and b.buyer_id = auth.uid() and b.stopped_at is null
    and s.checkins > 0 and s.author_id is not null and s.author_id <> auth.uid();
end $$;
revoke all on function my_checkin_program() from public, anon, authenticated;

-- trainee, Chat screen: the card (null = no card)
create or replace function my_checkin_card() returns json
language plpgsql security definer set search_path = public as $$
declare
  pr record;
  s shop_programs%rowtype;
  used int;
  o program_checkins%rowtype;
  latest uuid;
  l_body text;
  l_mine boolean;
  l_at timestamptz;
begin
  if auth.uid() is null then return null; end if;
  perform checkin_tidy();
  select * into pr from my_checkin_program();
  if pr.p_purchase is null then return null; end if;
  select * into s from shop_programs where id = pr.p_shop;
  select count(*) into used from program_checkins where purchase_id = pr.p_purchase and not given_back;
  select * into o from program_checkins where purchase_id = pr.p_purchase and closed_at is null;
  select id into latest from program_checkins where purchase_id = pr.p_purchase order by opened_at desc limit 1;
  if o.id is not null then
    select m.body, m.sender_id = auth.uid(), m.created_at into l_body, l_mine, l_at
    from program_checkin_messages m where m.checkin_id = o.id order by m.created_at desc limit 1;
  end if;
  return json_build_object(
    'title', s.title, 'author_name', coalesce(nullif(s.author_name, ''), 'PockFit'),
    'total', s.checkins, 'used', used, 'left', greatest(s.checkins - used, 0),
    'open_id', o.id, 'open_number', o.number, 'latest_id', latest,
    'last_body', l_body, 'last_from_me', l_mine, 'last_at', l_at,
    'unread', (select count(*) from program_checkin_messages m where m.checkin_id = o.id and m.sender_id <> auth.uid() and m.read_at is null)
  );
end $$;
revoke all on function my_checkin_card() from public, anon;
grant execute on function my_checkin_card() to authenticated;

-- trainee: start a check-in with the first message → {id, message_id}
create or replace function start_checkin(p_body text) returns json
language plpgsql security definer set search_path = public as $$
declare
  pr record;
  used int;
  body text := left(trim(coalesce(p_body, '')), 2000);
  cid uuid;
  mid uuid;
begin
  if body = '' then raise exception 'Write your message first.'; end if;
  perform checkin_tidy();
  select * into pr from my_checkin_program();
  if pr.p_purchase is null then raise exception 'Check-ins are not available for you.'; end if;
  -- one at a time: lock my purchase while counting
  perform 1 from program_purchases where id = pr.p_purchase for update;
  if exists (select 1 from program_checkins where purchase_id = pr.p_purchase and closed_at is null) then
    raise exception 'You already have an open check-in.';
  end if;
  select count(*) into used from program_checkins where purchase_id = pr.p_purchase and not given_back;
  if used >= pr.p_total then raise exception 'No check-ins left.'; end if;
  insert into program_checkins (purchase_id, buyer_id, author_id, number)
  values (pr.p_purchase, auth.uid(), pr.p_author, used + 1) returning id into cid;
  insert into program_checkin_messages (checkin_id, sender_id, body) values (cid, auth.uid(), body) returning id into mid;
  return json_build_object('id', cid, 'message_id', mid);
end $$;
revoke all on function start_checkin(text) from public, anon;
grant execute on function start_checkin(text) to authenticated;

-- trainee or author: one check-in with its messages (marks the other side's messages read)
create or replace function checkin_thread(p_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare
  c program_checkins%rowtype;
  s shop_programs%rowtype;
  used int;
  running boolean := false;
begin
  perform checkin_tidy();
  select * into c from program_checkins where id = p_id;
  if c.id is null or auth.uid() not in (c.buyer_id, c.author_id) then raise exception 'This chat is not available.'; end if;
  select s2.* into s from program_purchases b join shop_programs s2 on s2.id = b.shop_id where b.id = c.purchase_id;
  select count(*) into used from program_checkins where purchase_id = c.purchase_id and not given_back;
  if auth.uid() = c.buyer_id then
    running := exists (select 1 from my_checkin_program() x where x.p_purchase = c.purchase_id);
  end if;
  update program_checkin_messages set read_at = now()
  where checkin_id = p_id and sender_id <> auth.uid() and read_at is null;
  return json_build_object(
    'id', c.id, 'title', s.title, 'author_name', coalesce(nullif(s.author_name, ''), 'PockFit'),
    'buyer_name', (select short_name(full_name) from profiles where id = c.buyer_id),
    'number', c.number, 'total', s.checkins, 'left', greatest(s.checkins - used, 0),
    'open', c.closed_at is null, 'closed_by', c.closed_by, 'closed_at', c.closed_at, 'given_back', c.given_back,
    'am_author', auth.uid() = c.author_id, 'can_start', running,
    'msgs', coalesce((select json_agg(json_build_object('id', m.id, 'sender_id', m.sender_id, 'body', m.body, 'created_at', m.created_at) order by m.created_at)
                      from program_checkin_messages m where m.checkin_id = p_id), '[]'::json)
  );
end $$;
revoke all on function checkin_thread(uuid) from public, anon;
grant execute on function checkin_thread(uuid) to authenticated;

-- trainee or author: a message in an open check-in → the message id
create or replace function send_checkin_message(p_id uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  c program_checkins%rowtype;
  body text := left(trim(coalesce(p_body, '')), 2000);
  mid uuid;
begin
  if body = '' then raise exception 'Write your message first.'; end if;
  perform checkin_tidy();
  select * into c from program_checkins where id = p_id for update;
  if c.id is null or auth.uid() not in (c.buyer_id, c.author_id) then raise exception 'This chat is not available.'; end if;
  if c.closed_at is not null then raise exception 'This check-in is closed.'; end if;
  insert into program_checkin_messages (checkin_id, sender_id, body) values (p_id, auth.uid(), body) returning id into mid;
  update program_checkins set last_message_at = now(),
    answered_at = coalesce(answered_at, case when auth.uid() = c.author_id then now() end)
  where id = p_id;
  return mid;
end $$;
revoke all on function send_checkin_message(uuid, text) from public, anon;
grant execute on function send_checkin_message(uuid, text) to authenticated;

-- author: close the check-in
create or replace function close_checkin(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update program_checkins set closed_at = now(), closed_by = 'author'
  where id = p_id and author_id = auth.uid() and closed_at is null;
  if not found then raise exception 'This check-in is already closed.'; end if;
end $$;
revoke all on function close_checkin(uuid) from public, anon;
grant execute on function close_checkin(uuid) to authenticated;

-- author, Inbox → Programs: {author, rows}
create or replace function author_checkins() returns json
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return null; end if;
  perform checkin_tidy();
  return json_build_object(
    'author', exists (select 1 from shop_programs where author_id = auth.uid() and checkins > 0)
              or exists (select 1 from program_checkins where author_id = auth.uid()),
    'rows', coalesce((
      select json_agg(r order by r.open desc, r.last_at desc) from (
        select c.id, short_name(p.full_name) as buyer_name, s.title, c.number, s.checkins as total,
          c.closed_at is null as open, c.given_back, c.last_message_at as last_at,
          (select m.body from program_checkin_messages m where m.checkin_id = c.id order by m.created_at desc limit 1) as last_body,
          (select m.sender_id = auth.uid() from program_checkin_messages m where m.checkin_id = c.id order by m.created_at desc limit 1) as last_from_me,
          (select count(*) from program_checkin_messages m where m.checkin_id = c.id and m.sender_id <> auth.uid() and m.read_at is null) as unread
        from program_checkins c
        join profiles p on p.id = c.buyer_id
        join program_purchases b on b.id = c.purchase_id
        join shop_programs s on s.id = b.shop_id
        where c.author_id = auth.uid()
        order by c.last_message_at desc
        limit 200
      ) r), '[]'::json)
  );
end $$;
revoke all on function author_checkins() from public, anon;
grant execute on function author_checkins() to authenticated;

notify pgrst, 'reload schema';
