-- Body goal per client (Giorgi, 2026-11-01): the coach picks lose / gain / maintain weight and an
-- optional target weight; it can be changed any time. The weight chart shows the target, and changes
-- in weight and measurements are coloured by the goal (smaller waist is good when losing, etc.).
-- The coach updates clients through the existing policy; the client reads their own row.
-- Run in a new query. Safe to run again.

alter table clients add column if not exists body_goal text;
alter table clients drop constraint if exists clients_body_goal_check;
alter table clients add constraint clients_body_goal_check check (body_goal is null or body_goal in ('lose', 'gain', 'maintain'));

alter table clients add column if not exists goal_weight_kg numeric;
alter table clients drop constraint if exists clients_goal_weight_check;
alter table clients add constraint clients_goal_weight_check check (goal_weight_kg is null or goal_weight_kg between 30 and 300);

notify pgrst, 'reload schema';
