-- Update 4, part 1: Habits (Giorgi, 2026-11-10; docs section 11, mockup https://claude.ai/artifact/QVJ2PFzXReFayXsKNPicqP).
-- Behind the switch 'habits' (63). Update 4 is now "habits + hobbies": both switches move to update 4,
-- the dropped ideas (payment tracker, weekly check-in) leave the Updates list.
--   habits      = one habit of a person: tick ("Stretch 10 min"), number ("Steps", goal 10000) or hours
--                 ("Sleep", goal 8). It belongs to the PERSON (owner_id), not to a coach link, so it stays
--                 when they start or end coaching. "Remove" sets removed_at (history stays).
--   habit_logs  = one row per habit per day: the value typed (tick = 1) and met (value >= goal that day).
-- Who: with a current coach (active / paused) only that coach adds and edits the habits; with no coach the
-- person does it. Only the person fills them in (today and the 6 days before). The current coach reads.
-- Needs 01, 52 and 63. Run in a new query. Safe to run again.

update features set update_no = 4, sort = 1 where key = 'habits';
update features set update_no = 4, sort = 2 where key = 'activities';
delete from features where key in ('payment_tracker', 'weekly_checkin');

-- the asker is this person's current coach
create or replace function is_coach_of_person(person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from clients c where c.client_id = person and c.coach_id = auth.uid() and c.status in ('active', 'paused'));
$$;
revoke all on function is_coach_of_person(uuid) from public, anon;
grant execute on function is_coach_of_person(uuid) to authenticated;

-- this person has a coach right now
create or replace function has_current_coach(person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from clients c where c.client_id = person and c.coach_id is not null and c.status in ('active', 'paused'));
$$;
revoke all on function has_current_coach(uuid) from public, anon;
grant execute on function has_current_coach(uuid) to authenticated;

-- may the asker add / change this person's habits?
create or replace function can_manage_habits(person uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_feature_on('habits')
    and exists (select 1 from profiles p where p.id = person and p.role = 'client' and not coalesce(p.blocked, false))
    and ((person = auth.uid() and not has_current_coach(person)) or is_coach_of_person(person));
$$;
revoke all on function can_manage_habits(uuid) from public, anon;
grant execute on function can_manage_habits(uuid) to authenticated;

create table if not exists habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  kind text not null check (kind in ('tick', 'number', 'hours')),
  goal numeric not null default 1,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  constraint habits_goal_check check (
    (kind = 'tick' and goal = 1) or (kind = 'number' and goal > 0 and goal <= 1000000) or (kind = 'hours' and goal > 0 and goal <= 24))
);
create index if not exists habits_owner on habits (owner_id) where removed_at is null;
alter table habits enable row level security;

-- the owner never changes; who made it is set here; at most 12 habits at a time
create or replace function guard_habit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := now();
    new.removed_at := null;
    if (select count(*) from habits h where h.owner_id = new.owner_id and h.removed_at is null) >= 12 then
      raise exception 'Up to 12 habits at a time.';
    end if;
  else
    if new.owner_id <> old.owner_id or new.created_by is distinct from old.created_by or new.created_at <> old.created_at then
      raise exception 'Not allowed.';
    end if;
    if old.removed_at is not null and new.removed_at is null then
      raise exception 'Not allowed.';
    end if;
  end if;
  new.name := btrim(new.name);
  return new;
end;
$$;
drop trigger if exists guard_habit on habits;
create trigger guard_habit before insert or update on habits for each row execute function guard_habit();

drop policy if exists "read habits" on habits;
create policy "read habits" on habits for select to authenticated
  using (owner_id = auth.uid() or is_coach_of_person(owner_id));
drop policy if exists "add habits" on habits;
create policy "add habits" on habits for insert to authenticated
  with check (can_manage_habits(owner_id));
drop policy if exists "change habits" on habits;
create policy "change habits" on habits for update to authenticated
  using (can_manage_habits(owner_id)) with check (can_manage_habits(owner_id));
-- no delete: "Remove" sets removed_at so the history stays

create table if not exists habit_logs (
  habit_id uuid not null references habits(id) on delete cascade,
  day date not null,
  value numeric not null,
  met boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (habit_id, day)
);
alter table habit_logs enable row level security;

-- checks the value for the habit's kind, keeps the day within the last 7, works out met
create or replace function guard_habit_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  h habits;
  today date := (now() at time zone 'Asia/Tbilisi')::date;
begin
  select * into h from habits where id = new.habit_id;
  if h.id is null or h.removed_at is not null then raise exception 'This habit was removed.'; end if;
  if tg_op = 'UPDATE' and (new.habit_id <> old.habit_id or new.day <> old.day) then raise exception 'Not allowed.'; end if;
  if new.day > today or new.day < today - 6 then raise exception 'Only the last 7 days can be filled in.'; end if;
  if (h.kind = 'tick' and new.value <> 1)
     or (h.kind = 'number' and (new.value < 0 or new.value > 1000000))
     or (h.kind = 'hours' and (new.value < 0 or new.value > 24)) then
    raise exception 'That number is not possible.';
  end if;
  new.met := new.value >= h.goal;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists guard_habit_log on habit_logs;
create trigger guard_habit_log before insert or update on habit_logs for each row execute function guard_habit_log();

drop policy if exists "read habit logs" on habit_logs;
create policy "read habit logs" on habit_logs for select to authenticated
  using (exists (select 1 from habits h where h.id = habit_id and (h.owner_id = auth.uid() or is_coach_of_person(h.owner_id))));
drop policy if exists "fill in habits" on habit_logs;
create policy "fill in habits" on habit_logs for insert to authenticated
  with check (is_feature_on('habits') and exists (select 1 from habits h where h.id = habit_id and h.owner_id = auth.uid()));
drop policy if exists "change habit logs" on habit_logs;
create policy "change habit logs" on habit_logs for update to authenticated
  using (exists (select 1 from habits h where h.id = habit_id and h.owner_id = auth.uid()))
  with check (is_feature_on('habits') and exists (select 1 from habits h where h.id = habit_id and h.owner_id = auth.uid()));
drop policy if exists "clear habit logs" on habit_logs;
create policy "clear habit logs" on habit_logs for delete to authenticated
  using (day >= (now() at time zone 'Asia/Tbilisi')::date - 6
    and exists (select 1 from habits h where h.id = habit_id and h.owner_id = auth.uid()));

notify pgrst, 'reload schema';
