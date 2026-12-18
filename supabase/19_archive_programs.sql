-- Feature 4: delete programs and exercises.
-- A program that was assigned holds clients' workout history, so it can't be deleted;
-- the coach archives it instead (hidden from the list, history kept). Run in a new query. Safe to run again.

alter table programs add column if not exists archived boolean not null default false;

notify pgrst, 'reload schema';
