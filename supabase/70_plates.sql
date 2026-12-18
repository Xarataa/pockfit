-- 70: Plates + Shop (Update 2, switch 'plates', replaces the 'skins' switch).
-- Clients earn Plates for streaks and buy skins with them; coaches don't earn (they get every skin free).
--  * Food: a day with 2+ different meals logged. From day 4 of a streak, every day = 1 Plate.
--  * Workouts: a finished workout (not missed). Up to 3 rest days in a row keep the streak; a missed
--    workout or a 4th rest day breaks it. From the 4th workout in a row, every workout day = 1 Plate.
--  * Water: every day the water goal is reached = 1 Plate (from day 1).
--  * Bonuses: 7-day streak +3 and 30-day streak +10 (each kind), perfect week (Mon-Sun: food + water
--    every day, no missed workout) +5, workout milestones 10th +5, 25th +10, 50th +15, 100th +25,
--    "Great work" from the coach +1 (max 2 a week per client).
-- award_plates() runs every night at 00:30 Georgian time for the day before (pg_cron). Earned Plates are
-- never taken back. Everyone starts from 0: only days after the switch turns on count.
-- Shop: shop_items (skins; partner deals later), buy_item(), set_my_skin().
-- Needs 34 (pg_cron), 50, 63 and 67. Run in a new query. Safe to run again.

-- 1. the switch: 'plates' instead of 'skins'
insert into features (key, update_no, sort) values ('plates', 2, 2) on conflict (key) do nothing;
delete from features where key = 'skins';

-- 2. tables (private: no policies, the app uses the functions below)
create table if not exists plates_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  amount int not null check (amount <> 0),
  reason text not null,
  note text,
  day date not null,
  created_at timestamptz not null default now()
);
-- each earning once per day (buying and "Great work" can happen more often)
create unique index if not exists plates_ledger_once on plates_ledger (user_id, reason, day)
  where reason not in ('buy', 'great_work');
create index if not exists plates_ledger_user on plates_ledger (user_id, created_at desc);
alter table plates_ledger enable row level security;

create table if not exists plates_state (
  user_id uuid primary key references profiles(id) on delete cascade,
  started_on date not null,
  done_through date not null,
  food_len int not null default 0, food_last date,
  water_len int not null default 0, water_last date,
  wk_len int not null default 0, wk_last date,
  wk_total int not null default 0
);
alter table plates_state enable row level security;

create table if not exists shop_items (
  key text primary key,
  kind text not null check (kind in ('skin', 'deal')),
  name text not null,
  price int not null check (price >= 0),
  sort int not null default 0,
  active boolean not null default true
);
alter table shop_items enable row level security;
-- a skin goes on sale (active) once its look is built in the app
insert into shop_items (key, kind, name, price, sort, active) values
  ('skin_bold_sticker', 'skin', 'Bold sticker', 150, 1, false),
  ('skin_retro_gym', 'skin', 'Retro gym', 200, 2, false)
on conflict (key) do nothing;

create table if not exists owned_items (
  user_id uuid not null references profiles(id) on delete cascade,
  item_key text not null references shop_items(key) on delete cascade,
  bought_at timestamptz not null default now(),
  primary key (user_id, item_key)
);
alter table owned_items enable row level security;

-- the skin in use (null = the normal look); everyone can read their own profile already
alter table profiles add column if not exists ui_skin text;

-- 3. the nightly count
create or replace function plates_give(u uuid, amt int, why text, txt text, d date) returns void
language sql security definer set search_path = public as $$
  insert into plates_ledger (user_id, amount, reason, note, day) values (u, amt, why, txt, d)
  on conflict do nothing;
$$;
revoke all on function plates_give(uuid, int, text, text, date) from public, anon, authenticated;

-- a day with 2+ different meals logged
create or replace function plates_food_ok(rows uuid[], d date) returns boolean
language sql stable security definer set search_path = public as $$
  select count(distinct f.meal) >= 2 from food_logs f where f.client_row_id = any(rows) and f.logged_on = d;
$$;
revoke all on function plates_food_ok(uuid[], date) from public, anon, authenticated;

-- the water goal reached that day
create or replace function plates_water_ok(rows uuid[], goal int, d date) returns boolean
language sql stable security definer set search_path = public as $$
  select goal is not null and coalesce((select sum(w.ml) from water_logs w where w.client_row_id = any(rows) and w.logged_on = d), 0) >= goal;
$$;
revoke all on function plates_water_ok(uuid[], int, date) from public, anon, authenticated;

-- one client, one day
create or replace function plates_day(u uuid, d date) returns void
language plpgsql security definer set search_path = public as $$
declare
  s plates_state;
  rows uuid[];
  goal int;
  done boolean;
  missed boolean;
  m int;
begin
  select * into s from plates_state where user_id = u for update;
  -- each day is counted once
  if s.user_id is null or d <= s.done_through then return; end if;
  select array_agg(c.id) into rows from clients c where c.client_id = u;
  select nt.water_ml into goal from clients c join nutrition_targets nt on nt.client_row_id = c.id
    where c.client_id = u and c.status in ('active', 'paused', 'solo') order by c.created_at desc limit 1;

  -- food
  if plates_food_ok(rows, d) then
    s.food_len := case when s.food_last = d - 1 then s.food_len + 1 else 1 end;
    s.food_last := d;
    if s.food_len >= 4 then perform plates_give(u, 1, 'food', 'Food streak · day ' || s.food_len, d); end if;
    if s.food_len = 7 then perform plates_give(u, 3, 'food_7', '7-day food streak', d); end if;
    if s.food_len = 30 then perform plates_give(u, 10, 'food_30', '30-day food streak', d); end if;
  else
    s.food_len := 0;
  end if;

  -- water
  if plates_water_ok(rows, goal, d) then
    s.water_len := case when s.water_last = d - 1 then s.water_len + 1 else 1 end;
    s.water_last := d;
    perform plates_give(u, 1, 'water', 'Water goal', d);
    if s.water_len = 7 then perform plates_give(u, 3, 'water_7', '7-day water streak', d); end if;
    if s.water_len = 30 then perform plates_give(u, 10, 'water_30', '30-day water streak', d); end if;
  else
    s.water_len := 0;
  end if;

  -- workouts (a missed one is a finished log with missed = true, SQL 50)
  select coalesce(bool_or(not wl.missed), false), coalesce(bool_or(wl.missed), false) into done, missed
  from workout_logs wl join assignments a on a.id = wl.assignment_id
  where a.client_row_id = any(rows) and wl.performed_on = d and wl.completed;
  if missed then
    s.wk_len := 0;
    s.wk_last := null;
  end if;
  if done then
    s.wk_len := case when s.wk_last is not null and d - s.wk_last <= 4 then s.wk_len + 1 else 1 end;
    s.wk_last := d;
    s.wk_total := s.wk_total + 1;
    if s.wk_len >= 4 then perform plates_give(u, 1, 'workout', 'Workout streak · ' || s.wk_len || ' in a row', d); end if;
    if s.wk_len = 7 then perform plates_give(u, 3, 'workout_7', '7 workouts in a row', d); end if;
    if s.wk_len = 30 then perform plates_give(u, 10, 'workout_30', '30 workouts in a row', d); end if;
    m := s.wk_total;
    if m in (10, 25, 50, 100) then
      perform plates_give(u, case m when 10 then 5 when 25 then 10 when 50 then 15 else 25 end,
                          'milestone_' || m, m || 'th workout', d);
    end if;
  elsif s.wk_last is not null and d - s.wk_last >= 4 then
    -- a 4th rest day in a row
    s.wk_len := 0;
    s.wk_last := null;
  end if;

  -- perfect week: on Sunday, the whole Monday-Sunday counted, food + water every day, no missed workout
  if extract(isodow from d) = 7 and s.started_on <= d - 6
     and (select bool_and(plates_food_ok(rows, x::date) and plates_water_ok(rows, goal, x::date))
          from generate_series(d - 6, d, interval '1 day') x)
     and not exists (select 1 from workout_logs wl join assignments a on a.id = wl.assignment_id
                     where a.client_row_id = any(rows) and wl.performed_on between d - 6 and d and wl.completed and wl.missed)
  then
    perform plates_give(u, 5, 'perfect_week', 'Perfect week', d);
  end if;

  s.done_through := d;
  update plates_state set food_len = s.food_len, food_last = s.food_last, water_len = s.water_len, water_last = s.water_last,
    wk_len = s.wk_len, wk_last = s.wk_last, wk_total = s.wk_total, done_through = s.done_through
  where user_id = u;
end $$;
revoke all on function plates_day(uuid, date) from public, anon, authenticated;

-- every client with the switch on, the days not counted yet (at most the last 3, after a pause)
create or replace function award_plates() returns int
language plpgsql security definer set search_path = public as $$
declare
  yday date := (now() at time zone 'Asia/Tbilisi')::date - 1;
  u uuid;
  dt date;
  d date;
  n int := 0;
begin
  for u in
    select distinct c.client_id from clients c join profiles p on p.id = c.client_id
    where c.client_id is not null and c.status in ('active', 'paused', 'solo') and p.role = 'client'
      and feature_on_for('plates', c.client_id)
  loop
    -- a new client starts counting from yesterday
    insert into plates_state (user_id, started_on, done_through) values (u, yday, yday - 1) on conflict do nothing;
    select greatest(done_through + 1, yday - 2) into dt from plates_state where user_id = u;
    d := dt;
    while d <= yday loop
      perform plates_day(u, d);
      d := d + 1;
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke all on function award_plates() from public, anon, authenticated;
grant execute on function award_plates() to service_role;

select cron.unschedule('award-plates') where exists (select 1 from cron.job where jobname = 'award-plates');
select cron.schedule('award-plates', '30 20 * * *', $job$ select award_plates() $job$);

-- 4. client
-- balance + streaks (counted through last night) + how today is going (for "+1 tonight")
drop function if exists plates_summary(uuid);
create function plates_summary(u uuid)
returns table (balance int, food_len int, water_len int, wk_len int, wk_total int, counted_through date, great_week int,
               food_today boolean, water_today boolean, wk_today boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Tbilisi')::date;
  rows uuid[];
  goal int;
begin
  select array_agg(c.id) into rows from clients c where c.client_id = u;
  select nt.water_ml into goal from clients c join nutrition_targets nt on nt.client_row_id = c.id
    where c.client_id = u and c.status in ('active', 'paused', 'solo') order by c.created_at desc limit 1;
  return query
  select coalesce((select sum(l.amount) from plates_ledger l where l.user_id = u), 0)::int,
    coalesce(s.food_len, 0), coalesce(s.water_len, 0), coalesce(s.wk_len, 0), coalesce(s.wk_total, 0), s.done_through,
    (select count(*) from plates_ledger l where l.user_id = u and l.reason = 'great_work'
       and l.day >= date_trunc('week', today)::date)::int,
    plates_food_ok(rows, today), plates_water_ok(rows, goal, today),
    exists (select 1 from workout_logs wl join assignments a on a.id = wl.assignment_id
            where a.client_row_id = any(rows) and wl.performed_on = today and wl.completed and not wl.missed)
  from (select 1) one left join plates_state s on s.user_id = u;
end $$;
revoke all on function plates_summary(uuid) from public, anon, authenticated;

drop function if exists my_plates();
create function my_plates()
returns table (balance int, food_len int, water_len int, wk_len int, wk_total int, counted_through date, great_week int,
               food_today boolean, water_today boolean, wk_today boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_feature_on('plates') then return; end if;
  return query select * from plates_summary(auth.uid());
end $$;
revoke all on function my_plates() from public, anon;
grant execute on function my_plates() to authenticated;

create or replace function my_plates_history(max_rows int default 50)
returns table (amount int, reason text, note text, day date)
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_feature_on('plates') then return; end if;
  return query select l.amount, l.reason, l.note, l.day from plates_ledger l
    where l.user_id = auth.uid() order by l.created_at desc, l.id desc limit least(greatest(max_rows, 1), 200);
end $$;
revoke all on function my_plates_history(int) from public, anon;
grant execute on function my_plates_history(int) to authenticated;

-- the shop: every item for sale, and whether I have it (coaches have every skin)
create or replace function shop_list()
returns table (key text, kind text, name text, price int, owned boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  coach boolean := exists (select 1 from profiles where id = auth.uid() and role = 'coach');
begin
  if not is_feature_on('plates') then return; end if;
  return query select i.key, i.kind, i.name, i.price,
      coach or exists (select 1 from owned_items o where o.user_id = auth.uid() and o.item_key = i.key)
    from shop_items i where i.active order by i.kind, i.sort;
end $$;
revoke all on function shop_list() from public, anon;
grant execute on function shop_list() to authenticated;

create or replace function buy_item(item text) returns int
language plpgsql security definer set search_path = public as $$
declare
  it shop_items;
  bal int;
begin
  if not is_feature_on('plates') then raise exception 'The shop is not open yet.'; end if;
  if not exists (select 1 from profiles where id = auth.uid() and role = 'client') then raise exception 'Coaches get every skin free.'; end if;
  select * into it from shop_items where key = item and active;
  if it.key is null then raise exception 'This item is not in the shop.'; end if;
  -- one purchase at a time per person, so the balance can't be spent twice
  perform pg_advisory_xact_lock(hashtext('plates:' || auth.uid()::text));
  if exists (select 1 from owned_items where user_id = auth.uid() and item_key = item) then raise exception 'You already have this.'; end if;
  select coalesce(sum(amount), 0) into bal from plates_ledger where user_id = auth.uid();
  if bal < it.price then raise exception 'Not enough Plates yet.'; end if;
  insert into owned_items (user_id, item_key) values (auth.uid(), item);
  if it.price > 0 then
    insert into plates_ledger (user_id, amount, reason, note, day)
    values (auth.uid(), -it.price, 'buy', 'Bought: ' || it.name, (now() at time zone 'Asia/Tbilisi')::date);
  end if;
  return bal - it.price;
end $$;
revoke all on function buy_item(text) from public, anon;
grant execute on function buy_item(text) to authenticated;

-- use a skin (null = the normal look): coaches any skin, clients only skins they bought
create or replace function set_my_skin(item text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if item is not null then
    if not exists (select 1 from shop_items where key = item and kind = 'skin' and active) then raise exception 'This skin is not in the shop.'; end if;
    if not exists (select 1 from profiles where id = auth.uid() and role = 'coach')
       and not exists (select 1 from owned_items where user_id = auth.uid() and item_key = item) then
      raise exception 'Buy this skin first.';
    end if;
  end if;
  update profiles set ui_skin = item where id = auth.uid();
end $$;
revoke all on function set_my_skin(text) from public, anon;
grant execute on function set_my_skin(text) to authenticated;

-- the app can't set ui_skin straight (only set_my_skin)
create or replace function guard_ui_skin() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') and new.ui_skin is distinct from old.ui_skin then
    new.ui_skin := old.ui_skin;
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_ui_skin on profiles;
create trigger profiles_guard_ui_skin before update on profiles
for each row execute function guard_ui_skin();

-- 5. coach: a client's streaks, and "Great work" (+1, max 2 a week per client)
drop function if exists client_plates(uuid);
create function client_plates(row_id uuid)
returns table (balance int, food_len int, water_len int, wk_len int, wk_total int, counted_through date, great_week int,
               food_today boolean, water_today boolean, wk_today boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  u uuid;
begin
  select c.client_id into u from clients c
  where c.id = row_id and c.coach_id = auth.uid() and c.status in ('active', 'paused') and c.client_id is not null;
  if u is null or not feature_on_for('plates', u) then return; end if;
  return query select * from plates_summary(u);
end $$;
revoke all on function client_plates(uuid) from public, anon;
grant execute on function client_plates(uuid) to authenticated;

create or replace function give_great_work(row_id uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  u uuid;
  given int;
begin
  select c.client_id into u from clients c
  where c.id = row_id and c.coach_id = auth.uid() and c.status in ('active', 'paused') and c.client_id is not null;
  if u is null then raise exception 'This is not your client.'; end if;
  if not feature_on_for('plates', u) then raise exception 'Plates are not open for this client yet.'; end if;
  perform pg_advisory_xact_lock(hashtext('plates:' || u::text));
  select count(*) into given from plates_ledger
  where user_id = u and reason = 'great_work' and day >= date_trunc('week', now() at time zone 'Asia/Tbilisi')::date;
  if given >= 2 then raise exception 'You already gave 2 this week.'; end if;
  insert into plates_ledger (user_id, amount, reason, note, day)
  values (u, 1, 'great_work', 'Great work from ' || coalesce((select split_part(full_name, ' ', 1) from profiles where id = auth.uid()), 'your coach'),
          (now() at time zone 'Asia/Tbilisi')::date);
  return given + 1;
end $$;
revoke all on function give_great_work(uuid) from public, anon;
grant execute on function give_great_work(uuid) to authenticated;

notify pgrst, 'reload schema';
