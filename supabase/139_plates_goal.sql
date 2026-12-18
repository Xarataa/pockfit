-- 139: the Plates widget on Home. The trainee can pick what they save Plates for (a skin from the Plates
-- shop, e.g. 'skin_retro_gym'), or nothing (null = the widget shows only the balance).
-- Saved by the person themselves (profiles update policy, like home_widgets). Safe to run again.

alter table profiles add column if not exists plates_goal text;

alter table profiles drop constraint if exists profiles_plates_goal_len;
alter table profiles add constraint profiles_plates_goal_len check (plates_goal is null or length(plates_goal) <= 60);
