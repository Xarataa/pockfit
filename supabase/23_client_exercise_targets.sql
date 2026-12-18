-- Feature 8: the coach sets a target per client, per exercise ("Goblet squat: 14 kg x 10" + a note).
-- It follows the exercise, not the program, so it stays when programs are copied or changed.
-- Coach writes, client reads. History needs no table: it comes from set_logs.
-- Needs 09 (is_coach_of). Run in a new query. Safe to run again.

create table if not exists client_exercise_targets (
  client_row_id uuid not null references clients(id) on delete cascade,
  exercise_id uuid not null references exercises(id) on delete cascade,
  target_kg numeric check (target_kg is null or (target_kg >= 0 and target_kg <= 1000)),
  target_reps text check (target_reps is null or char_length(target_reps) <= 20),
  note text check (note is null or char_length(note) <= 300),
  updated_at timestamptz not null default now(),
  primary key (client_row_id, exercise_id)
);

alter table client_exercise_targets enable row level security;

drop policy if exists "coach manages exercise targets" on client_exercise_targets;
create policy "coach manages exercise targets" on client_exercise_targets for all
  using (is_coach_of(client_row_id)) with check (is_coach_of(client_row_id));

drop policy if exists "client reads exercise targets" on client_exercise_targets;
create policy "client reads exercise targets" on client_exercise_targets for select
  using (can_access_client(client_row_id));

notify pgrst, 'reload schema';
