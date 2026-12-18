-- 135: Program shop: plates rating + "My programs" (mock-up marketing/mockups/shop-rating-my-programs.png).
-- 1-5 plates + an optional comment, only from people who started the program; one per person per program,
-- changeable. Asked on Today at ~25% of the program (once) and on the "Program finished" screen. The average
-- shows from 3 ratings (119); a comment shows on the program page only after the admin's OK.
-- "My programs": every program I started or bought (newest purchase per program), without prices in the app.
-- Needs 118-134. Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

-- 1. columns
alter table program_ratings add column if not exists reviewed_at timestamptz;     -- admin looked at the comment
alter table program_purchases add column if not exists rate_asked_at timestamptz; -- the Today card was answered or closed

-- 2. may I rate this program? (I started it at least once)
create or replace function can_rate_program(shop uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from program_purchases b
    where b.buyer_id = auth.uid() and b.shop_id = shop and b.assignment_id is not null and b.status in ('paid', 'free')
  );
$$;
revoke all on function can_rate_program(uuid) from public, anon, authenticated;

-- 3. save my rating (a changed comment waits for the admin again)
create or replace function rate_program(shop uuid, p_stars int, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
declare
  c text := nullif(trim(coalesce(p_comment, '')), '');
begin
  if not can_rate_program(shop) then raise exception 'Only people who started this program can rate it.'; end if;
  if p_stars is null or p_stars < 1 or p_stars > 5 then raise exception 'Pick 1 to 5 plates.'; end if;
  if char_length(c) > 1000 then raise exception 'The comment is too long.'; end if;
  insert into program_ratings (buyer_id, shop_id, stars, comment, approved)
  values (auth.uid(), shop, p_stars, c, false)
  on conflict (buyer_id, shop_id) do update
    set stars = excluded.stars,
        comment = excluded.comment,
        updated_at = now(),
        approved = case when program_ratings.comment is not distinct from excluded.comment then program_ratings.approved else false end,
        reviewed_at = case when program_ratings.comment is not distinct from excluded.comment then program_ratings.reviewed_at else null end;
  -- rated = the Today card is done too
  update program_purchases set rate_asked_at = coalesce(rate_asked_at, now())
  where buyer_id = auth.uid() and shop_id = shop;
end $$;
revoke all on function rate_program(uuid, int, text) from public, anon;
grant execute on function rate_program(uuid, int, text) to authenticated;

-- 4. my rating of one program: { can_rate, stars, comment, waiting (the comment waits for the admin) }
create or replace function my_program_rating(shop uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('can_rate', can_rate_program(shop), 'stars', r.stars, 'comment', r.comment, 'waiting', r.comment is not null and r.reviewed_at is null)
  from (select 1) one
  left join program_ratings r on r.buyer_id = auth.uid() and r.shop_id = shop;
$$;
revoke all on function my_program_rating(uuid) from public, anon;
grant execute on function my_program_rating(uuid) to authenticated;

-- 5. the Today card: my running program, about a quarter done, not rated, not asked yet → { shop_id, title, done }
create or replace function program_rate_ask() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  td date := (now() at time zone 'Asia/Tbilisi')::date;
  r record;
  need int;
  done int;
begin
  select a.id as asg_id, a.program_id, b.shop_id, s.title, s.weeks
  into r
  from clients c
  join assignments a on a.client_row_id = c.id and a.shop_purchase_id is not null
  join program_purchases b on b.id = a.shop_purchase_id and b.buyer_id = auth.uid()
  join shop_programs s on s.id = b.shop_id
  where c.client_id = auth.uid() and c.coach_id is null
    and b.stopped_at is null and b.rate_asked_at is null and a.start_date <= td
    and (a.ended_on is null or a.ended_on > td)
    and not exists (select 1 from program_ratings pr where pr.buyer_id = auth.uid() and pr.shop_id = b.shop_id)
  order by b.created_at desc
  limit 1;
  if r.asg_id is null then return null; end if;
  need := greatest(1, coalesce(shop_workouts_needed(r.program_id, r.weeks), 1));
  done := shop_workouts_done(r.asg_id);
  -- a quarter done, at least 2 workouts, not the last one yet (the finished screen asks then)
  if done < greatest(2, ceil(need * 0.25)::int) or done >= need then return null; end if;
  return json_build_object('shop_id', r.shop_id, 'title', r.title, 'done', done, 'needed', need);
end $$;
revoke all on function program_rate_ask() from public, anon;
grant execute on function program_rate_ask() to authenticated;

-- ✕ on the Today card
create or replace function dismiss_rate_ask(shop uuid) returns void
language sql security definer set search_path = public as $$
  update program_purchases set rate_asked_at = coalesce(rate_asked_at, now())
  where buyer_id = auth.uid() and shop_id = shop;
$$;
revoke all on function dismiss_rate_ask(uuid) from public, anon;
grant execute on function dismiss_rate_ask(uuid) to authenticated;

-- 6. My programs: the newest purchase of each program I started or bought
-- state: running / upcoming / bought (paid, not started) / finished / stopped
create or replace function my_programs() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  td date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  return coalesce((
    select json_agg(y.j order by y.ord, y.at desc)
    from (
      select json_build_object(
          'purchase_id', b.id, 'shop_id', s.id, 'title', s.title, 'cover', s.cover, 'cover_text', s.cover_text,
          'cover_photo', s.cover_photo, 'weeks', s.weeks, 'price_tetri', s.price_tetri, 'live', s.status = 'live',
          'state', st.state, 'start_date', a.start_date, 'ended_on', a.ended_on, 'stopped_at', b.stopped_at,
          'done', least(w.done, w.need), 'needed', w.need,
          'week', least(s.weeks, greatest(1, (least(w.done, w.need - 1) * s.weeks) / w.need + 1)),
          'my_stars', pr.stars
        ) as j,
        case st.state when 'running' then 1 when 'upcoming' then 2 when 'bought' then 3 when 'finished' then 4 else 5 end as ord,
        coalesce(b.stopped_at, a.ended_on::timestamptz, b.paid_at, b.created_at) as at
      from (
        select distinct on (b0.shop_id) b0.*
        from program_purchases b0
        where b0.buyer_id = auth.uid()
          and ((b0.status = 'paid') or (b0.status = 'free' and b0.assignment_id is not null))
        order by b0.shop_id, b0.created_at desc
      ) b
      join shop_programs s on s.id = b.shop_id
      left join assignments a on a.id = b.assignment_id
      left join program_ratings pr on pr.buyer_id = auth.uid() and pr.shop_id = s.id
      cross join lateral (
        select greatest(1, coalesce(shop_workouts_needed(a.program_id, s.weeks), 1)) as need,
               case when a.id is null then 0 else shop_workouts_done(a.id) end as done
      ) w
      cross join lateral (
        select case
          when a.id is null then 'bought'
          when b.stopped_at is not null then 'stopped'
          when (a.ended_on is not null and a.ended_on <= td) or w.done >= w.need then 'finished'
          when a.start_date > td then 'upcoming'
          else 'running' end as state
      ) st
    ) y
  ), '[]'::json);
end $$;
revoke all on function my_programs() from public, anon;
grant execute on function my_programs() to authenticated;

-- 7. admin: comments waiting + every program's average
create or replace function admin_program_reviews() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  return json_build_object(
    'waiting', coalesce((
      select json_agg(json_build_object('buyer_id', r.buyer_id, 'shop_id', r.shop_id, 'title', s.title,
          'name', split_part(trim(coalesce(p.full_name, '')), ' ', 1), 'stars', r.stars, 'comment', r.comment,
          'at', r.updated_at) order by r.updated_at)
      from program_ratings r join shop_programs s on s.id = r.shop_id left join profiles p on p.id = r.buyer_id
      where r.comment is not null and r.reviewed_at is null), '[]'::json),
    'shown', coalesce((
      select json_agg(json_build_object('buyer_id', r.buyer_id, 'shop_id', r.shop_id, 'title', s.title,
          'name', split_part(trim(coalesce(p.full_name, '')), ' ', 1), 'stars', r.stars, 'comment', r.comment,
          'approved', r.approved, 'at', r.updated_at) order by r.updated_at desc)
      from program_ratings r join shop_programs s on s.id = r.shop_id left join profiles p on p.id = r.buyer_id
      where r.comment is not null and r.reviewed_at is not null), '[]'::json),
    'programs', coalesce((
      select json_agg(json_build_object('title', g.title, 'avg', g.avg, 'count', g.n) order by g.n desc)
      from (
        select s.title, round(avg(r.stars)::numeric, 1) as avg, count(*) as n
        from program_ratings r join shop_programs s on s.id = r.shop_id
        group by s.id, s.title
      ) g), '[]'::json)
  );
end $$;
revoke all on function admin_program_reviews() from public, anon;
grant execute on function admin_program_reviews() to authenticated;

-- Show / Hide a comment (the admin never edits it)
create or replace function admin_review_program_rating(p_buyer uuid, p_shop uuid, p_show boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.'; end if;
  update program_ratings set approved = p_show, reviewed_at = now() where buyer_id = p_buyer and shop_id = p_shop;
  if not found then raise exception 'Rating not found.'; end if;
  insert into admin_log (admin_id, action, target, target_email, target_name, detail)
  select auth.uid(), case when p_show then 'show_program_review' else 'hide_program_review' end, p_buyer, u.email::text, p.full_name,
    (select title from shop_programs where id = p_shop)
  from (select p_buyer as id) t left join auth.users u on u.id = t.id left join profiles p on p.id = t.id;
end $$;
revoke all on function admin_review_program_rating(uuid, uuid, boolean) from public, anon;
grant execute on function admin_review_program_rating(uuid, uuid, boolean) to authenticated;

notify pgrst, 'reload schema';
