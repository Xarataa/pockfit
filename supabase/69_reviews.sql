-- 69: client reviews of coaches (Update 2, switch 'reviews').
-- A client rates their current coach (1-5 stars + comment, name or "Client") after 2 weeks together,
-- any time after that, and can change it later (one review per client per coach). The coach can't delete
-- a review but can reply once. Others see a coach's reviews only from 3 reviews on. A private note in
-- the same form goes only to the admin. The admin can hide a review. Once a month a phone reminder asks
-- "How is your coaching going?" (claim_due_review_reminders, called by /api/nudges).
-- All tables are private (no policies): the app uses the functions below.
-- Needs 40, 46, 52, 63 and 67. Run in a new query. Safe to run again.

-- 1. when the client joined the coach (the 2 weeks count from here). Old links: the day the coach
--    added the client (the real join day was not saved before).
alter table clients add column if not exists joined_at timestamptz;
update clients set joined_at = created_at where client_id is not null and joined_at is null;

create or replace function set_joined_at() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.joined_at := case when new.client_id is not null then coalesce(new.joined_at, now()) end;
  elsif new.client_id is not null and old.client_id is null then
    new.joined_at := coalesce(old.joined_at, now());
  elsif current_user in ('authenticated', 'anon') then
    -- the app can't move the join day
    new.joined_at := old.joined_at;
  end if;
  return new;
end $$;

drop trigger if exists clients_joined_at on clients;
create trigger clients_joined_at before insert or update on clients
for each row execute function set_joined_at();

-- 2. tables
create table if not exists coach_reviews (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references profiles(id) on delete cascade,
  client_id uuid not null references profiles(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  show_name boolean not null default true,
  reply text check (reply is null or char_length(reply) <= 1000),
  replied_at timestamptz,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (coach_id, client_id)
);
create index if not exists coach_reviews_coach on coach_reviews (coach_id);
alter table coach_reviews enable row level security;

create table if not exists admin_feedback (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references profiles(id) on delete cascade,
  coach_id uuid references profiles(id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
alter table admin_feedback enable row level security;

create table if not exists review_reminders (
  client_id uuid primary key references profiles(id) on delete cascade,
  sent_at timestamptz not null
);
alter table review_reminders enable row level security;

-- 3. helpers (not callable from the app)
-- the signed-in client's current coach link
create or replace function my_current_coach_link()
returns table (coach_id uuid, joined_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.coach_id, coalesce(c.joined_at, c.created_at) from clients c
  where c.client_id = auth.uid() and c.status in ('active', 'paused') and c.coach_id is not null
  order by c.created_at desc limit 1;
$$;
revoke all on function my_current_coach_link() from public, anon, authenticated;

-- "Giorgi K." from "Giorgi Kapanadze"
create or replace function short_name(full_name text) returns text
language sql immutable as $$
  select case
    when coalesce(trim(full_name), '') = '' then null
    when split_part(trim(full_name), ' ', 2) = '' then trim(full_name)
    else split_part(trim(full_name), ' ', 1) || ' ' || upper(left(split_part(trim(full_name), ' ', 2), 1)) || '.'
  end;
$$;

-- a coach's visible reviews; with min_count 3, nothing until the coach has 3
create or replace function reviews_of(coach uuid, min_count int)
returns table (id uuid, name text, stars int, comment text, reply text, replied_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, case when r.show_name then short_name(p.full_name) end, r.stars, r.comment, r.reply, r.replied_at, r.updated_at
  from coach_reviews r
  left join profiles p on p.id = r.client_id
  where r.coach_id = coach and not r.hidden
    and (select count(*) from coach_reviews x where x.coach_id = coach and not x.hidden) >= min_count
  order by r.updated_at desc;
$$;
revoke all on function reviews_of(uuid, int) from public, anon, authenticated;

-- 4. client: my review of my coach and whether I can write it
create or replace function my_review_status()
returns table (days_left int, stars int, comment text, show_name boolean, reply text, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  link record;
begin
  if not is_feature_on('reviews') then return; end if;
  select * into link from my_current_coach_link();
  if link.coach_id is null then return; end if;
  return query
    select greatest(0, ceil(extract(epoch from (link.joined_at + interval '14 days' - now())) / 86400))::int,
      r.stars, r.comment, r.show_name, r.reply, r.updated_at
    from (select 1) one
    left join coach_reviews r on r.coach_id = link.coach_id and r.client_id = auth.uid();
end $$;
revoke all on function my_review_status() from public, anon;
grant execute on function my_review_status() to authenticated;

create or replace function save_my_review(p_stars int, p_comment text, p_show_name boolean, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  link record;
  note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not is_feature_on('reviews') then raise exception 'Reviews are not open yet.'; end if;
  select * into link from my_current_coach_link();
  if link.coach_id is null then raise exception 'You need a coach to write a review.'; end if;
  if link.joined_at > now() - interval '14 days' then raise exception 'You can rate your coach after 2 weeks together.'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Pick 1 to 5 stars.'; end if;

  insert into coach_reviews (coach_id, client_id, stars, comment, show_name)
  values (link.coach_id, auth.uid(), p_stars, nullif(trim(coalesce(p_comment, '')), ''), coalesce(p_show_name, true))
  on conflict (coach_id, client_id) do update
    set stars = excluded.stars, comment = excluded.comment, show_name = excluded.show_name, updated_at = now();

  if note is not null then
    if (select count(*) from admin_feedback f where f.from_id = auth.uid() and f.created_at > now() - interval '1 day') >= 5 then
      raise exception 'You sent many notes today. Try again tomorrow.';
    end if;
    insert into admin_feedback (from_id, coach_id, body) values (auth.uid(), link.coach_id, left(note, 2000));
  end if;
end $$;
revoke all on function save_my_review(int, text, boolean, text) from public, anon;
grant execute on function save_my_review(int, text, boolean, text) to authenticated;

-- my coach's reviews (client, on "Your coach")
create or replace function my_coach_reviews()
returns table (id uuid, name text, stars int, comment text, reply text, replied_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  coach uuid;
begin
  if not is_feature_on('reviews') then return; end if;
  select l.coach_id into coach from my_current_coach_link() l;
  if coach is null then return; end if;
  return query select * from reviews_of(coach, 3);
end $$;
revoke all on function my_coach_reviews() from public, anon;
grant execute on function my_coach_reviews() to authenticated;

-- the coach's reviews on the invite link page (anyone with the link); the coach's switch decides
create or replace function invite_reviews(token text)
returns table (id uuid, name text, stars int, comment text, reply text, replied_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  coach uuid;
begin
  select c.coach_id into coach from clients c where c.invite_token = token and c.status <> 'ended';
  if coach is null or not feature_on_for('reviews', coach) then return; end if;
  return query select * from reviews_of(coach, 3);
end $$;
revoke all on function invite_reviews(text) from public;
grant execute on function invite_reviews(text) to anon, authenticated;

-- 5. coach: my reviews (all of them, also under 3) and one reply each
create or replace function my_reviews()
returns table (id uuid, name text, stars int, comment text, reply text, replied_at timestamptz, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_feature_on('reviews') then return; end if;
  return query select * from reviews_of(auth.uid(), 0);
end $$;
revoke all on function my_reviews() from public, anon;
grant execute on function my_reviews() to authenticated;

create or replace function reply_to_review(review uuid, body text) returns void
language plpgsql security definer set search_path = public as $$
declare
  txt text := nullif(trim(coalesce(body, '')), '');
begin
  if not is_feature_on('reviews') then raise exception 'Reviews are not open yet.'; end if;
  if txt is null then raise exception 'Type your reply.'; end if;
  if char_length(txt) > 1000 then raise exception 'Keep the reply under 1000 characters.'; end if;
  update coach_reviews set reply = txt, replied_at = now()
  where id = review and coach_id = auth.uid() and reply is null and not hidden;
  if not found then raise exception 'You already replied to this review.'; end if;
end $$;
revoke all on function reply_to_review(uuid, text) from public, anon;
grant execute on function reply_to_review(uuid, text) to authenticated;

-- 6. admin
-- every coach with reviews or notes; low = 3+ reviews and an average under 3
create or replace function admin_review_coaches()
returns table (coach_id uuid, full_name text, email text, reviews int, average numeric, low boolean,
               new_notes int, notes int, last_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    with ids as (
      select r.coach_id as id from coach_reviews r
      union select f.coach_id from admin_feedback f where f.coach_id is not null
    ), rv as (
      select r.coach_id, count(*)::int as n, round(avg(r.stars), 1) as avg, max(r.updated_at) as last_at
      from coach_reviews r where not r.hidden group by r.coach_id
    ), fb as (
      select f.coach_id, count(*) filter (where f.read_at is null)::int as unread, count(*)::int as n, max(f.created_at) as last_at
      from admin_feedback f group by f.coach_id
    )
    select ids.id, p.full_name, u.email::text, coalesce(rv.n, 0), rv.avg,
      coalesce(rv.n, 0) >= 3 and rv.avg < 3, coalesce(fb.unread, 0), coalesce(fb.n, 0),
      greatest(rv.last_at, fb.last_at)
    from ids
    left join profiles p on p.id = ids.id
    left join auth.users u on u.id = ids.id
    left join rv on rv.coach_id = ids.id
    left join fb on fb.coach_id = ids.id
    order by (coalesce(fb.unread, 0) > 0 or (coalesce(rv.n, 0) >= 3 and rv.avg < 3)) desc, greatest(rv.last_at, fb.last_at) desc nulls last;
end $$;
revoke all on function admin_review_coaches() from public, anon;
grant execute on function admin_review_coaches() to authenticated;

-- one coach: all reviews (hidden too) and the private notes about them
create or replace function admin_coach_reviews(coach uuid)
returns table (kind text, id uuid, from_name text, shown_as text, stars int, body text, reply text,
               hidden boolean, at timestamptz, read_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select 'review', r.id, p.full_name, case when r.show_name then short_name(p.full_name) else 'Client' end,
      r.stars, r.comment, r.reply, r.hidden, r.updated_at, null::timestamptz
    from coach_reviews r left join profiles p on p.id = r.client_id
    where r.coach_id = coach
    union all
    select 'note', f.id, p.full_name, null, null, f.body, null, false, f.created_at, f.read_at
    from admin_feedback f left join profiles p on p.id = f.from_id
    where f.coach_id = coach
    order by 9 desc;
end $$;
revoke all on function admin_coach_reviews(uuid) from public, anon;
grant execute on function admin_coach_reviews(uuid) to authenticated;

create or replace function admin_set_review_hidden(review uuid, hide boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  coach uuid;
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  update coach_reviews set hidden = hide where id = review returning coach_id into coach;
  if coach is null then raise exception 'Review not found.'; end if;
  insert into admin_log (admin_id, action, target, target_email, target_name, detail)
  select auth.uid(), case when hide then 'hide_review' else 'show_review' end, coach, u.email::text, p.full_name, null
  from (select coach as id) t left join auth.users u on u.id = t.id left join profiles p on p.id = t.id;
end $$;
revoke all on function admin_set_review_hidden(uuid, boolean) from public, anon;
grant execute on function admin_set_review_hidden(uuid, boolean) to authenticated;

create or replace function admin_mark_notes_read(coach uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  update admin_feedback set read_at = now() where coach_id = coach and read_at is null;
end $$;
revoke all on function admin_mark_notes_read(uuid) from public, anon;
grant execute on function admin_mark_notes_read(uuid) to authenticated;

-- 7. monthly reminder (server key only): clients 2+ weeks with their coach, switch on, not reminded and
--    not reviewed in the last 30 days. Sent between 18:00 and 20:00 Georgian time.
create or replace function claim_due_review_reminders()
returns table (to_client uuid, coach_name text)
language plpgsql security definer set search_path = public as $$
declare
  tnow time := (now() at time zone 'Asia/Tbilisi')::time;
begin
  if tnow < '18:00' or tnow >= '20:00' then return; end if;
  return query
  with due as (
    select distinct on (c.client_id) c.client_id, c.coach_id
    from clients c
    where c.client_id is not null and c.coach_id is not null and c.status in ('active', 'paused')
      and coalesce(c.joined_at, c.created_at) <= now() - interval '14 days'
      and feature_on_for('reviews', c.client_id)
      and not exists (select 1 from coach_reviews r where r.client_id = c.client_id and r.coach_id = c.coach_id
                      and r.updated_at > now() - interval '30 days')
    order by c.client_id, c.created_at desc
  ), ins as (
    insert into review_reminders as rr (client_id, sent_at)
    select d.client_id, now() from due d
    on conflict (client_id) do update set sent_at = excluded.sent_at
      where rr.sent_at <= now() - interval '30 days'
    returning rr.client_id
  )
  select d.client_id, p.full_name from ins join due d on d.client_id = ins.client_id
  left join profiles p on p.id = d.coach_id;
end $$;
revoke all on function claim_due_review_reminders() from public, anon, authenticated;
grant execute on function claim_due_review_reminders() to service_role;

notify pgrst, 'reload schema';
