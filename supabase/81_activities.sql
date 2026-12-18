-- Update 4, part 2: Hobbies = extra activities with calories (Giorgi, 2026-11-10; docs section 11,
-- mockup https://claude.ai/artifact/QVJ2PFzXReFayXsKNPicqP). Behind the switch 'activities' (63).
--   activity_logs            = sports outside the program the person logs (football, a run, a swim...): activity,
--                              minutes, light / medium / hard. Belongs to the PERSON (owner_id), like habits (80),
--                              so it stays when coaching starts or ends.
--                              kcal ≈ MET × body weight × hours, worked out here (newest weigh-in, else 70 kg).
--   nutrition_targets.eat_back = how much of those calories is added to the day's food target: 0 (Off, default),
--                              50 or 100. The coach sets it per client; a trainee with no coach sets their own.
-- Program workouts and steps never add calories (the coach's food target already includes them).
-- Needs 06, 52, 63 and 80. Run in a new query. Safe to run again.

alter table nutrition_targets add column if not exists eat_back int not null default 0;
alter table nutrition_targets drop constraint if exists nutrition_targets_eat_back_check;
alter table nutrition_targets add constraint nutrition_targets_eat_back_check check (eat_back in (0, 50, 100));

-- MET values (Compendium of Physical Activities, rounded): light / medium / hard
create or replace function activity_met(activity text, level int) returns numeric
language sql immutable set search_path = public as $$
  select (case activity
    when 'walking' then array[2.8, 3.5, 5]
    when 'running' then array[6, 9.8, 11.5]
    when 'football' then array[5, 7, 10]
    when 'swimming' then array[5.8, 7, 9.8]
    when 'cycling' then array[4, 6.8, 10]
    when 'basketball' then array[4.5, 6.5, 8]
    when 'yoga' then array[2, 2.5, 4]
    when 'dancing' then array[3.5, 5, 7.3]
    when 'tennis' then array[5, 7.3, 8]
    else array[3, 5, 8]
  end)[level + 1];
$$;

create table if not exists activity_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  day date not null,
  activity text not null check (activity in ('walking', 'running', 'football', 'swimming', 'cycling', 'basketball', 'yoga', 'dancing', 'tennis', 'other')),
  minutes int not null check (minutes between 5 and 600),
  level int not null check (level between 0 and 2),
  weight_kg numeric,
  kcal int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists activity_logs_owner_day on activity_logs (owner_id, day);
alter table activity_logs enable row level security;

-- the last 7 days only, at most 10 a day; weight and calories are worked out here (never trusted from the app)
create or replace function guard_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Tbilisi')::date;
  kg numeric;
begin
  if new.day > today or new.day < today - 6 then raise exception 'Only the last 7 days can be filled in.'; end if;
  if (select count(*) from activity_logs a where a.owner_id = new.owner_id and a.day = new.day) >= 10 then
    raise exception 'Up to 10 activities a day.';
  end if;
  select m.weight_kg into kg from measurements m join clients c on c.id = m.client_row_id
  where c.client_id = new.owner_id and m.weight_kg between 30 and 300
  order by m.measured_on desc, m.created_at desc limit 1;
  new.weight_kg := coalesce(kg, 70);
  new.kcal := round(activity_met(new.activity, new.level) * new.weight_kg * new.minutes / 60.0);
  new.created_at := now();
  return new;
end;
$$;
drop trigger if exists guard_activity on activity_logs;
create trigger guard_activity before insert on activity_logs for each row execute function guard_activity();

drop policy if exists "read activities" on activity_logs;
create policy "read activities" on activity_logs for select to authenticated
  using (owner_id = auth.uid() or is_coach_of_person(owner_id));
drop policy if exists "log activities" on activity_logs;
create policy "log activities" on activity_logs for insert to authenticated
  with check (owner_id = auth.uid() and is_feature_on('activities')
    and exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'client'));
drop policy if exists "delete activities" on activity_logs;
create policy "delete activities" on activity_logs for delete to authenticated
  using (owner_id = auth.uid() and day >= (now() at time zone 'Asia/Tbilisi')::date - 6);
-- no update: delete and add again

notify pgrst, 'reload schema';
