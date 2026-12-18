-- Update 1, module "Water reminders" (Giorgi, 2026-11-06; docs section 11). Behind the switch
-- 'water_reminders' (63).
--   nutrition_targets.water_ml = the daily goal (the coach sets it; a client with no coach sets their own,
--                                through the same rules as calories)
--   water_logs                 = each drink the client logs (+250 / +500 / "Drank"), undo deletes the last
--   water_settings             = the client's reminders: how many a day, from / to (Georgia time)
--   water_sent                 = which reminders went out today (private)
-- claim_due_water() is called every minute by /api/nudges (server key only): it returns the reminders
-- due now for clients who have the switch on, a goal, reminders set, and haven't reached the goal today.
-- Needs 34, 52, 58 and 63. Run in a new query. Safe to run again.

alter table nutrition_targets add column if not exists water_ml int;
alter table nutrition_targets drop constraint if exists nutrition_targets_water_ml_check;
alter table nutrition_targets add constraint nutrition_targets_water_ml_check check (water_ml is null or water_ml between 250 and 8000);

-- the client's own row (active, paused or no coach); used by the rules below
create or replace function is_my_client_row(row_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from clients c where c.id = row_id and c.client_id = auth.uid() and c.status in ('active', 'paused', 'solo'));
$$;
revoke all on function is_my_client_row(uuid) from public, anon;
grant execute on function is_my_client_row(uuid) to authenticated;

create table if not exists water_logs (
  id uuid primary key default gen_random_uuid(),
  client_row_id uuid not null references clients(id) on delete cascade,
  logged_on date not null,
  ml int not null check (ml between 50 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists water_logs_day on water_logs (client_row_id, logged_on);
alter table water_logs enable row level security;

drop policy if exists "read water" on water_logs;
create policy "read water" on water_logs for select to authenticated
  using (can_access_client(client_row_id));
drop policy if exists "client logs water" on water_logs;
create policy "client logs water" on water_logs for insert to authenticated
  with check (is_my_client_row(client_row_id) and is_feature_on('water_reminders'));
drop policy if exists "client removes water" on water_logs;
create policy "client removes water" on water_logs for delete to authenticated
  using (is_my_client_row(client_row_id));

create table if not exists water_settings (
  client_row_id uuid primary key references clients(id) on delete cascade,
  per_day int not null default 4 check (per_day between 0 and 12),
  from_time time not null default '09:00',
  to_time time not null default '21:00',
  updated_at timestamptz not null default now(),
  check (to_time > from_time)
);
alter table water_settings enable row level security;

drop policy if exists "read water settings" on water_settings;
create policy "read water settings" on water_settings for select to authenticated
  using (can_access_client(client_row_id));
drop policy if exists "client sets water reminders" on water_settings;
create policy "client sets water reminders" on water_settings for insert to authenticated
  with check (is_my_client_row(client_row_id));
drop policy if exists "client changes water reminders" on water_settings;
create policy "client changes water reminders" on water_settings for update to authenticated
  using (is_my_client_row(client_row_id)) with check (is_my_client_row(client_row_id));

create table if not exists water_sent (
  client_row_id uuid not null references clients(id) on delete cascade,
  day date not null,
  slot int not null,
  primary key (client_row_id, day, slot)
);
alter table water_sent enable row level security;
-- no policies: only claim_due_water() writes it

-- is a module switched on for this person? (like is_feature_on, for the server timer)
create or replace function feature_on_for(feature_key text, person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from features f
    where f.key = feature_key
      and (f.mode = 'on' or (f.mode = 'chosen' and exists (
        select 1 from feature_accounts a where a.feature = f.key and a.user_id = person))));
$$;
revoke all on function feature_on_for(text, uuid) from public, anon, authenticated;

-- reminders due now: spread evenly from from_time to to_time; each one once a day, within 30 minutes
-- of its time; none once the goal is reached. Size = goal / reminders, rounded up to 50 ml.
create or replace function claim_due_water()
returns table (to_client uuid, ml int)
language plpgsql security definer set search_path = public as $$
declare
  now_local timestamp := now() at time zone 'Asia/Tbilisi';
  today date := now_local::date;
  tnow time := now_local::time;
begin
  -- yesterday's marks are no longer needed
  delete from water_sent where day < today;
  return query
  with slots as (
    select c.id as row_id, c.client_id, nt.water_ml as goal, ws.per_day, g.i as slot,
      (ws.from_time + case when ws.per_day = 1 then interval '0' else (ws.to_time - ws.from_time) * g.i / (ws.per_day - 1) end)::time as at
    from clients c
    join water_settings ws on ws.client_row_id = c.id and ws.per_day > 0
    join nutrition_targets nt on nt.client_row_id = c.id and nt.water_ml is not null
    cross join lateral generate_series(0, ws.per_day - 1) as g(i)
    where c.client_id is not null and c.status in ('active', 'paused', 'solo')
      and feature_on_for('water_reminders', c.client_id)
  ), due as (
    select s.* from slots s
    where tnow >= s.at and tnow - s.at < interval '30 minutes'
      and (select coalesce(sum(w.ml), 0) from water_logs w where w.client_row_id = s.row_id and w.logged_on = today) < s.goal
  ), ins as (
    insert into water_sent (client_row_id, day, slot)
    select d.row_id, today, d.slot from due d
    on conflict do nothing
    returning water_sent.client_row_id, water_sent.slot
  )
  select d.client_id, (ceil(d.goal::numeric / d.per_day / 50) * 50)::int
  from ins join due d on d.row_id = ins.client_row_id and d.slot = ins.slot;
end $$;
revoke all on function claim_due_water() from public, anon, authenticated;
grant execute on function claim_due_water() to service_role;

notify pgrst, 'reload schema';
