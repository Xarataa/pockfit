-- Starter library: 4 exercises per muscle group (Giorgi, 2026-10-30).
-- 8 groups: Chest, Back, Shoulders, Biceps, Triceps, Legs, Glutes, Core = 32 starter exercises.
-- The 16 old ones stay (programs use them); 16 new ones are added. No videos yet.
-- Starter exercises get a Georgian name and explanation (name_ka, instructions_ka), shown when the
-- app is in Georgian. Coaches' own exercises have none and always show as the coach typed them.
-- Needs 13. Run in a new query. Safe to run again.

alter table exercises add column if not exists name_ka text;
alter table exercises add column if not exists instructions_ka text;

-- the old "Arms" exercises move to their own group
update exercises set muscle_group = 'Biceps' where coach_id is null and name = 'Dumbbell biceps curl';
update exercises set muscle_group = 'Triceps' where coach_id is null and name = 'Triceps rope pushdown';

insert into exercises (coach_id, name, muscle_group, instructions)
select null, s.name, s.muscle_group, s.instructions
from (values
  ('Barbell bench press', 'Chest', 'Lie on the bench, eyes under the bar. Lower the bar to the middle of your chest, then press up.'),
  ('Incline dumbbell press', 'Chest', 'Bench at 30-45 degrees. Lower the dumbbells to your upper chest, then press up.'),
  ('Pull-up', 'Back', 'Hang with hands a bit wider than shoulders. Pull your chest to the bar, lower slowly.'),
  ('Face pull', 'Shoulders', 'Rope at face height. Pull it to your face, elbows high, squeeze your upper back.'),
  ('Reverse dumbbell fly', 'Shoulders', 'Bend forward with a flat back. Raise the dumbbells out to the side, squeeze the back of your shoulders.'),
  ('Barbell curl', 'Biceps', 'Stand tall, elbows at your sides. Curl the bar up without swinging, lower slowly.'),
  ('Hammer curl', 'Biceps', 'Palms face each other. Curl the dumbbells up, elbows still, lower slowly.'),
  ('Cable curl', 'Biceps', 'Face the cable, elbows at your sides. Curl the handle up, lower slowly.'),
  ('Overhead dumbbell extension', 'Triceps', 'Hold one dumbbell overhead with both hands. Lower it behind your head, then straighten your arms.'),
  ('Lying triceps extension', 'Triceps', 'Lie on a bench, bar above your forehead. Bend only your elbows to lower it, then straighten.'),
  ('Bench dip', 'Triceps', 'Hands on a bench behind you. Lower until your elbows reach about 90 degrees, then push up.'),
  ('Hip thrust', 'Glutes', 'Upper back on a bench, bar on your hips. Push through your heels and lift your hips until your body is straight.'),
  ('Cable glute kickback', 'Glutes', 'Strap on one ankle, hold the machine. Kick the leg back with a flat back, squeeze the glute.'),
  ('Hip abduction machine', 'Glutes', 'Sit tall, pads outside your knees. Push your knees out, return slowly.'),
  ('Hanging knee raise', 'Core', 'Hang from a bar. Lift your knees to your chest without swinging, lower slowly.'),
  ('Side plank', 'Core', 'On one forearm, body straight from head to feet, hips up. Hold, then switch sides.')
) as s(name, muscle_group, instructions)
where not exists (
  select 1 from exercises e where e.coach_id is null and e.name = s.name
);

-- Georgian for all 32 starter exercises
update exercises e set name_ka = v.name_ka, instructions_ka = v.instructions_ka
from (values
  ('Goblet squat', 'გობლეტ სქვოთი', 'დაიჭირე ჰანტელი მკერდთან. ჩაჯექი ქუსლებს შორის, მკერდი მაღლა, შემდეგ წამოდექი.'),
  ('Leg press', 'ფეხის პრესი', 'ტერფები პლატფორმაზე მხრების სიგანეზე. დაუშვი, სანამ მუხლები დაახლოებით 90 გრადუსზე მოიხრება, შემდეგ ფეხები გამართე.'),
  ('Romanian deadlift', 'რუმინული დედლიფტი', 'მუხლები ოდნავ მოხრილი, ზურგი სწორი. მენჯი უკან გაწიე, სანამ ბარძაყის უკანა კუნთებს იგრძნობ, შემდეგ გასწორდი.'),
  ('Walking lunge', 'ლანჯი სიარულით', 'გადადგი გრძელი ნაბიჯი წინ, უკანა მუხლი იატაკისკენ დაუშვი, წინა ქუსლით აიწიე.'),
  ('Glute bridge', 'დუნდულების ხიდი', 'დაწექი ზურგზე, ტერფები იატაკზე. დაჭიმე დუნდულები და აწიე მენჯი, სანამ სხეული სწორ ხაზზე არ იქნება.'),
  ('Dumbbell bench press', 'ჰანტელებით წოლით პრესი', 'ტერფები იატაკზე, ბეჭები უკან. ჰანტელები მკერდის დონემდე დაუშვი, შემდეგ ზემოთ აწიე.'),
  ('Push-up', 'აზიდვა', 'ხელები მხრების ქვეშ, სხეული სწორი. მკერდი იატაკისკენ დაუშვი, შემდეგ აიწიე.'),
  ('Seated cable row', 'ჯდომით ბლოკის მიზიდვა', 'იჯექი გასწორებული. სახელური მუცლისკენ მოიზიდე, ბეჭები შეკუმშე, ნელა დააბრუნე.'),
  ('Lat pulldown', 'ზედა ბლოკის მიზიდვა', 'დაიჭირე მხრებზე ფართოდ. ძელი ზედა მკერდისკენ ჩამოსწიე, იდაყვები ქვემოთ.'),
  ('Dumbbell row', 'ჰანტელის მიზიდვა ცალი ხელით', 'ერთი ხელი სკამზე, ზურგი სწორი. ჰანტელი თეძოსკენ მოიზიდე, ნელა დაუშვი.'),
  ('Dumbbell shoulder press', 'ჰანტელებით მხრის პრესი', 'ჰანტელები მხრების სიმაღლეზე. აწიე თავს ზემოთ, ზურგის მოხრის გარეშე.'),
  ('Lateral raise', 'ჰანტელების გვერდზე აწევა', 'იდაყვები ოდნავ მოხრილი. ხელები გვერდზე აწიე მხრების სიმაღლემდე.'),
  ('Dumbbell biceps curl', 'ჰანტელებით ბიცეფსის მოხრა', 'იდაყვები ტანთან. ჰანტელები ზემოთ მოხარე, ნელა დაუშვი.'),
  ('Triceps rope pushdown', 'ტრიცეფსის დაწევა ბაგირით', 'იდაყვები ტანთან. ბაგირი ქვემოთ დასწიე და ბოლოში გაშალე.'),
  ('Plank', 'პლანკა', 'წინამხრები მხრების ქვეშ, სხეული სწორი, დუნდულები და მუცელი დაჭიმე. გაჩერდი.'),
  ('Dead bug', 'დედ ბაგი', 'დაწექი ზურგზე, ხელები ზემოთ. ნელა დაუშვი საპირისპირო ხელი და ფეხი, წელი იატაკზე დააჭირე.'),
  ('Barbell bench press', 'შტანგით წოლით პრესი', 'დაწექი სკამზე, თვალები ძელის ქვეშ. ძელი მკერდის შუამდე დაუშვი, შემდეგ ზემოთ აწიე.'),
  ('Incline dumbbell press', 'ჰანტელებით პრესი დახრილ სკამზე', 'სკამი 30-45 გრადუსზე. ჰანტელები ზედა მკერდამდე დაუშვი, შემდეგ ზემოთ აწიე.'),
  ('Pull-up', 'მიზიდვა ტურნიკზე', 'ჩამოეკიდე, ხელები მხრებზე ოდნავ ფართოდ. მკერდი ძელისკენ მიიზიდე, ნელა დაეშვი.'),
  ('Face pull', 'ფეის ფული', 'ბაგირი სახის სიმაღლეზე. მოიზიდე სახისკენ, იდაყვები მაღლა, ზედა ზურგი შეკუმშე.'),
  ('Reverse dumbbell fly', 'ჰანტელების გაშლა დახრილ მდგომარეობაში', 'დაიხარე წინ, ზურგი სწორი. ჰანტელები გვერდზე აწიე, მხრების უკანა ნაწილი შეკუმშე.'),
  ('Barbell curl', 'შტანგით ბიცეფსის მოხრა', 'დადექი სწორად, იდაყვები ტანთან. ძელი აწიე რხევის გარეშე, ნელა დაუშვი.'),
  ('Hammer curl', 'ჰამერი', 'ხელისგულები ერთმანეთისკენ. ჰანტელები ზემოთ მოხარე, იდაყვები უძრავი, ნელა დაუშვი.'),
  ('Cable curl', 'ბიცეფსის მოხრა ბლოკზე', 'დადექი ბლოკისკენ, იდაყვები ტანთან. სახელური ზემოთ მოხარე, ნელა დაუშვი.'),
  ('Overhead dumbbell extension', 'ჰანტელით ტრიცეფსის გაშლა თავს ზემოთ', 'ერთი ჰანტელი ორივე ხელით თავს ზემოთ დაიჭირე. თავს უკან დაუშვი, შემდეგ ხელები გამართე.'),
  ('Lying triceps extension', 'ფრანგული პრესი', 'დაწექი სკამზე, ძელი შუბლის ზემოთ. მხოლოდ იდაყვები მოხარე და დაუშვი, შემდეგ გამართე.'),
  ('Bench dip', 'უკუ აზიდვა სკამზე', 'ხელები უკან სკამზე. დაეშვი, სანამ იდაყვები დაახლოებით 90 გრადუსზე მოიხრება, შემდეგ აიწიე.'),
  ('Hip thrust', 'ჰიპ თრასტი', 'ზედა ზურგი სკამზე, ძელი მენჯზე. ქუსლებით დააწექი და მენჯი აწიე, სანამ სხეული სწორი არ იქნება.'),
  ('Cable glute kickback', 'ფეხის უკან გაწევა ბლოკზე', 'სამაგრი ერთ კოჭზე, დაეყრდენი აპარატს. ფეხი უკან გაწიე სწორი ზურგით, დუნდული შეკუმშე.'),
  ('Hip abduction machine', 'ფეხების გაშლა აპარატზე', 'იჯექი სწორად, ბალიშები მუხლების გარეთ. მუხლები გარეთ გაშალე, ნელა დააბრუნე.'),
  ('Hanging knee raise', 'მუხლების აწევა ჩამოკიდებით', 'ჩამოეკიდე ტურნიკზე. მუხლები მკერდისკენ აწიე რხევის გარეშე, ნელა დაუშვი.'),
  ('Side plank', 'გვერდითი პლანკა', 'დაეყრდენი ერთ წინამხარს, სხეული თავიდან ფეხებამდე სწორი, მენჯი მაღლა. გაჩერდი, შემდეგ მხარე შეცვალე.')
) as v(name, name_ka, instructions_ka)
where e.coach_id is null and e.name = v.name;

notify pgrst, 'reload schema';
