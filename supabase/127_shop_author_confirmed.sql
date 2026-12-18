-- 127: security tidy-up for 126 (automatic review). Check-ins only go to an author account whose email is
-- confirmed, so nobody can sign up with the author's email (without confirming it) and receive their check-ins.
-- Run once in Supabase (Coach-app-EU) → SQL Editor.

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
    author_id = (select id from auth.users where lower(email) = em and email_confirmed_at is not null limit 1),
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

-- rows saved before: unbind accounts whose email is not confirmed
update shop_programs s set author_id = null
where author_id is not null and not exists (select 1 from auth.users u where u.id = s.author_id and u.email_confirmed_at is not null);
