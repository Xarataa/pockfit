-- 128: Program shop, step 3 (docs/PROGRAM_SHOP_PLAN.md 4a, 4c, 4d, 5; mock-up marketing/mockups/shop-start.png).
-- A trainee without a coach ticks the agreement and starts a FREE shop program on today or next Monday.
-- The program is copied (so later edits by PockFit don't change it) and assigned to the trainee's own
-- "no coach" row like a coach's program, so Today, videos, "Taken?", rest days and history work as usual.
-- It closes after its weeks (assignments.ended_on = start + weeks); only one shop program at a time.
-- Also fixes 126: it had replaced the approved-coach check and lost 92's fix (new trainees without a coach
-- and "Start working together" could fail with "Your coach account is waiting for approval").
-- Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

-- 1. the approved-coach check: 92's rules + the admin (126) + the shop copy made by start_free_program
create or replace function require_approved_coach() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'clients' then
    -- a trainee's own "no coach" row (52)
    if new.coach_id is null then return new; end if;
    -- the coach of the new client row must be approved, not blocked and not locked
    if not coach_is_approved(new.coach_id) or coach_locked(new.coach_id) then
      raise exception 'This coach account is not active (waiting for approval, blocked, or the plan has ended).';
    end if;
    return new;
  end if;
  -- a shop program's private copy, made inside start_free_program (128)
  if tg_table_name = 'programs' and current_setting('pockfit.shop_copy', true) = '1' then
    if new.shop_id is not null then return new; end if;
  end if;
  -- programs and exercises: the coach making them (the admin makes starter and shop programs)
  if auth.uid() is not null and not is_admin() and (not is_approved_coach()) then
    raise exception 'Your coach account is not active (waiting for approval, blocked, or your plan has ended).';
  end if;
  return new;
end $$;

-- 2. new columns
-- a program that is someone's copy of a shop program
alter table programs add column if not exists shop_id uuid references shop_programs(id) on delete set null;
-- the agreement (time + which text version), the chosen start, stopped early, "finished" screen seen
alter table program_purchases add column if not exists agreed_at timestamptz;
alter table program_purchases add column if not exists agree_version text;
alter table program_purchases add column if not exists start_date date;
alter table program_purchases add column if not exists stopped_at timestamptz;
alter table program_purchases add column if not exists finished_seen_at timestamptz;
do $$ begin
  alter table program_purchases add constraint program_purchases_agree_version_len check (char_length(agree_version) <= 60);
exception when duplicate_object then null; end $$;
-- the assignment made from a shop purchase
alter table assignments add column if not exists shop_purchase_id uuid references program_purchases(id) on delete set null;
create index if not exists assignments_shop_purchase on assignments (shop_purchase_id) where shop_purchase_id is not null;

-- 3. my shop program: the newest one (running, starting later, finished or stopped), or null
create or replace function my_shop_program() returns json
language sql stable security definer set search_path = public as $$
  with today as (select (now() at time zone 'Asia/Tbilisi')::date as d),
  r as (
    select a.id as asg_id, a.start_date, a.ended_on, a.ends_on, b.id as purchase_id, b.stopped_at, b.finished_seen_at,
      s.id as shop_id, s.title, s.weeks, s.price_tetri, s.author_name
    from clients c
    join assignments a on a.client_row_id = c.id and a.shop_purchase_id is not null
    join program_purchases b on b.id = a.shop_purchase_id and b.buyer_id = auth.uid()
    join shop_programs s on s.id = b.shop_id
    where c.client_id = auth.uid() and c.coach_id is null
    order by b.created_at desc
    limit 1
  )
  select json_build_object(
    'purchase_id', r.purchase_id, 'shop_id', r.shop_id, 'title', r.title, 'weeks', r.weeks,
    'price_tetri', r.price_tetri, 'author_name', r.author_name,
    'start_date', r.start_date, 'ends_on', r.ends_on,
    'state', case
      when r.stopped_at is not null then 'stopped'
      when r.ended_on is not null and r.ended_on <= today.d then 'finished'
      when r.start_date > today.d then 'upcoming'
      else 'running' end,
    'week', least(r.weeks, greatest(1, (today.d - r.start_date) / 7 + 1)),
    'workouts', (select count(*) from workout_logs w where w.assignment_id = r.asg_id and w.completed and not w.missed),
    'seen', r.finished_seen_at is not null
  )
  from r, today;
$$;
revoke all on function my_shop_program() from public, anon;
grant execute on function my_shop_program() to authenticated;

-- 4. stop my running (or starting later) shop program; history stays
create or replace function stop_my_program() returns void
language plpgsql security definer set search_path = public as $$
declare
  td date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  with ended as (
    update assignments a set ended_on = greatest(a.start_date, td)
    from clients c, program_purchases b
    where c.id = a.client_row_id and c.client_id = auth.uid() and c.coach_id is null
      and b.id = a.shop_purchase_id and b.buyer_id = auth.uid() and b.stopped_at is null
      and (a.ended_on is null or a.ended_on > td)
    returning a.shop_purchase_id
  )
  update program_purchases set stopped_at = now() where id in (select shop_purchase_id from ended);
end $$;
revoke all on function stop_my_program() from public, anon;
grant execute on function stop_my_program() to authenticated;

-- 5. "Not now" on the finished screen
create or replace function dismiss_finished_program() returns void
language sql security definer set search_path = public as $$
  update program_purchases set finished_seen_at = now()
  where buyer_id = auth.uid() and finished_seen_at is null;
$$;
revoke all on function dismiss_finished_program() from public, anon;
grant execute on function dismiss_finished_program() to authenticated;

-- 6. start a free shop program: today or next Monday; replace = stop the one that runs (after the trainee said yes)
create or replace function start_free_program(shop uuid, p_start date, p_agree_version text, p_replace boolean default false)
returns json
language plpgsql security definer set search_path = public as $$
declare
  td date := (now() at time zone 'Asia/Tbilisi')::date;
  s shop_programs%rowtype;
  src programs%rowtype;
  row_id uuid;
  cur_title text;
  pid uuid;
  did uuid;
  d record;
  bid uuid;
  aid uuid;
begin
  if not can_use_shop() then raise exception 'The program shop is not open for you.'; end if;
  select * into s from shop_programs where id = shop and status = 'live';
  if s.id is null then raise exception 'This program is not available.'; end if;
  if s.price_tetri > 0 then raise exception 'This program is not free.'; end if;
  if coalesce(trim(p_agree_version), '') = '' then raise exception 'Tick the box first.'; end if;
  -- today, or the next Monday (a Monday today = the Monday after)
  if p_start is null or not (p_start = td or (p_start > td and p_start <= td + 7 and extract(isodow from p_start) = 1)) then
    raise exception 'Pick today or next Monday.';
  end if;

  row_id := my_solo_row();
  if row_id is null then raise exception 'Only trainees without a coach can start a program.'; end if;

  -- one shop program at a time
  select sp.title into cur_title
  from assignments a join program_purchases b on b.id = a.shop_purchase_id join shop_programs sp on sp.id = b.shop_id
  where a.client_row_id = row_id and b.stopped_at is null and (a.ended_on is null or a.ended_on > td)
  limit 1;
  if cur_title is not null then
    if not p_replace then raise exception 'Another program is running: %', cur_title; end if;
    perform stop_my_program();
  end if;

  -- the private copy of the program (owned by the same account as the shop's master program, hidden from its lists)
  select * into src from programs where id = s.program_id;
  perform set_config('pockfit.shop_copy', '1', true);
  insert into programs (coach_id, name, is_template, archived, weekly, after_last, add_kg, add_every, shop_id)
  values (src.coach_id, left(s.title, 60), false, true, src.weekly, src.after_last, src.add_kg, src.add_every, s.id)
  returning id into pid;
  perform set_config('pockfit.shop_copy', '0', true);
  for d in select * from program_days where program_id = src.id order by day_number, id loop
    insert into program_days (program_id, day_number, name, week, rest)
    values (pid, d.day_number, d.name, d.week, d.rest) returning id into did;
    insert into program_exercises (day_id, exercise_id, alt_exercise_id, position, sets, reps, notes, measure, link_next, drops, hidden)
    select did, e.exercise_id, e.alt_exercise_id, e.position, e.sets, e.reps, e.notes, e.measure, e.link_next, e.drops, e.hidden
    from program_exercises e where e.day_id = d.id and not e.hidden;
  end loop;

  insert into program_purchases (buyer_id, shop_id, price_tetri, status, agreed_at, agree_version, start_date)
  values (auth.uid(), s.id, 0, 'free', now(), left(trim(p_agree_version), 60), p_start)
  returning id into bid;
  -- runs for its weeks, then closes (missed days don't move the end)
  insert into assignments (client_row_id, program_id, start_date, ends_on, ended_on, shop_purchase_id)
  values (row_id, pid, p_start, p_start + s.weeks * 7, p_start + s.weeks * 7, bid)
  returning id into aid;
  update program_purchases set assignment_id = aid where id = bid;
  return my_shop_program();
end $$;
revoke all on function start_free_program(uuid, date, text, boolean) from public, anon;
grant execute on function start_free_program(uuid, date, text, boolean) to authenticated;

-- 7. joining a coach stops the shop program (plan 2, Giorgi 2026-11-27): when the "no coach" row closes
create or replace function stop_shop_on_join() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  td date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  if new.coach_id is null and old.status = 'solo' and new.status <> 'solo' then
    with ended as (
      update assignments set ended_on = greatest(start_date, td)
      where client_row_id = new.id and shop_purchase_id is not null and (ended_on is null or ended_on > td)
      returning shop_purchase_id
    )
    update program_purchases set stopped_at = now() where id in (select shop_purchase_id from ended);
  end if;
  return new;
end $$;
drop trigger if exists clients_stop_shop_on_join on clients;
create trigger clients_stop_shop_on_join after update of status on clients
  for each row execute function stop_shop_on_join();

-- 8. the admin's lists count started free programs too (already: status in ('paid', 'free'))

notify pgrst, 'reload schema';
