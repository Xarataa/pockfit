-- 79: Find a coach filters (Giorgi, 2026-11-10; mockup https://claude.ai/artifact/QaoamXNHRQP3maSfLwSJPB).
--  * coach_listings.price_from: "From __ GEL per month" as a number, for the price filter and "Lowest price"
--    (the free-text price note stays, e.g. "or 15 GEL a session").
--  * coach_listings.gender: 'woman' / 'man' / empty (optional), for the "Coach: woman / man" filter.
--  * market_coaches() also returns them, plus when the coach joined OneCoach (for "Newest").
-- Needs 72, 73 and 78. Run in a new query. Safe to run again.

alter table coach_listings add column if not exists price_from int;
alter table coach_listings drop constraint if exists coach_listings_price_from_check;
alter table coach_listings add constraint coach_listings_price_from_check check (price_from is null or price_from between 1 and 10000);
alter table coach_listings add column if not exists gender text;
alter table coach_listings drop constraint if exists coach_listings_gender_check;
alter table coach_listings add constraint coach_listings_gender_check check (gender is null or gender in ('woman', 'man'));

drop function if exists market_coaches();
create function market_coaches()
returns table (coach_id uuid, full_name text, headline text, avatar_path text, city text, mode text,
               specialties text[], languages text[], price text, rating numeric, reviews int, results int,
               price_from int, gender text, joined timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not can_browse_market() then return; end if;
  return query
    with rv as (
      select r.coach_id, count(*)::int as n, round(avg(r.stars), 1) as avg
      from coach_reviews r where not r.hidden group by r.coach_id
    )
    select l.coach_id, p.full_name, p.headline, p.avatar_path, l.city, l.mode, l.specialties, l.languages, l.price,
      case when coalesce(rv.n, 0) >= 3 then rv.avg end,
      case when coalesce(rv.n, 0) >= 3 then rv.n else 0 end,
      (select count(*)::int from coach_results x where x.coach_id = l.coach_id and not x.hidden),
      l.price_from, l.gender, u.created_at
    from coach_listings l
    join profiles p on p.id = l.coach_id
    left join auth.users u on u.id = l.coach_id
    left join rv on rv.coach_id = l.coach_id
    where market_visible(l.coach_id)
    order by (coalesce(rv.n, 0) >= 3) desc, rv.avg desc nulls last, u.last_sign_in_at desc nulls last;
end $$;
revoke all on function market_coaches() from public, anon;
grant execute on function market_coaches() to authenticated;

-- the coach page shows the "from" price too
create or replace function market_coach(coach uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not can_browse_market() or not market_visible(coach) then return null; end if;
  return jsonb_build_object(
    'coach', (select jsonb_build_object('coach_id', p.id, 'full_name', p.full_name, 'headline', p.headline, 'bio', p.bio,
                                        'certificates', p.certificates, 'avatar_path', p.avatar_path,
                                        'city', l.city, 'mode', l.mode, 'specialties', l.specialties, 'languages', l.languages,
                                        'price', l.price, 'price_from', l.price_from, 'link', l.link)
              from profiles p join coach_listings l on l.coach_id = p.id where p.id = coach),
    'results', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'before_path', r.before_path, 'after_path', r.after_path,
                                                             'caption', r.caption, 'client_name', r.client_name, 'hidden', false,
                                                             'created_at', r.created_at) order by r.created_at desc)
                         from coach_results r where r.coach_id = coach and not r.hidden), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(to_jsonb(x)) from reviews_of(coach, 3) x), '[]'::jsonb)
  );
end $$;

notify pgrst, 'reload schema';
