-- 119: Program shop, step 2 (docs/PROGRAM_SHOP_PLAN.md): the shop list and the program page for trainees
-- without a coach. Only programs with status 'live'; only when the 'program_shop' switch is on for the person
-- (Admin → Updates → "Program shop" → chosen accounts = the demo accounts while testing).
-- (Names start with program_ because shop_list is already the Plates shop.) Nobody can buy yet (step 3-4). Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

-- may this person use the shop: switch on for them, a trainee, and no active or paused coach
create or replace function can_use_shop() returns boolean
language sql stable security definer set search_path = public as $$
  select is_feature_on('program_shop')
    and exists (select 1 from profiles where id = auth.uid() and role = 'client')
    and not exists (select 1 from clients where client_id = auth.uid() and status in ('active', 'paused'));
$$;
revoke all on function can_use_shop() from public, anon;
grant execute on function can_use_shop() to authenticated;

-- average stars, shown only from 3 ratings up
create or replace function program_shop_rating(shop uuid) returns json
language sql stable security definer set search_path = public as $$
  select case when count(*) >= 3 then json_build_object('avg', round(avg(stars)::numeric, 1), 'count', count(*)) else null end
  from program_ratings where shop_id = shop;
$$;
revoke all on function program_shop_rating(uuid) from public, anon, authenticated;

-- the list
create or replace function program_shop_list() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not can_use_shop() then return '[]'::json; end if;
  return coalesce((
    select json_agg(json_build_object(
      'id', s.id, 'title', s.title, 'subtitle', s.subtitle, 'cover', s.cover, 'cover_text', s.cover_text,
      'category', s.category, 'level', s.level, 'weeks', s.weeks, 'days_per_week', s.days_per_week,
      'checkins', s.checkins, 'price_tetri', s.price_tetri, 'author_name', a.full_name,
      'rating', program_shop_rating(s.id)
    ) order by s.sort, s.created_at)
    from shop_programs s join profiles a on a.id = s.author_id
    where s.status = 'live'
  ), '[]'::json);
end $$;
revoke all on function program_shop_list() from public, anon;
grant execute on function program_shop_list() to authenticated;

-- one program's page: details, the workout days (names and how many exercises, not the exercises themselves),
-- and approved reviews (first name + first letter of the last name)
create or replace function program_shop_page(shop uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  r json;
begin
  if not can_use_shop() then return null; end if;
  select json_build_object(
    'id', s.id, 'title', s.title, 'subtitle', s.subtitle, 'cover', s.cover, 'cover_text', s.cover_text,
    'category', s.category, 'level', s.level, 'weeks', s.weeks, 'days_per_week', s.days_per_week,
    'checkins', s.checkins, 'price_tetri', s.price_tetri, 'who_for', s.who_for, 'risks', s.risks,
    'about', s.about, 'nutrition', s.nutrition, 'author_name', a.full_name, 'author_photo', a.avatar_path,
    'rating', program_shop_rating(s.id),
    'days', coalesce((select json_agg(json_build_object('name', d.name,
        'exercises', (select count(*) from program_exercises e where e.day_id = d.id)) order by d.day_number)
      from program_days d where d.program_id = s.program_id), '[]'::json),
    'reviews', coalesce((select json_agg(json_build_object('stars', pr.stars, 'comment', pr.comment,
        'name', split_part(trim(coalesce(b.full_name, '')), ' ', 1)
          || coalesce(' ' || nullif(left(split_part(trim(coalesce(b.full_name, '')), ' ', 2), 1), '') || '.', ''))
        order by pr.updated_at desc)
      from program_ratings pr join profiles b on b.id = pr.buyer_id
      where pr.shop_id = s.id and pr.approved and pr.comment is not null), '[]'::json)
  ) into r
  from shop_programs s join profiles a on a.id = s.author_id
  where s.id = shop and s.status = 'live';
  return r;
end $$;
revoke all on function program_shop_page(uuid) from public, anon;
grant execute on function program_shop_page(uuid) to authenticated;
