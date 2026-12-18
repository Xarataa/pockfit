-- 131: Program shop, step 4 (docs/PROGRAM_SHOP_PLAN.md 4b, 7, 8; mock-up marketing/mockups/shop-buy.png).
-- Paid programs, website only: both ticks → begin_program_purchase (a 'pending' row, the price from the database)
-- → api/flitt.js?do=program opens Flitt's page (one-time, no saved card) → Flitt's answer → apply_program_payment
-- ('paid') → the trainee picks the start day → start_bought_program (the same copy + assignment as a free one).
-- Receipt email from the timer (claim_program_receipts). Admin: sales + "Refunded" (money goes back in Flitt's portal).
-- Needs 128-130. Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again.

-- 1. columns: the Flitt payment id, receipt sent, 'failed' as a status; one order id per purchase
alter table program_purchases add column if not exists flitt_payment_id text;
alter table program_purchases add column if not exists receipt_sent_at timestamptz;
alter table program_purchases drop constraint if exists program_purchases_status_check;
alter table program_purchases add constraint program_purchases_status_check
  check (status in ('pending', 'paid', 'refunded', 'free', 'failed'));
create unique index if not exists program_purchases_flitt_order on program_purchases (flitt_order) where flitt_order is not null;

-- 2. the shared start (free and bought): copy the program, assign it to my "no coach" row, link the purchase
create or replace function shop_make_assignment(p_purchase uuid, p_start date, p_replace boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  td date := (now() at time zone 'Asia/Tbilisi')::date;
  b program_purchases%rowtype;
  s shop_programs%rowtype;
  src programs%rowtype;
  row_id uuid;
  cur_title text;
  pid uuid;
  did uuid;
  d record;
  aid uuid;
begin
  select * into b from program_purchases where id = p_purchase and buyer_id = auth.uid();
  if b.id is null then raise exception 'This program is not yours.'; end if;
  select * into s from shop_programs where id = b.shop_id;
  -- today, or the next Monday (a Monday today = the Monday after)
  if p_start is null or not (p_start = td or (p_start > td and p_start <= td + 7 and extract(isodow from p_start) = 1)) then
    raise exception 'Pick today or next Monday.';
  end if;
  row_id := my_solo_row();
  if row_id is null then raise exception 'Only trainees without a coach can start a program.'; end if;

  -- one shop program at a time
  select sp.title into cur_title
  from assignments a join program_purchases x on x.id = a.shop_purchase_id join shop_programs sp on sp.id = x.shop_id
  where a.client_row_id = row_id and x.stopped_at is null and (a.ended_on is null or a.ended_on > td)
  limit 1;
  if cur_title is not null then
    if not p_replace then raise exception 'Another program is running: %', cur_title; end if;
    perform stop_my_program();
  end if;

  -- the private copy (owned by the shop's master program owner, hidden from lists, loops until its workouts are done)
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

  insert into assignments (client_row_id, program_id, start_date, shop_purchase_id)
  values (row_id, pid, p_start, b.id) returning id into aid;
  update program_purchases set assignment_id = aid, start_date = p_start where id = b.id;
end $$;
revoke all on function shop_make_assignment(uuid, date, boolean) from public, anon, authenticated;

-- 3. free start (128/129) now uses the shared start
create or replace function start_free_program(shop uuid, p_start date, p_agree_version text, p_replace boolean default false)
returns json
language plpgsql security definer set search_path = public as $$
declare
  s shop_programs%rowtype;
  bid uuid;
begin
  if not can_use_shop() then raise exception 'The program shop is not open for you.'; end if;
  select * into s from shop_programs where id = shop and status = 'live';
  if s.id is null then raise exception 'This program is not available.'; end if;
  if s.price_tetri > 0 then raise exception 'This program is not free.'; end if;
  if coalesce(trim(p_agree_version), '') = '' then raise exception 'Tick the box first.'; end if;
  insert into program_purchases (buyer_id, shop_id, price_tetri, status, agreed_at, agree_version, start_date)
  values (auth.uid(), s.id, 0, 'free', now(), left(trim(p_agree_version), 60), p_start)
  returning id into bid;
  perform shop_make_assignment(bid, p_start, p_replace);
  return my_shop_program();
end $$;
revoke all on function start_free_program(uuid, date, text, boolean) from public, anon;
grant execute on function start_free_program(uuid, date, text, boolean) to authenticated;

-- 4. Buy: a 'pending' purchase with both ticks saved; the server then opens Flitt's page for it
create or replace function begin_program_purchase(shop uuid, p_agree_version text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s shop_programs%rowtype;
  bid uuid := gen_random_uuid();
begin
  if not can_use_shop() then raise exception 'The program shop is not open for you.'; end if;
  select * into s from shop_programs where id = shop and status = 'live';
  if s.id is null then raise exception 'This program is not available.'; end if;
  if s.price_tetri <= 0 then raise exception 'This program is free.'; end if;
  if coalesce(trim(p_agree_version), '') = '' then raise exception 'Tick both boxes first.'; end if;
  -- the same program can't be bought again while the bought one is not finished
  if exists (
    select 1 from program_purchases b left join assignments a on a.id = b.assignment_id
    where b.buyer_id = auth.uid() and b.shop_id = s.id and b.status = 'paid' and b.stopped_at is null
      and (a.id is null or a.ended_on is null or a.ended_on > (now() at time zone 'Asia/Tbilisi')::date)
  ) then
    raise exception 'You already have this program.';
  end if;
  insert into program_purchases (id, buyer_id, shop_id, price_tetri, status, agreed_at, agree_version, flitt_order)
  values (bid, auth.uid(), s.id, s.price_tetri, 'pending', now(), left(trim(p_agree_version), 60),
    'pp_' || replace(bid::text, '-', ''));
  return bid;
end $$;
revoke all on function begin_program_purchase(uuid, text) from public, anon;
grant execute on function begin_program_purchase(uuid, text) to authenticated;

-- 5. server only (api/flitt.js): what to send to Flitt for my pending purchase (the price from the database)
create or replace function program_order(p_purchase uuid, p_buyer uuid)
returns table (order_id text, amount_tetri int, order_desc text)
language sql stable security definer set search_path = public as $$
  select b.flitt_order, b.price_tetri, left('PockFit · ' || s.title, 120)
  from program_purchases b join shop_programs s on s.id = b.shop_id
  where b.id = p_purchase and b.buyer_id = p_buyer and b.status = 'pending' and b.created_at > now() - interval '1 day';
$$;
revoke all on function program_order(uuid, uuid) from public, anon, authenticated;
grant execute on function program_order(uuid, uuid) to service_role;

-- 6. server only: Flitt's answer for a program order ('pp_...'); returns paid / waiting / failed / reversed / ...
create or replace function apply_program_payment(p_order text, p_status text, p_amount int, p_payment_id text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  b program_purchases%rowtype;
  td date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  select * into b from program_purchases where flitt_order = p_order for update;
  if b.id is null then return 'unknown order'; end if;
  -- money given back through Flitt: the program stops
  if b.status = 'paid' and p_status = 'reversed' then
    update program_purchases set status = 'refunded', refunded_at = now(), stopped_at = coalesce(stopped_at, now()) where id = b.id;
    update assignments set ended_on = greatest(start_date, td) where id = b.assignment_id and (ended_on is null or ended_on > td);
    return 'reversed';
  end if;
  if b.status = 'paid' then return 'already applied'; end if;
  if b.status = 'refunded' then return 'already reversed'; end if;
  if p_status <> 'approved' then
    if p_status in ('created', 'processing') then return 'waiting'; end if;
    update program_purchases set status = 'failed' where id = b.id and status = 'pending';
    return 'failed';
  end if;
  if p_amount is distinct from b.price_tetri then
    update program_purchases set status = 'failed' where id = b.id;
    return 'amount mismatch';
  end if;
  update program_purchases set status = 'paid', paid_at = now(), flitt_payment_id = p_payment_id where id = b.id;
  return 'paid';
end $$;
revoke all on function apply_program_payment(text, text, int, text) from public, anon, authenticated;
grant execute on function apply_program_payment(text, text, int, text) to service_role;

-- 7. my purchase of one program (the newest): for the program page (Bought · Start, paid just now, failed)
create or replace function my_program_purchase(shop uuid) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('id', b.id, 'status', b.status, 'paid_at', b.paid_at, 'price_tetri', b.price_tetri,
    'started', b.assignment_id is not null)
  from program_purchases b
  where b.buyer_id = auth.uid() and b.shop_id = shop and b.status in ('pending', 'paid', 'failed')
  order by b.created_at desc
  limit 1;
$$;
revoke all on function my_program_purchase(uuid) from public, anon;
grant execute on function my_program_purchase(uuid) to authenticated;

-- 8. start a bought program (paid, not started yet)
create or replace function start_bought_program(p_purchase uuid, p_start date, p_replace boolean default false) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from program_purchases where id = p_purchase and buyer_id = auth.uid() and status = 'paid' and assignment_id is null) then
    raise exception 'This program is not bought or already started.';
  end if;
  perform shop_make_assignment(p_purchase, p_start, p_replace);
  return my_shop_program();
end $$;
revoke all on function start_bought_program(uuid, date, boolean) from public, anon;
grant execute on function start_bought_program(uuid, date, boolean) to authenticated;

-- 9. receipts: the timer (api/nudges.js) sends "Payment received" once per paid purchase
create or replace function claim_program_receipts()
returns table (buyer_id uuid, first_name text, title text, amount_tetri int, paid_at timestamptz, order_id text, workouts int)
language sql security definer set search_path = public as $$
  with done as (
    update program_purchases b set receipt_sent_at = now()
    where b.status = 'paid' and b.receipt_sent_at is null and b.paid_at > now() - interval '2 days'
    returning b.buyer_id, b.shop_id, b.price_tetri, b.paid_at, b.flitt_order
  )
  select d.buyer_id, split_part(trim(coalesce(p.full_name, '')), ' ', 1), s.title, d.price_tetri, d.paid_at, d.flitt_order,
    coalesce(shop_workouts_needed(s.program_id, s.weeks), 0)
  from done d join shop_programs s on s.id = d.shop_id left join profiles p on p.id = d.buyer_id;
$$;
revoke all on function claim_program_receipts() from public, anon, authenticated;
grant execute on function claim_program_receipts() to service_role;

-- 10. admin: sales of the last N days (first name + first letter of the last name only; no workouts)
create or replace function admin_shop_sales(p_days int) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Not allowed.'; end if;
  return json_build_object(
    'count', (select count(*) from program_purchases where status = 'paid' and paid_at > now() - make_interval(days => p_days)),
    'income', (select coalesce(sum(price_tetri), 0) from program_purchases where status = 'paid' and paid_at > now() - make_interval(days => p_days)),
    'rows', coalesce((
      select json_agg(json_build_object('id', b.id, 'title', s.title, 'price_tetri', b.price_tetri, 'status', b.status,
        'paid_at', b.paid_at,
        'name', split_part(trim(coalesce(p.full_name, '')), ' ', 1)
          || coalesce(' ' || nullif(left(split_part(trim(coalesce(p.full_name, '')), ' ', 2), 1), '') || '.', ''))
        order by b.paid_at desc)
      from program_purchases b join shop_programs s on s.id = b.shop_id left join profiles p on p.id = b.buyer_id
      where b.status in ('paid', 'refunded') and b.paid_at > now() - make_interval(days => p_days)
    ), '[]'::json)
  );
end $$;
revoke all on function admin_shop_sales(int) from public, anon;
grant execute on function admin_shop_sales(int) to authenticated;

-- 11. admin: "Refunded" (after giving the money back in Flitt's portal): the program stops
create or replace function admin_mark_refunded(p_purchase uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  td date := (now() at time zone 'Asia/Tbilisi')::date;
  aid uuid;
begin
  if not is_admin() then raise exception 'Not allowed.'; end if;
  update program_purchases set status = 'refunded', refunded_at = now(), stopped_at = coalesce(stopped_at, now())
  where id = p_purchase and status = 'paid' returning assignment_id into aid;
  if not found then raise exception 'Only a paid purchase can be marked refunded.'; end if;
  update assignments set ended_on = greatest(start_date, td) where id = aid and (ended_on is null or ended_on > td);
end $$;
revoke all on function admin_mark_refunded(uuid) from public, anon;
grant execute on function admin_mark_refunded(uuid) to authenticated;

notify pgrst, 'reload schema';
