-- Fix: starter exercises (coach_id is null) were invisible, and there were none.
-- Now: every logged-in user can READ starter exercises; nobody can edit them from the app.
-- Run AFTER 02_rls.sql, in a new query. Safe to run again.

drop policy if exists "everyone reads starter exercises" on exercises;
create policy "everyone reads starter exercises" on exercises for select to authenticated
  using (coach_id is null);

-- starter library (no videos yet; add your own clips as coach exercises)
insert into exercises (coach_id, name, muscle_group, instructions)
select null, s.name, s.muscle_group, s.instructions
from (values
  ('Goblet squat', 'Legs', 'Hold a dumbbell at your chest. Sit down between your heels, chest up, then stand.'),
  ('Leg press', 'Legs', 'Feet shoulder width on the plate. Lower until knees reach about 90 degrees, then press.'),
  ('Romanian deadlift', 'Legs', 'Soft knees, push hips back with a flat back until you feel the hamstrings, then stand.'),
  ('Walking lunge', 'Legs', 'Long step forward, back knee towards the floor, push through the front heel.'),
  ('Glute bridge', 'Glutes', 'Lie on your back, feet flat. Squeeze glutes and lift hips until body is straight.'),
  ('Dumbbell bench press', 'Chest', 'Feet flat, shoulder blades back. Lower to chest level, then press up.'),
  ('Push-up', 'Chest', 'Hands under shoulders, body straight. Lower chest to the floor, then push up.'),
  ('Seated cable row', 'Back', 'Sit tall, pull the handle to your belly, squeeze shoulder blades, return slowly.'),
  ('Lat pulldown', 'Back', 'Grip wider than shoulders. Pull the bar to your upper chest, elbows down.'),
  ('Dumbbell row', 'Back', 'One hand on a bench, flat back. Pull the dumbbell to your hip, lower slowly.'),
  ('Dumbbell shoulder press', 'Shoulders', 'Dumbbells at shoulder height. Press overhead without arching your back.'),
  ('Lateral raise', 'Shoulders', 'Slight bend in elbows. Raise arms to the side up to shoulder height.'),
  ('Dumbbell biceps curl', 'Arms', 'Elbows at your sides. Curl up, lower slowly.'),
  ('Triceps rope pushdown', 'Arms', 'Elbows at your sides. Push the rope down and spread it at the bottom.'),
  ('Plank', 'Core', 'Forearms under shoulders, body straight, squeeze glutes and belly. Hold.'),
  ('Dead bug', 'Core', 'On your back, arms up. Lower opposite arm and leg slowly, keep lower back down.')
) as s(name, muscle_group, instructions)
where not exists (
  select 1 from exercises e where e.coach_id is null and e.name = s.name
);
