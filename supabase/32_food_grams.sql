-- #3 Food by grams (Giorgi, 2026-10-28): a food log entry can say how many grams were eaten.
-- Calories and macros are still stored per entry (worked out in the app from the food list or a label).
-- Run in a new query. Safe to run again.

alter table food_logs add column if not exists grams numeric;
alter table food_logs drop constraint if exists food_logs_grams_range;
alter table food_logs add constraint food_logs_grams_range check (grams is null or (grams > 0 and grams <= 5000));

notify pgrst, 'reload schema';
