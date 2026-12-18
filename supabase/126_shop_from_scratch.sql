-- 126: Program shop rework (docs/PROGRAM_SHOP_PLAN.md section 12, mock-up marketing/mockups/shop-full.png).
-- Shop programs are made from scratch by the admin and owned by PockFit (the admin account), built in the same
-- program builder as coaches use. Coaches' programs stay private. The author is typed in: name (shown to trainees)
-- and email (never shown; check-ins go to the account with that email). The cover is a colour or a photo.
-- Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

-- 1. the admin may create programs and exercises (the approved-coach check let only approved coaches)
create or replace function require_approved_coach() returns trigger
language plpgsql as $$
begin
  if auth.uid() is not null and not is_approved_coach() and not is_admin() then
    raise exception 'Your coach account is waiting for approval.';
  end if;
  return new;
end $$;

-- 2. author name + hidden email, photo cover; the author no longer has to be a coach account
alter table shop_programs alter column author_id drop not null;
alter table shop_programs add column if not exists author_name text not null default '';
alter table shop_programs add column if not exists author_email text not null default '';
alter table shop_programs add column if not exists cover_photo text;
do $$ begin
  alter table shop_programs add constraint shop_programs_author_name_len check (char_length(author_name) <= 60);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table shop_programs add constraint shop_programs_author_email_len check (char_length(author_email) <= 200);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table shop_programs add constraint shop_programs_cover_photo_len check (char_length(cover_photo) <= 300);
exception when duplicate_object then null; end $$;
-- rows made with 118 keep their author's name and email
update shop_programs s set author_name = coalesce(p.full_name, ''), author_email = coalesce(u.email, '')
from profiles p, auth.users u
where s.author_id = p.id and u.id = p.id and s.author_name = '' and s.author_email = '';

-- 3. cover photos: a public bucket (anyone can see a cover); only the admin uploads or deletes
insert into storage.buckets (id, name, public) values ('shop-covers', 'shop-covers', true)
on conflict (id) do nothing;
drop policy if exists "admin uploads shop covers" on storage.objects;
create policy "admin uploads shop covers" on storage.objects for insert to authenticated
  with check (bucket_id = 'shop-covers' and is_admin());
drop policy if exists "admin changes shop covers" on storage.objects;
create policy "admin changes shop covers" on storage.objects for update to authenticated
  using (bucket_id = 'shop-covers' and is_admin());
drop policy if exists "admin deletes shop covers" on storage.objects;
create policy "admin deletes shop covers" on storage.objects for delete to authenticated
  using (bucket_id = 'shop-covers' and is_admin());

-- 4. the old "pick an author's coach program" functions go
drop function if exists admin_author_programs(text);
drop function if exists admin_save_shop_program(uuid, uuid, uuid, text, text, text, text, text, text, int, int, int, int, text, text, text, text, text);

-- 5. admin: a new shop program from scratch (an empty program owned by the admin + a draft shop row)
create or replace function admin_new_shop_program(p_title text) returns json
language plpgsql security definer set search_path = public as $$
declare
  pid uuid;
  sid uuid;
  ttl text := left(trim(coalesce(p_title, '')), 60);
begin
  if not is_admin() then raise exception 'Not allowed.'; end if;
  if char_length(ttl) < 2 then raise exception 'Fill in the title.'; end if;
  insert into programs (coach_id, name, is_template) values (auth.uid(), ttl, true) returning id into pid;
  insert into shop_programs (program_id, title, weeks, days_per_week, status)
  values (pid, ttl, 8, 3, 'draft') returning id into sid;
  return json_build_object('id', sid, 'program_id', pid);
end $$;
revoke all on function admin_new_shop_program(text) from public, anon;
grant execute on function admin_new_shop_program(text) to authenticated;

-- 6. admin: save a shop program's page details (the workouts are saved by the builder)
create or replace function admin_save_shop(
  shop uuid, p_author_name text, p_author_email text, p_cover_photo text, p_title text, p_subtitle text,
  p_cover_text text, p_cover text, p_category text, p_level text, p_weeks int, p_days int, p_checkins int,
  p_price_tetri int, p_who_for text, p_risks text, p_about text, p_nutrition text, p_status text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  pid uuid;
  em text := lower(trim(coalesce(p_author_email, '')));
begin
  if not is_admin() then raise exception 'Not allowed.'; end if;
  select program_id into pid from shop_programs where id = shop;
  if pid is null then raise exception 'This program is not in the shop.'; end if;
  if p_checkins > 0 and em = '' then raise exception 'Check-ins need the author email.'; end if;
  if p_status = 'live' and not exists (
    select 1 from program_days d where d.program_id = pid
      and exists (select 1 from program_exercises e where e.day_id = d.id and not e.hidden)
  ) then
    raise exception 'Add the workouts first (Create the workouts).';
  end if;
  update shop_programs set
    author_name = trim(coalesce(p_author_name, '')), author_email = em,
    -- the account the check-ins go to (none yet = check-ins wait until that email has an account)
    author_id = (select id from auth.users where lower(email) = em limit 1),
    cover_photo = nullif(trim(coalesce(p_cover_photo, '')), ''),
    title = trim(p_title), subtitle = trim(p_subtitle), cover_text = trim(p_cover_text), cover = p_cover,
    category = p_category, level = p_level, weeks = p_weeks, days_per_week = p_days, checkins = p_checkins,
    price_tetri = p_price_tetri, who_for = trim(p_who_for), risks = trim(p_risks), about = trim(p_about),
    nutrition = trim(p_nutrition), status = p_status, updated_at = now()
  where id = shop;
  update programs set name = left(trim(p_title), 60) where id = pid;
end $$;
revoke all on function admin_save_shop(uuid, text, text, text, text, text, text, text, text, text, int, int, int, int, text, text, text, text, text) from public, anon;
grant execute on function admin_save_shop(uuid, text, text, text, text, text, text, text, text, text, int, int, int, int, text, text, text, text, text) to authenticated;

-- 7. admin list (with the hidden email, which only the admin sees)
create or replace function admin_shop_programs() returns json
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not allowed.'; end if;
  return coalesce((
    select json_agg(json_build_object(
      'id', s.id, 'program_id', s.program_id,
      'author_name', s.author_name, 'author_email', s.author_email, 'has_account', s.author_id is not null,
      'days', (select count(*) from program_days d where d.program_id = s.program_id and not d.rest),
      'exercises', (select count(*) from program_exercises e join program_days d on d.id = e.day_id
        where d.program_id = s.program_id and not e.hidden),
      'title', s.title, 'subtitle', s.subtitle, 'cover_text', s.cover_text, 'cover', s.cover, 'cover_photo', s.cover_photo,
      'category', s.category, 'level', s.level, 'weeks', s.weeks, 'days_per_week', s.days_per_week,
      'checkins', s.checkins, 'price_tetri', s.price_tetri, 'who_for', s.who_for, 'risks', s.risks,
      'about', s.about, 'nutrition', s.nutrition, 'status', s.status, 'sort', s.sort,
      'mine', exists (select 1 from programs p where p.id = s.program_id and p.coach_id = auth.uid()),
      'sold', (select count(*) from program_purchases b where b.shop_id = s.id and b.status in ('paid', 'free'))
    ) order by s.sort, s.created_at)
    from shop_programs s
  ), '[]'::json);
end $$;
revoke all on function admin_shop_programs() from public, anon;
grant execute on function admin_shop_programs() to authenticated;

-- 8. trainee list and page: the typed author name (never the email), photo covers
create or replace function program_shop_list() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not can_use_shop() then return '[]'::json; end if;
  return coalesce((
    select json_agg(json_build_object(
      'id', s.id, 'title', s.title, 'subtitle', s.subtitle, 'cover', s.cover, 'cover_text', s.cover_text,
      'cover_photo', s.cover_photo,
      'category', s.category, 'level', s.level, 'weeks', s.weeks, 'days_per_week', s.days_per_week,
      'checkins', s.checkins, 'price_tetri', s.price_tetri, 'author_name', nullif(s.author_name, ''),
      'rating', program_shop_rating(s.id)
    ) order by s.sort, s.created_at)
    from shop_programs s
    where s.status = 'live'
  ), '[]'::json);
end $$;
revoke all on function program_shop_list() from public, anon;
grant execute on function program_shop_list() to authenticated;

create or replace function program_shop_page(shop uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  r json;
begin
  if not can_use_shop() then return null; end if;
  select json_build_object(
    'id', s.id, 'title', s.title, 'subtitle', s.subtitle, 'cover', s.cover, 'cover_text', s.cover_text,
    'cover_photo', s.cover_photo,
    'category', s.category, 'level', s.level, 'weeks', s.weeks, 'days_per_week', s.days_per_week,
    'checkins', s.checkins, 'price_tetri', s.price_tetri, 'who_for', s.who_for, 'risks', s.risks,
    'about', s.about, 'nutrition', s.nutrition, 'author_name', nullif(s.author_name, ''), 'author_photo', a.avatar_path,
    'rating', program_shop_rating(s.id),
    'days', coalesce((select json_agg(json_build_object('name', d.name, 'rest', d.rest, 'week', d.week,
        'exercises', (select count(*) from program_exercises e where e.day_id = d.id and not e.hidden)) order by d.day_number)
      from program_days d where d.program_id = s.program_id), '[]'::json),
    'reviews', coalesce((select json_agg(json_build_object('stars', pr.stars, 'comment', pr.comment,
        'name', split_part(trim(coalesce(b.full_name, '')), ' ', 1)
          || coalesce(' ' || nullif(left(split_part(trim(coalesce(b.full_name, '')), ' ', 2), 1), '') || '.', ''))
        order by pr.updated_at desc)
      from program_ratings pr join profiles b on b.id = pr.buyer_id
      where pr.shop_id = s.id and pr.approved and pr.comment is not null), '[]'::json)
  ) into r
  from shop_programs s left join profiles a on a.id = s.author_id
  where s.id = shop and s.status = 'live';
  return r;
end $$;
revoke all on function program_shop_page(uuid) from public, anon;
grant execute on function program_shop_page(uuid) to authenticated;

notify pgrst, 'reload schema';
