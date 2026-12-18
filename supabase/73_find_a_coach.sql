-- 73: coach marketplace, part 2 (Update 3, switch 'marketplace'): "Find a coach" for clients.
--  * market_coaches(): every listed coach (approved, not blocked, with a photo, "Show me" on, the switch on
--    for that coach), best rated first (rating counts from 3 reviews), then the most recently active.
--  * market_coach(id): one coach's page: profile, listing (no phone), before & afters, reviews (from 3).
-- Only clients WITHOUT a coach can use them (Giorgi: a client with a coach doesn't browse other coaches),
-- and only while the switch is on for them. Needs 43, 69 and 72. Run in a new query. Safe to run again.

create or replace function can_browse_market() returns boolean
language sql stable security definer set search_path = public as $$
  select is_feature_on('marketplace')
    and exists (select 1 from profiles where id = auth.uid() and role = 'client')
    and not exists (select 1 from clients where client_id = auth.uid() and status in ('active', 'paused'));
$$;
revoke all on function can_browse_market() from public, anon;
grant execute on function can_browse_market() to authenticated;

-- a coach that may show in Find a coach
create or replace function market_visible(coach uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from coach_listings l join profiles p on p.id = l.coach_id
    where l.coach_id = coach and l.listed and p.role = 'coach' and coalesce(p.coach_status, 'approved') = 'approved'
      and not coalesce(p.blocked, false) and p.avatar_path is not null and feature_on_for('marketplace', coach));
$$;
revoke all on function market_visible(uuid) from public, anon, authenticated;

create or replace function market_coaches()
returns table (coach_id uuid, full_name text, headline text, avatar_path text, city text, mode text,
               specialties text[], languages text[], price text, rating numeric, reviews int, results int)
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
      (select count(*)::int from coach_results x where x.coach_id = l.coach_id and not x.hidden)
    from coach_listings l
    join profiles p on p.id = l.coach_id
    left join auth.users u on u.id = l.coach_id
    left join rv on rv.coach_id = l.coach_id
    where market_visible(l.coach_id)
    order by (coalesce(rv.n, 0) >= 3) desc, rv.avg desc nulls last, u.last_sign_in_at desc nulls last;
end $$;
revoke all on function market_coaches() from public, anon;
grant execute on function market_coaches() to authenticated;

create or replace function market_coach(coach uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not can_browse_market() or not market_visible(coach) then return null; end if;
  return jsonb_build_object(
    'coach', (select jsonb_build_object('coach_id', p.id, 'full_name', p.full_name, 'headline', p.headline, 'bio', p.bio,
                                        'certificates', p.certificates, 'avatar_path', p.avatar_path,
                                        'city', l.city, 'mode', l.mode, 'specialties', l.specialties, 'languages', l.languages,
                                        'price', l.price, 'link', l.link)
              from profiles p join coach_listings l on l.coach_id = p.id where p.id = coach),
    'results', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'before_path', r.before_path, 'after_path', r.after_path,
                                                             'caption', r.caption, 'client_name', r.client_name, 'hidden', false,
                                                             'created_at', r.created_at) order by r.created_at desc)
                         from coach_results r where r.coach_id = coach and not r.hidden), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(to_jsonb(x)) from reviews_of(coach, 3) x), '[]'::jsonb)
  );
end $$;
revoke all on function market_coach(uuid) from public, anon;
grant execute on function market_coach(uuid) to authenticated;

notify pgrst, 'reload schema';
