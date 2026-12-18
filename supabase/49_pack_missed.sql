-- Session packs: how many workouts the client missed (Giorgi, 2026-11-03).
-- A missed workout still counts as used. The coach marks it (next step, 50); here only the number.
-- Run in a new query. Safe to run again.

alter table session_packs add column if not exists missed int not null default 0;
alter table session_packs drop constraint if exists session_packs_missed_range;
alter table session_packs add constraint session_packs_missed_range check (missed >= 0 and missed <= 999);

notify pgrst, 'reload schema';
