-- Home → "Personal best" widget (2026-11-23): the trainee types up to 3 records themselves, e.g.
-- "Bench press · 140 kg · 2 reps".
-- * profiles.best_lifts: a list of { name, kg, reps } (at most 3). Saved by the person themselves.
-- Needs 115. Run in a new query in Coach-app-EU BEFORE pushing the code. Safe to run again.

alter table profiles add column if not exists best_lifts jsonb;

alter table profiles drop constraint if exists profiles_best_lifts_max;
alter table profiles add constraint profiles_best_lifts_max
  check (best_lifts is null or (jsonb_typeof(best_lifts) = 'array' and jsonb_array_length(best_lifts) <= 3));
