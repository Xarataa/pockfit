-- #9 Goals ("targeted weights"), e.g. "Bench press 120 kg" (Giorgi, 2026-10-28).
-- The coach or the client can add, change and delete them; both see them on the client's page.
-- exercise_id is set when the goal matches an exercise, so the app can show the best weight so far.
-- Run in a new query. Safe to run again.

create table if not exists client_goals (
  id uuid primary key default gen_random_uuid(),
  client_row_id uuid not null references clients(id) on delete cascade,
  exercise_id uuid references exercises(id) on delete set null,
  title text not null check (char_length(title) between 1 and 80),
  target_kg numeric check (target_kg is null or (target_kg > 0 and target_kg <= 1000)),
  target_reps int check (target_reps is null or (target_reps > 0 and target_reps <= 1000)),
  created_by uuid references profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

alter table client_goals enable row level security;

drop policy if exists "coach and client manage goals" on client_goals;
create policy "coach and client manage goals" on client_goals for all
  using (can_access_client(client_row_id)) with check (can_access_client(client_row_id));

create index if not exists client_goals_client on client_goals (client_row_id);

notify pgrst, 'reload schema';
