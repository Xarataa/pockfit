-- 109: PockFit rating (Giorgi, 2026-11-21). Coaches and trainees rate PockFit itself: 1-5 plates and an
-- optional comment. A pop-up asks people who haven't rated yet: coaches after 7 days in PockFit, trainees
-- after their 3rd finished workout (or 14 days in PockFit). X = "not now": asked again after 21 days, at
-- most 3 times. After saving, a second question asks whether PockFit may show it on the website (first
-- name only). People can change the rating or take the permission back in Settings.
-- The landing section shows the average of ALL ratings and the cards of people who said yes, only while
-- the switch 'app_rating_site' is On. The admin sees every rating and can hide a card, never edit it.
-- Switches: 'app_rating' (pop-up + Settings), 'app_rating_site' (landing section). Both start Off.
-- Tables are private (only "my own row" can be read, for "Download my data"); the app uses the functions.
-- Needs 01, 40, 46 and 63. Run in a new query. Safe to run again.

insert into features (key, update_no, sort) values ('app_rating', 0, 2), ('app_rating_site', 0, 3)
on conflict (key) do nothing;

create table if not exists app_ratings (
  user_id uuid primary key references profiles(id) on delete cascade,
  role text not null check (role in ('coach', 'client')),
  stars int not null check (stars between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  public boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table app_ratings enable row level security;
drop policy if exists "own app rating" on app_ratings;
create policy "own app rating" on app_ratings for select to authenticated using (user_id = auth.uid());

create table if not exists app_rating_asks (
  user_id uuid primary key references profiles(id) on delete cascade,
  closed int not null default 0,
  last_closed_at timestamptz
);
alter table app_rating_asks enable row level security;
drop policy if exists "own app rating asks" on app_rating_asks;
create policy "own app rating asks" on app_rating_asks for select to authenticated using (user_id = auth.uid());

-- my rating and whether the pop-up should open now
create or replace function my_app_rating()
returns table (due boolean, stars int, comment text, public boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  me record;
  r record;
  a record;
  workouts int := 0;
  ready boolean;
begin
  if not is_feature_on('app_rating') then return; end if;
  select p.role, p.created_at into me from profiles p where p.id = auth.uid();
  if me.role is null then return; end if;
  select * into r from app_ratings x where x.user_id = auth.uid();
  select * into a from app_rating_asks x where x.user_id = auth.uid();

  if r.user_id is not null then
    ready := false;
  elsif me.role = 'coach' then
    ready := me.created_at <= now() - interval '7 days';
  else
    select count(*) into workouts
    from workout_logs wl
    join assignments s on s.id = wl.assignment_id
    join clients c on c.id = s.client_row_id
    where c.client_id = auth.uid() and wl.completed and not wl.missed;
    ready := workouts >= 3 or me.created_at <= now() - interval '14 days';
  end if;

  if ready and a.user_id is not null then
    ready := a.closed < 3 and (a.last_closed_at is null or a.last_closed_at <= now() - interval '21 days');
  end if;

  return query select ready, r.stars, r.comment, coalesce(r.public, false);
end $$;
revoke all on function my_app_rating() from public, anon;
grant execute on function my_app_rating() to authenticated;

-- save (new or changed); the website permission is not touched here
create or replace function save_my_app_rating(p_stars int, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
declare
  my_role text;
begin
  if not is_feature_on('app_rating') then raise exception 'Rating is not open yet.'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Pick 1 to 5 plates.'; end if;
  if char_length(coalesce(p_comment, '')) > 1000 then raise exception 'Keep the comment under 1000 characters.'; end if;
  select p.role into my_role from profiles p where p.id = auth.uid();
  if my_role is null then raise exception 'Please log in again.'; end if;
  insert into app_ratings (user_id, role, stars, comment)
  values (auth.uid(), my_role, p_stars, nullif(trim(coalesce(p_comment, '')), ''))
  on conflict (user_id) do update
    set stars = excluded.stars, comment = excluded.comment, role = excluded.role, updated_at = now();
end $$;
revoke all on function save_my_app_rating(int, text) from public, anon;
grant execute on function save_my_app_rating(int, text) to authenticated;

-- yes / no to "may PockFit show it on the website?" (can be changed any time)
create or replace function set_my_app_rating_public(p_public boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update app_ratings set public = coalesce(p_public, false), updated_at = now() where user_id = auth.uid();
  if not found then raise exception 'Rate PockFit first.'; end if;
end $$;
revoke all on function set_my_app_rating_public(boolean) from public, anon;
grant execute on function set_my_app_rating_public(boolean) to authenticated;

-- X on the pop-up = "not now"
create or replace function close_app_rating() returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into app_rating_asks (user_id, closed, last_closed_at) values (auth.uid(), 1, now())
  on conflict (user_id) do update set closed = app_rating_asks.closed + 1, last_closed_at = now();
end $$;
revoke all on function close_app_rating() from public, anon;
grant execute on function close_app_rating() to authenticated;

-- the landing section (anyone): average of all ratings + the cards people allowed. Nothing while the
-- switch 'app_rating_site' is not On. Name = first name only.
create or replace function public_app_ratings()
returns table (average numeric, total int, role text, first_name text, stars int, comment text)
language plpgsql stable security definer set search_path = public as $$
declare
  av numeric;
  n int;
begin
  if not exists (select 1 from features f where f.key = 'app_rating_site' and f.mode = 'on') then return; end if;
  select round(avg(x.stars), 1), count(*)::int into av, n from app_ratings x;
  if n = 0 then return; end if;
  return query
    select av, n, null::text, null::text, null::int, null::text
    union all
    (select av, n, x.role, nullif(split_part(trim(coalesce(p.full_name, '')), ' ', 1), ''), x.stars, x.comment
     from app_ratings x join profiles p on p.id = x.user_id
     where x.public and not x.hidden and x.comment is not null
     order by x.stars desc, x.updated_at desc
     limit 12);
end $$;
revoke all on function public_app_ratings() from public;
grant execute on function public_app_ratings() to anon, authenticated;

-- admin: every rating (the full name, so you know who wrote it), hidden too
create or replace function admin_app_ratings()
returns table (user_id uuid, full_name text, role text, stars int, comment text, public boolean, hidden boolean, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return query
    select x.user_id, p.full_name, x.role, x.stars, x.comment, x.public, x.hidden, x.updated_at
    from app_ratings x left join profiles p on p.id = x.user_id
    order by x.updated_at desc;
end $$;
revoke all on function admin_app_ratings() from public, anon;
grant execute on function admin_app_ratings() to authenticated;

create or replace function admin_set_app_rating_hidden(person uuid, hide boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  update app_ratings set hidden = hide where user_id = person;
  if not found then raise exception 'Rating not found.'; end if;
  insert into admin_log (admin_id, action, target, target_email, target_name, detail)
  select auth.uid(), case when hide then 'hide_app_rating' else 'show_app_rating' end, person, u.email::text, p.full_name, null
  from (select person as id) t left join auth.users u on u.id = t.id left join profiles p on p.id = t.id;
end $$;
revoke all on function admin_set_app_rating_hidden(uuid, boolean) from public, anon;
grant execute on function admin_set_app_rating_hidden(uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
