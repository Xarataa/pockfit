-- Targeted weights: the client (or coach) types what was lifted (Giorgi, 2026-11-03).
-- lifted_kg = the best weight typed by hand; reached_at = when the goal was first reached
-- (so the coach is told only once). Needs 30. Run in a new query. Safe to run again.

alter table client_goals add column if not exists lifted_kg numeric;
alter table client_goals add column if not exists reached_at timestamptz;
alter table client_goals drop constraint if exists client_goals_lifted_range;
alter table client_goals add constraint client_goals_lifted_range check (lifted_kg is null or (lifted_kg > 0 and lifted_kg <= 1000));

notify pgrst, 'reload schema';
