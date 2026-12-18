-- 118: Program shop, step 1 (docs/PROGRAM_SHOP_PLAN.md): tables + admin "Programs for sale".
-- PockFit's own programs: built in the normal program builder by an author's coach account (Giorgi, friends),
-- then listed here by the admin with price, cover, weeks, risks and nutrition guide. Nobody can buy yet
-- (that is step 4); the switch 'program_shop' stays Off. Run once in Supabase (Coach-app-EU) → SQL Editor.
-- Safe to run again.

insert into features (key, update_no, sort) values ('program_shop', 0, 6)
on conflict (key) do nothing;

-- one row per program in the shop
create table if not exists shop_programs (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references programs(id) on delete restrict,
  author_id uuid not null references profiles(id) on delete restrict,
  title text not null check (char_length(title) between 2 and 60),
  subtitle text not null default '' check (char_length(subtitle) <= 120),
  cover_text text not null default '' check (char_length(cover_text) <= 14),
  cover text not null default 'pri' check (cover in ('pri', 'ok', 'hero', 'water', 'red', 'green')),
  category text not null default 'strength' check (category in ('strength', 'weight_loss', 'home', 'beginner', 'mass')),
  level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'advanced')),
  weeks int not null check (weeks between 1 and 26),
  days_per_week int not null check (days_per_week between 1 and 7),
  checkins int not null default 0 check (checkins between 0 and 10),
  price_tetri int not null default 0 check (price_tetri between 0 and 100000),
  who_for text not null default '' check (char_length(who_for) <= 1000),
  risks text not null default '' check (char_length(risks) <= 1000),
  about text not null default '' check (char_length(about) <= 2000),
  nutrition text not null default '' check (char_length(nutrition) <= 1000),
  status text not null default 'draft' check (status in ('draft', 'live', 'hidden')),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table shop_programs enable row level security;
-- no policies: only the functions below (and later the shop functions) read it

-- purchases and ratings: tables now, used from step 4 / 5
create table if not exists program_purchases (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references profiles(id) on delete cascade,
  shop_id uuid not null references shop_programs(id) on delete restrict,
  price_tetri int not null,
  status text not null default 'pending' check (status in ('pending', 'paid', 'refunded', 'free')),
  flitt_order text,
  assignment_id uuid references assignments(id) on delete set null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  refunded_at timestamptz
);
alter table program_purchases enable row level security;

create table if not exists program_ratings (
  buyer_id uuid not null references profiles(id) on delete cascade,
  shop_id uuid not null references shop_programs(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (buyer_id, shop_id)
);
alter table program_ratings enable row level security;

-- bought programs end on a date (start + weeks)
alter table assignments add column if not exists ends_on date;

-- admin: every shop program with its author and the program's days
create or replace function admin_shop_programs() returns json
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not allowed.'; end if;
  return coalesce((
    select json_agg(json_build_object(
      'id', s.id, 'program_id', s.program_id, 'program_name', p.name, 'author_id', s.author_id,
      'author_name', a.full_name, 'author_email', u.email,
      'days', (select count(*) from program_days d where d.program_id = s.program_id),
      'title', s.title, 'subtitle', s.subtitle, 'cover_text', s.cover_text, 'cover', s.cover,
      'category', s.category, 'level', s.level, 'weeks', s.weeks, 'days_per_week', s.days_per_week,
      'checkins', s.checkins, 'price_tetri', s.price_tetri, 'who_for', s.who_for, 'risks', s.risks,
      'about', s.about, 'nutrition', s.nutrition, 'status', s.status, 'sort', s.sort,
      'sold', (select count(*) from program_purchases b where b.shop_id = s.id and b.status in ('paid', 'free'))
    ) order by s.sort, s.created_at)
    from shop_programs s
    join programs p on p.id = s.program_id
    join profiles a on a.id = s.author_id
    join auth.users u on u.id = s.author_id
  ), '[]'::json);
end $$;
revoke all on function admin_shop_programs() from public, anon;
grant execute on function admin_shop_programs() to authenticated;

-- admin: the programs of one author (a coach account, found by email), to pick the one to sell
create or replace function admin_author_programs(author_email text) returns json
language plpgsql security definer set search_path = public as $$
declare
  au uuid;
begin
  if not is_admin() then raise exception 'Not allowed.'; end if;
  select u.id into au from auth.users u join profiles p on p.id = u.id
  where lower(u.email) = lower(trim(author_email)) and p.role = 'coach';
  if au is null then raise exception 'No coach account with this email.'; end if;
  return json_build_object('author_id', au, 'programs', coalesce((
    select json_agg(json_build_object('id', p.id, 'name', p.name,
      'days', (select count(*) from program_days d where d.program_id = p.id)) order by p.created_at desc)
    from programs p where p.coach_id = au and not p.archived
  ), '[]'::json));
end $$;
revoke all on function admin_author_programs(text) from public, anon;
grant execute on function admin_author_programs(text) to authenticated;

-- admin: add or edit a shop program (id null = new)
create or replace function admin_save_shop_program(
  shop uuid, program uuid, author uuid, p_title text, p_subtitle text, p_cover_text text, p_cover text,
  p_category text, p_level text, p_weeks int, p_days int, p_checkins int, p_price_tetri int,
  p_who_for text, p_risks text, p_about text, p_nutrition text, p_status text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  sid uuid;
begin
  if not is_admin() then raise exception 'Not allowed.'; end if;
  if not exists (select 1 from programs where id = program and coach_id = author) then
    raise exception 'This program does not belong to this author.';
  end if;
  if not exists (select 1 from program_days where program_id = program) then
    raise exception 'This program has no workout days yet.';
  end if;
  if shop is null then
    insert into shop_programs (program_id, author_id, title, subtitle, cover_text, cover, category, level, weeks,
      days_per_week, checkins, price_tetri, who_for, risks, about, nutrition, status)
    values (program, author, trim(p_title), trim(p_subtitle), trim(p_cover_text), p_cover, p_category, p_level, p_weeks,
      p_days, p_checkins, p_price_tetri, trim(p_who_for), trim(p_risks), trim(p_about), trim(p_nutrition), p_status)
    returning id into sid;
  else
    update shop_programs set program_id = program, author_id = author, title = trim(p_title), subtitle = trim(p_subtitle),
      cover_text = trim(p_cover_text), cover = p_cover, category = p_category, level = p_level, weeks = p_weeks,
      days_per_week = p_days, checkins = p_checkins, price_tetri = p_price_tetri, who_for = trim(p_who_for),
      risks = trim(p_risks), about = trim(p_about), nutrition = trim(p_nutrition), status = p_status, updated_at = now()
    where id = shop returning id into sid;
    if sid is null then raise exception 'This program is not in the shop.'; end if;
  end if;
  return sid;
end $$;
revoke all on function admin_save_shop_program(uuid, uuid, uuid, text, text, text, text, text, text, int, int, int, int, text, text, text, text, text) from public, anon;
grant execute on function admin_save_shop_program(uuid, uuid, uuid, text, text, text, text, text, text, int, int, int, int, text, text, text, text, text) to authenticated;
