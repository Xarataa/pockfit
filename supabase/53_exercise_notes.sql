-- Exercise notes for clients with no coach (Giorgi, 2026-11-03, item 6b).
-- A solo client picks a starter exercise and writes sets x reps x kg as a note. Notes belong to the
-- person (owner_id), not to a coach link, so they stay when the client joins a coach. The client's
-- current coach can read them; nobody else. Only starter exercises (coach_id is null) can be used.
-- Needs 52. Run in a new query. Safe to run again.

create table if not exists exercise_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade default auth.uid(),
  exercise_id uuid not null references exercises(id) on delete cascade,
  logged_on date not null default (now() at time zone 'Asia/Tbilisi')::date,
  sets int check (sets is null or (sets > 0 and sets <= 100)),
  reps int check (reps is null or (reps > 0 and reps <= 1000)),
  weight_kg numeric check (weight_kg is null or (weight_kg >= 0 and weight_kg <= 1000)),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists exercise_notes_owner on exercise_notes (owner_id, logged_on desc);

alter table exercise_notes enable row level security;

drop policy if exists "owner reads notes" on exercise_notes;
create policy "owner reads notes" on exercise_notes for select using (owner_id = auth.uid());

drop policy if exists "owner adds notes" on exercise_notes;
create policy "owner adds notes" on exercise_notes for insert
  with check (owner_id = auth.uid() and exists (select 1 from exercises e where e.id = exercise_id and e.coach_id is null));

drop policy if exists "owner deletes notes" on exercise_notes;
create policy "owner deletes notes" on exercise_notes for delete using (owner_id = auth.uid());

drop policy if exists "coach reads client notes" on exercise_notes;
create policy "coach reads client notes" on exercise_notes for select using (
  exists (select 1 from clients c where c.client_id = exercise_notes.owner_id and c.coach_id = auth.uid() and c.status in ('active', 'paused'))
);

notify pgrst, 'reload schema';
