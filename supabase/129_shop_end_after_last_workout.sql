-- 129: Program shop (Giorgi 2026-11-27): a shop program has NO end date. It ends when its last workout is done,
-- so missed days never rush anyone. Workouts = workout days × weeks ("same every week"), or every workout day once
-- ("different each week": the weeks are already in the days). Changes 128's start_free_program and my_shop_program.
-- Needs 128. Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

-- 1. programs started with 128 lose their end date (stopped ones stay stopped)
update assignments a set ended_on = null, ends_on = null
from program_purchases b
where b.id = a.shop_purchase_id and b.stopped_at is null
  and a.ended_on is not null and a.ended_on > (now() at time zone 'Asia/Tbilisi')::date;
-- the copies keep going round after the last day until all their workouts are done (the count below ends them)
update programs set after_last = 'loop' where shop_id is not null and after_last <> 'loop';

-- 2. how many workouts a shop program has, and how many of them are done
create or replace function shop_workouts_needed(prog uuid, weeks int) returns int
language sql stable security definer set search_path = public as $$
  select (count(*) * case when p.weekly then 1 else greatest(1, weeks) end)::int
  from programs p
  join program_days d on d.program_id = p.id and not d.rest
  where p.id = prog
    and exists (select 1 from program_exercises e where e.day_id = d.id and not e.hidden)
  group by p.weekly;
$$;
revoke all on function shop_workouts_needed(uuid, int) from public, anon, authenticated;

-- done = finished, or with ticked sets and its 12 hours over (a workout still going on doesn't count yet)
create or replace function shop_workouts_done(asg uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from workout_logs w
  where w.assignment_id = asg and not w.missed
    and (w.completed or (w.started_at <= now() - interval '12 hours'
      and exists (select 1 from set_logs s where s.workout_log_id = w.id and s.done)));
$$;
revoke all on function shop_workouts_done(uuid) from public, anon, authenticated;

-- 3. my shop program; a running one whose workouts are all done is closed here (ended today)
drop function if exists my_shop_program();
create or replace function my_shop_program() returns json
language plpgsql security definer set search_path = public as $$
declare
  td date := (now() at time zone 'Asia/Tbilisi')::date;
  r record;
  need int;
  done int;
  st text;
begin
  select a.id as asg_id, a.program_id, a.start_date, a.ended_on, b.id as purchase_id, b.stopped_at, b.finished_seen_at,
    s.id as shop_id, s.title, s.weeks, s.price_tetri, s.author_name
  into r
  from clients c
  join assignments a on a.client_row_id = c.id and a.shop_purchase_id is not null
  join program_purchases b on b.id = a.shop_purchase_id and b.buyer_id = auth.uid()
  join shop_programs s on s.id = b.shop_id
  where c.client_id = auth.uid() and c.coach_id is null
  order by b.created_at desc
  limit 1;
  if r.asg_id is null then return null; end if;

  need := greatest(1, coalesce(shop_workouts_needed(r.program_id, r.weeks), 1));
  done := shop_workouts_done(r.asg_id);
  if r.stopped_at is null and r.ended_on is null and r.start_date <= td and done >= need then
    update assignments set ended_on = td, ends_on = td where id = r.asg_id;
    r.ended_on := td;
  end if;

  st := case
    when r.stopped_at is not null then 'stopped'
    when r.ended_on is not null and r.ended_on <= td then 'finished'
    when r.start_date > td then 'upcoming'
    else 'running' end;
  return json_build_object(
    'purchase_id', r.purchase_id, 'shop_id', r.shop_id, 'title', r.title, 'weeks', r.weeks,
    'price_tetri', r.price_tetri, 'author_name', r.author_name, 'start_date', r.start_date,
    'state', st, 'done', least(done, need), 'needed', need,
    -- the week the trainee is on, from the workouts done (not the calendar)
    'week', least(r.weeks, greatest(1, (least(done, need - 1) * r.weeks) / need + 1)),
    'seen', r.finished_seen_at is not null
  );
end $$;
revoke all on function my_shop_program() from public, anon;
grant execute on function my_shop_program() to authenticated;

-- 4. start: no end date, the copy loops until its workouts are done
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
  values (src.coach_id, left(s.title, 60), false, true, src.weekly, 'loop', src.add_kg, src.add_every, s.id)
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
  -- no end date: it ends when its last workout is done (my_shop_program closes it)
  insert into assignments (client_row_id, program_id, start_date, shop_purchase_id)
  values (row_id, pid, p_start, bid)
  returning id into aid;
  update program_purchases set assignment_id = aid where id = bid;
  return my_shop_program();
end $$;
revoke all on function start_free_program(uuid, date, text, boolean) from public, anon;
grant execute on function start_free_program(uuid, date, text, boolean) to authenticated;

notify pgrst, 'reload schema';
