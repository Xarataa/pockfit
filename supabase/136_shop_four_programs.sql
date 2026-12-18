-- 136: Four ready programs for the shop (Giorgi, 2026-12-04), all LIVE (the shop itself still follows the
-- 'program_shop' switch). Owned by the admin account, author "PockFit", no check-ins.
--   1. კუნთის მომატება: დამწყები, 4 კვირა   free, 3 workouts a week, full body, +2.5 kg every week
--   2. წონის კლება: დამწყები, 4 კვირა       free, 3 workouts a week, supersets, +2.5 kg every 2nd week
--   3. კუნთის მომატება: მოწინავე, 8 კვირა    10 GEL, 4 a week (upper/lower), new phase every 2 weeks
--   4. წონის კლება: მოწინავე, 8 კვირა        10 GEL, 4 a week (supersets/tri-sets), new phase every 2 weeks
-- Every exercise slot lists 1-4 starter exercises; the first one WITH a video is used (else the first that exists).
-- The Messages tab lists the slots that have no video yet. Change prices, covers or anything else in Admin → Programs.
-- Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again (skips programs that already exist).

create or replace function pg_temp.pick(cands text) returns uuid language plpgsql as $f$
declare r uuid; n text;
begin
  foreach n in array string_to_array(cands, '|') loop
    select id into r from exercises where coach_id is null and lower(name) = lower(n) and coalesce(video_path, '') <> '' limit 1;
    if r is not null then return r; end if;
  end loop;
  foreach n in array string_to_array(cands, '|') loop
    select id into r from exercises where coach_id is null and lower(name) = lower(n) limit 1;
    if r is not null then
      raise notice 'No video yet: % (slot %)', n, cands;
      return r;
    end if;
  end loop;
  raise exception 'Starter exercise missing: %', cands;
end $f$;

create or replace function pg_temp.add_ex(day uuid, pos int, cands text, sets int, reps text, measure text, notes text, link boolean, drops int)
returns void language sql as $f$
  insert into program_exercises (day_id, exercise_id, position, sets, reps, measure, notes, link_next, drops)
  values (day, pg_temp.pick(cands), pos, sets, reps, measure, notes, link, drops);
$f$;

do $$
declare
  adm uuid;
  pid uuid;
  did uuid;
begin
  select user_id into adm from admins order by added_at limit 1;
  if adm is null then raise exception 'No admin account found.'; end if;


  -- კუნთის მომატება: დამწყები, 4 კვირა
  if not exists (select 1 from shop_programs where title = 'კუნთის მომატება: დამწყები, 4 კვირა') then
  insert into programs (coach_id, name, is_template, weekly, after_last, add_kg, add_every) values (adm, 'კუნთის მომატება: დამწყები, 4 კვირა', true, false, 'stop', 2.5, 1) returning id into pid;
  insert into program_days (program_id, day_number, name, rest) values (pid, 1, 'ვარჯიში A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Goblet squat|Leg press', 3, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell bench press', 3, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Lat pulldown', 3, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Romanian deadlift', 3, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Dumbbell biceps curl', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 6, 'Plank', 3, '30', 'time', null, false, 0);
  insert into program_days (program_id, day_number, name, rest) values (pid, 2, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, name, rest) values (pid, 3, 'ვარჯიში B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press|Goblet squat', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell shoulder press', 3, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Seated cable row', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Hip thrust|Glute bridge', 3, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Triceps rope pushdown', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 6, 'Dead bug', 3, '10', 'reps', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, name, rest) values (pid, 4, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, name, rest) values (pid, 5, 'ვარჯიში C', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Walking lunge', 3, '10', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 2, 'Incline dumbbell press|Dumbbell bench press', 3, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Dumbbell row', 3, '10', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 4, 'Lying leg curl|Seated leg curl|Glute bridge', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Lateral raise', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 6, 'Side plank|Plank', 3, '30', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, name, rest) values (pid, 6, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, name, rest) values (pid, 7, 'დასვენება', true) returning id into did;
  insert into shop_programs (program_id, author_id, author_name, author_email, title, subtitle, cover_text, cover, category, level, weeks, days_per_week, checkins, price_tetri, who_for, risks, about, nutrition, status)
  values (pid, null, 'PockFit', '', 'კუნთის მომატება: დამწყები, 4 კვირა', 'უფასო. კვირაში 3 ვარჯიში დარბაზში, მთელი სხეული. დამწყებთათვის.', 'მასა', 'pri', 'mass', 'beginner', 4, 3, 0, 0, 'ჯანმრთელი ზრდასრულები (18+), ვინც დარბაზში ვარჯიშს იწყებს და უნდა კუნთის მასის და ძალის მომატება. დაგჭირდება ჰანტელები და ძირითადი ტრენაჟორები: ფეხის პრესი, ზედა ბლოკი, ჯდომით ბლოკი და კაბელი.', 'არ დაიწყო, თუ გაქვს ზურგის, მუხლის, მხრის ან გულის პრობლემა, მაღალი წნევა, ორსულობა ან ახალი ტრავმა: ჯერ ექიმს ჰკითხე. პირველ კვირაში აიღე მსუბუქი წონა და ისწავლე სწორი ტექნიკა (ყველა სავარჯიშოს ვიდეო და ახსნა აპშია). თუ ტკივილს, თავბრუსხვევას ან სუნთქვის გაძნელებას იგრძნობ (არა ჩვეულებრივ დაღლილობას), შეწყვიტე ვარჯიში. პროგრამა არ არის სამედიცინო რჩევა. შედეგები ინდივიდუალურია.', '4 კვირა, კვირაში 3 ვარჯიში (მაგალითად ორშაბათი, ოთხშაბათი, პარასკევი), სულ 12 ვარჯიში. ყოველი ვარჯიში ავარჯიშებს მთელ სხეულს: ფეხებს, დუნდულებს, მკერდს, ზურგს, მხრებს, ხელებს და კორს. ერთი ვარჯიში 50-60 წუთია.

სეტებს შორის დაისვენე 90-120 წამი. აპი გაჩვენებს, რამდენი აწიო: ყოველ კვირას +2.5 კგ. თუ ყველა გამეორებას სწორი ტექნიკით ვერ ასრულებ, დატოვე იგივე წონა.

გამოტოვებული ვარჯიში არ იკარგება: პროგრამა გრძელდება იქიდან, სადაც გაჩერდი, და მთავრდება, როცა ბოლო ვარჯიშს გააკეთებ.', 'ჭამე დღეში 200-300 კკალ-ით მეტი, ვიდრე ხარჯავ (კვირაში დაახლოებით +0.25-0.5 კგ). ცილა: 1.6-2.2 გ თითო კგ სხეულის წონაზე დღეში. ცხიმი: 0.8-1 გ/კგ. დანარჩენი ნახშირწყლებია. სვი საკმარისი წყალი და იძინე 7-9 საათი.', 'live');
  raise notice 'Made: კუნთის მომატება: დამწყები, 4 კვირა';
  end if;

  -- წონის კლება: დამწყები, 4 კვირა
  if not exists (select 1 from shop_programs where title = 'წონის კლება: დამწყები, 4 კვირა') then
  insert into programs (coach_id, name, is_template, weekly, after_last, add_kg, add_every) values (adm, 'წონის კლება: დამწყები, 4 კვირა', true, false, 'stop', 2.5, 2) returning id into pid;
  insert into program_days (program_id, day_number, name, rest) values (pid, 1, 'ვარჯიში A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Goblet squat|Leg press', 3, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Push-up', 3, '10', 'reps', 'საჭიროებისას მუხლებზე', false, 0);
  perform pg_temp.add_ex(did, 3, 'Lat pulldown', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Glute bridge|Hip thrust', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Plank', 3, '30', 'time', null, false, 0);
  insert into program_days (program_id, day_number, name, rest) values (pid, 2, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, name, rest) values (pid, 3, 'ვარჯიში B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press|Goblet squat', 3, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell shoulder press', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Seated cable row', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Walking lunge', 3, '10', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 5, 'Dead bug', 3, '10', 'reps', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, name, rest) values (pid, 4, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, name, rest) values (pid, 5, 'ვარჯიში C', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Romanian deadlift', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Incline dumbbell press|Dumbbell bench press', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Dumbbell row', 3, '12', 'reps', 'თითო ხელზე', true, 0);
  perform pg_temp.add_ex(did, 4, 'Hip thrust|Glute bridge', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Side plank|Plank', 3, '30', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, name, rest) values (pid, 6, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, name, rest) values (pid, 7, 'დასვენება', true) returning id into did;
  insert into shop_programs (program_id, author_id, author_name, author_email, title, subtitle, cover_text, cover, category, level, weeks, days_per_week, checkins, price_tetri, who_for, risks, about, nutrition, status)
  values (pid, null, 'PockFit', '', 'წონის კლება: დამწყები, 4 კვირა', 'უფასო. კვირაში 3 ვარჯიში დარბაზში, სუპერსეტებით. დამწყებთათვის.', 'წონის კლება', 'ok', 'weight_loss', 'beginner', 4, 3, 0, 0, 'ჯანმრთელი ზრდასრულები (18+), ვინც დარბაზში ვარჯიშს იწყებს და უნდა წონის დაკლება კუნთის შენარჩუნებით. დაგჭირდება ჰანტელები და ძირითადი ტრენაჟორები: ფეხის პრესი, ზედა ბლოკი და ჯდომით ბლოკი.', 'არ დაიწყო, თუ გაქვს ზურგის, მუხლის, მხრის ან გულის პრობლემა, მაღალი წნევა, ორსულობა ან ახალი ტრავმა: ჯერ ექიმს ჰკითხე. პირველ კვირაში აიღე მსუბუქი წონა და ისწავლე სწორი ტექნიკა (ყველა სავარჯიშოს ვიდეო და ახსნა აპშია). თუ ტკივილს, თავბრუსხვევას ან სუნთქვის გაძნელებას იგრძნობ (არა ჩვეულებრივ დაღლილობას), შეწყვიტე ვარჯიში. პროგრამა არ არის სამედიცინო რჩევა. შედეგები ინდივიდუალურია.', '4 კვირა, კვირაში 3 ვარჯიში (მაგალითად ორშაბათი, ოთხშაბათი, პარასკევი), სულ 12 ვარჯიში. ერთი ვარჯიში 40-50 წუთია.

სავარჯიშოები წყვილებშია (სუპერსეტი): ჯერ A1, მერე პირდაპირ A2, შემდეგ დაისვენე 60 წამი. ასე გული მეტს მუშაობს და მეტ კალორიას ხარჯავ. აპი ყოველ მე-2 კვირას +2.5 კგ-ს გთავაზობს.

დასვენების დღეებში გაიარე დღეში 8-10 ათასი ნაბიჯი.

გამოტოვებული ვარჯიში არ იკარგება: პროგრამა გრძელდება იქიდან, სადაც გაჩერდი, და მთავრდება, როცა ბოლო ვარჯიშს გააკეთებ.', 'ჭამე დღეში დაახლოებით 300-500 კკალ-ით ნაკლები, ვიდრე ხარჯავ (კვირაში დაახლოებით -0.5 კგ). ცილა: 1.8-2.2 გ თითო კგ სხეულის წონაზე დღეში, რომ კუნთი შეინარჩუნო. ცხიმი: 0.6-0.8 გ/კგ. მეტი ბოსტნეული, ნაკლები ტკბილი სასმელი. სვი საკმარისი წყალი და იძინე 7-9 საათი.', 'live');
  raise notice 'Made: წონის კლება: დამწყები, 4 კვირა';
  end if;

  -- კუნთის მომატება: მოწინავე, 8 კვირა
  if not exists (select 1 from shop_programs where title = 'კუნთის მომატება: მოწინავე, 8 კვირა') then
  insert into programs (coach_id, name, is_template, weekly, after_last, add_kg, add_every) values (adm, 'კუნთის მომატება: მოწინავე, 8 კვირა', true, true, 'stop', 0, 2) returning id into pid;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 101, 1, 'ზედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Barbell bench press|Dumbbell bench press', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Pull-up|Lat pulldown', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Dumbbell shoulder press', 3, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Seated cable row', 3, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Dumbbell biceps curl', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '12', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 102, 1, 'ქვედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Back squat|Barbell squat|Barbell back squat|Goblet squat', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Romanian deadlift', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Leg press', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Lying leg curl|Seated leg curl|Glute bridge', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Hanging knee raise|Dead bug', 3, '12', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 103, 1, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 104, 1, 'ზედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Incline dumbbell press', 4, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell row', 4, '10', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 3, 'Lateral raise', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Face pull|Reverse dumbbell fly', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Hammer curl', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 6, 'Overhead dumbbell extension', 3, '12', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 105, 1, 'ქვედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press', 4, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Hip thrust|Glute bridge', 4, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Walking lunge', 3, '10', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 4, 'Hip abduction machine|Glute bridge', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Plank', 3, '45', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 106, 1, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 107, 1, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 201, 2, 'ზედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Barbell bench press|Dumbbell bench press', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Pull-up|Lat pulldown', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Dumbbell shoulder press', 3, '11', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Seated cable row', 3, '11', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Dumbbell biceps curl', 3, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '13', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 202, 2, 'ქვედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Back squat|Barbell squat|Barbell back squat|Goblet squat', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Romanian deadlift', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Leg press', 3, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Lying leg curl|Seated leg curl|Glute bridge', 3, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Hanging knee raise|Dead bug', 3, '13', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 203, 2, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 204, 2, 'ზედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Incline dumbbell press', 4, '11', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell row', 4, '11', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 3, 'Lateral raise', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Face pull|Reverse dumbbell fly', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Hammer curl', 3, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 6, 'Overhead dumbbell extension', 3, '13', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 205, 2, 'ქვედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press', 4, '11', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Hip thrust|Glute bridge', 4, '11', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Walking lunge', 3, '11', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 4, 'Hip abduction machine|Glute bridge', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Plank', 3, '45', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 206, 2, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 207, 2, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 301, 3, 'ზედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Barbell bench press|Dumbbell bench press', 4, '6', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Pull-up|Lat pulldown', 4, '6', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Seated cable row', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell shoulder press', 3, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Barbell curl|Dumbbell biceps curl', 3, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 6, 'Lying triceps extension|Triceps rope pushdown', 3, '10', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 302, 3, 'ქვედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Back squat|Barbell squat|Barbell back squat|Goblet squat', 4, '6', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Romanian deadlift', 4, '6', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Walking lunge', 3, '10', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 4, 'Lying leg curl|Seated leg curl|Glute bridge', 3, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Hanging knee raise|Dead bug', 3, '15', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 303, 3, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 304, 3, 'ზედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Dumbbell bench press', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell row', 4, '8', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 3, 'Lateral raise', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Reverse dumbbell fly|Face pull', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Cable curl|Dumbbell biceps curl', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '12', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 305, 3, 'ქვედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Hip thrust|Glute bridge', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Leg press', 4, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Goblet squat', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Cable glute kickback|Glute bridge', 3, '12', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 5, 'Side plank|Plank', 3, '45', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 306, 3, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 307, 3, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 401, 4, 'ზედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Barbell bench press|Dumbbell bench press', 4, '7', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Pull-up|Lat pulldown', 4, '7', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Seated cable row', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell shoulder press', 3, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Barbell curl|Dumbbell biceps curl', 3, '11', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 6, 'Lying triceps extension|Triceps rope pushdown', 3, '11', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 402, 4, 'ქვედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Back squat|Barbell squat|Barbell back squat|Goblet squat', 4, '7', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Romanian deadlift', 4, '7', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Walking lunge', 3, '11', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 4, 'Lying leg curl|Seated leg curl|Glute bridge', 3, '11', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Hanging knee raise|Dead bug', 3, '16', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 403, 4, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 404, 4, 'ზედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Dumbbell bench press', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell row', 4, '9', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 3, 'Lateral raise', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Reverse dumbbell fly|Face pull', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Cable curl|Dumbbell biceps curl', 3, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '13', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 405, 4, 'ქვედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Hip thrust|Glute bridge', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Leg press', 4, '11', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Goblet squat', 3, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Cable glute kickback|Glute bridge', 3, '13', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 5, 'Side plank|Plank', 3, '45', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 406, 4, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 407, 4, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 501, 5, 'ზედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Barbell bench press|Dumbbell bench press', 5, '5', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Pull-up|Lat pulldown', 5, '5', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Dumbbell shoulder press', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell row', 4, '8', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 5, 'Barbell curl|Dumbbell biceps curl', 3, '10', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '10', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 502, 5, 'ქვედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Back squat|Barbell squat|Barbell back squat|Goblet squat', 5, '5', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Romanian deadlift', 4, '6', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Leg press', 3, '10', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 4, 'Lying leg curl|Seated leg curl|Glute bridge', 3, '10', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 5, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 503, 5, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 504, 5, 'ზედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Incline dumbbell press', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Seated cable row', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Lateral raise', 3, '12', 'reps', null, false, 2);
  perform pg_temp.add_ex(did, 4, 'Face pull|Reverse dumbbell fly', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Hammer curl', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Overhead dumbbell extension', 3, '12', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 505, 5, 'ქვედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Hip thrust|Glute bridge', 5, '6', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Walking lunge', 4, '10', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 3, 'Goblet squat', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Hip abduction machine|Glute bridge', 3, '15', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 5, 'Hanging knee raise|Dead bug', 3, '15', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 506, 5, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 507, 5, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 601, 6, 'ზედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Barbell bench press|Dumbbell bench press', 5, '6', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Pull-up|Lat pulldown', 5, '6', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Dumbbell shoulder press', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell row', 4, '9', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 5, 'Barbell curl|Dumbbell biceps curl', 3, '11', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '11', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 602, 6, 'ქვედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Back squat|Barbell squat|Barbell back squat|Goblet squat', 5, '6', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Romanian deadlift', 4, '7', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Leg press', 3, '11', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 4, 'Lying leg curl|Seated leg curl|Glute bridge', 3, '11', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 5, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 603, 6, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 604, 6, 'ზედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Incline dumbbell press', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Seated cable row', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Lateral raise', 3, '13', 'reps', null, false, 2);
  perform pg_temp.add_ex(did, 4, 'Face pull|Reverse dumbbell fly', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Hammer curl', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Overhead dumbbell extension', 3, '13', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 605, 6, 'ქვედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Hip thrust|Glute bridge', 5, '7', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Walking lunge', 4, '11', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 3, 'Goblet squat', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Hip abduction machine|Glute bridge', 3, '16', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 5, 'Hanging knee raise|Dead bug', 3, '16', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 606, 6, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 607, 6, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 701, 7, 'ზედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Barbell bench press|Dumbbell bench press', 4, '8', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 2, 'Pull-up|Lat pulldown', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Dumbbell shoulder press', 3, '10', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Barbell curl|Dumbbell biceps curl', 3, '10', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Lying triceps extension|Triceps rope pushdown', 3, '10', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 702, 7, 'ქვედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Back squat|Barbell squat|Barbell back squat|Goblet squat', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Romanian deadlift', 4, '8', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Leg press', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Walking lunge', 3, '10', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 5, 'Lying leg curl|Seated leg curl|Glute bridge', 3, '12', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 6, 'Hanging knee raise|Dead bug', 3, '15', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 703, 7, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 704, 7, 'ზედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Incline dumbbell press', 4, '10', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell row', 4, '10', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 3, 'Face pull|Reverse dumbbell fly', 3, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Cable curl|Dumbbell biceps curl', 3, '12', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '12', 'reps', null, false, 1);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 705, 7, 'ქვედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Hip thrust|Glute bridge', 4, '10', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 2, 'Goblet squat', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Cable glute kickback|Glute bridge', 3, '15', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 4, 'Hip abduction machine|Glute bridge', 3, '20', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 706, 7, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 707, 7, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 801, 8, 'ზედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Barbell bench press|Dumbbell bench press', 4, '9', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 2, 'Pull-up|Lat pulldown', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Dumbbell shoulder press', 3, '11', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Barbell curl|Dumbbell biceps curl', 3, '11', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Lying triceps extension|Triceps rope pushdown', 3, '11', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 802, 8, 'ქვედა ტანი A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Back squat|Barbell squat|Barbell back squat|Goblet squat', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 2, 'Romanian deadlift', 4, '9', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Leg press', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Walking lunge', 3, '11', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 5, 'Lying leg curl|Seated leg curl|Glute bridge', 3, '13', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 6, 'Hanging knee raise|Dead bug', 3, '16', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 803, 8, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 804, 8, 'ზედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Incline dumbbell press', 4, '11', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell row', 4, '11', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 3, 'Face pull|Reverse dumbbell fly', 3, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Cable curl|Dumbbell biceps curl', 3, '13', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '13', 'reps', null, false, 1);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 805, 8, 'ქვედა ტანი B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Hip thrust|Glute bridge', 4, '11', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 2, 'Goblet squat', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Cable glute kickback|Glute bridge', 3, '16', 'reps', 'თითო ფეხზე', false, 0);
  perform pg_temp.add_ex(did, 4, 'Hip abduction machine|Glute bridge', 3, '21', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 806, 8, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 807, 8, 'დასვენება', true) returning id into did;
  insert into shop_programs (program_id, author_id, author_name, author_email, title, subtitle, cover_text, cover, category, level, weeks, days_per_week, checkins, price_tetri, who_for, risks, about, nutrition, status)
  values (pid, null, 'PockFit', '', 'კუნთის მომატება: მოწინავე, 8 კვირა', 'კვირაში 4 ვარჯიში: ზედა და ქვედა ტანი. ყოველ 2 კვირაში ახალი ეტაპი.', 'მასა 8 კვირა', 'hero', 'mass', 'advanced', 8, 4, 0, 1000, 'ჯანმრთელი ზრდასრულები (18+), ვინც მინიმუმ 6-12 თვეა რეგულარულად ვარჯიშობს დარბაზში და იცის ძირითადი სავარჯიშოების ტექნიკა (ჩაჯდომა, რუმინული სასიკვდილო აწევა, წოლით დაწოლა). მიზანი: კუნთის მასა და ძალა. დაგჭირდება სრული დარბაზი: ძელი, ჰანტელები, ტრენაჟორები და კაბელი.', 'არ დაიწყო, თუ გაქვს ზურგის, მუხლის, მხრის ან გულის პრობლემა, მაღალი წნევა, ორსულობა ან ახალი ტრავმა: ჯერ ექიმს ჰკითხე. პირველ კვირაში აიღე მსუბუქი წონა და ისწავლე სწორი ტექნიკა (ყველა სავარჯიშოს ვიდეო და ახსნა აპშია). თუ ტკივილს, თავბრუსხვევას ან სუნთქვის გაძნელებას იგრძნობ (არა ჩვეულებრივ დაღლილობას), შეწყვიტე ვარჯიში. პროგრამა არ არის სამედიცინო რჩევა. შედეგები ინდივიდუალურია.', '8 კვირა, კვირაში 4 ვარჯიში: ზედა ტანი, ქვედა ტანი, დასვენება, ზედა ტანი, ქვედა ტანი, 2 დღე დასვენება. სულ 32 ვარჯიში, თითო 60-75 წუთი.

4 ეტაპი, თითო 2 კვირა, ყოველ ეტაპზე ახალი სავარჯიშოები და სქემა:
1-2 კვირა: მოცულობის საფუძველი (4×8-10).
3-4 კვირა: მძიმე სეტები (4×6-8).
5-6 კვირა: ძალა (5×5) და დროპ-სეტები.
7-8 კვირა: პიკი: სუპერსეტები და დროპ-სეტები.
ყოველი ეტაპის მე-2 კვირაში თითო სავარჯიშოზე +1 გამეორება.

ძირითად სავარჯიშოებზე დაისვენე 2-3 წუთი, დანარჩენზე 60-90 წამი. გამოტოვებული ვარჯიში არ იკარგება: პროგრამა გრძელდება იქიდან, სადაც გაჩერდი, და მთავრდება, როცა ბოლო ვარჯიშს გააკეთებ.', 'ჭამე დღეში 250-400 კკალ-ით მეტი, ვიდრე ხარჯავ (კვირაში დაახლოებით +0.25-0.5 კგ). ცილა: 1.8-2.2 გ თითო კგ სხეულის წონაზე დღეში, 3-5 ულუფად. ცხიმი: 0.8-1 გ/კგ. დანარჩენი ნახშირწყლებია, განსაკუთრებით ვარჯიშის წინ და შემდეგ. სვი საკმარისი წყალი და იძინე 7-9 საათი.', 'live');
  raise notice 'Made: კუნთის მომატება: მოწინავე, 8 კვირა';
  end if;

  -- წონის კლება: მოწინავე, 8 კვირა
  if not exists (select 1 from shop_programs where title = 'წონის კლება: მოწინავე, 8 კვირა') then
  insert into programs (coach_id, name, is_template, weekly, after_last, add_kg, add_every) values (adm, 'წონის კლება: მოწინავე, 8 კვირა', true, true, 'stop', 0, 2) returning id into pid;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 101, 1, 'ვარჯიში A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Goblet squat', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Push-up', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Romanian deadlift', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell shoulder press', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Walking lunge', 3, '12', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 6, 'Plank', 3, '45', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 102, 1, 'ვარჯიში B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Lat pulldown', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Glute bridge|Hip thrust', 4, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Seated cable row', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Dumbbell biceps curl', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Dead bug', 3, '12', 'reps', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 103, 1, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 104, 1, 'ვარჯიში C', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press', 4, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell bench press', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Hip thrust|Glute bridge', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell row', 3, '12', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 5, 'Hanging knee raise|Dead bug', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Side plank|Plank', 3, '30', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 105, 1, 'ვარჯიში D', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Walking lunge', 4, '12', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 2, 'Incline dumbbell press', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Lying leg curl|Seated leg curl|Glute bridge', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Face pull|Reverse dumbbell fly', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Hammer curl', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Bench dip|Triceps rope pushdown', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Plank', 3, '45', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 106, 1, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 107, 1, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 201, 2, 'ვარჯიში A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Goblet squat', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Push-up', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Romanian deadlift', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell shoulder press', 3, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Walking lunge', 3, '13', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 6, 'Plank', 3, '45', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 202, 2, 'ვარჯიში B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Lat pulldown', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Glute bridge|Hip thrust', 4, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Seated cable row', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Dumbbell biceps curl', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Dead bug', 3, '13', 'reps', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 203, 2, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 204, 2, 'ვარჯიში C', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press', 4, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell bench press', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Hip thrust|Glute bridge', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell row', 3, '13', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 5, 'Hanging knee raise|Dead bug', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Side plank|Plank', 3, '30', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 205, 2, 'ვარჯიში D', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Walking lunge', 4, '13', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 2, 'Incline dumbbell press', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Lying leg curl|Seated leg curl|Glute bridge', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Face pull|Reverse dumbbell fly', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Hammer curl', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Bench dip|Triceps rope pushdown', 3, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Plank', 3, '45', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 206, 2, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 207, 2, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 301, 3, 'ვარჯიში A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press', 4, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Push-up', 4, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Romanian deadlift', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell shoulder press', 4, '10', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Goblet squat', 3, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 302, 3, 'ვარჯიში B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Pull-up|Lat pulldown', 4, '10', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Glute bridge|Hip thrust', 4, '20', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Dumbbell row', 4, '12', 'reps', 'თითო ხელზე', true, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 4, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Barbell curl|Dumbbell biceps curl', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Overhead dumbbell extension', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Hanging knee raise|Dead bug', 3, '15', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 303, 3, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 304, 3, 'ვარჯიში C', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Goblet squat', 4, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Incline dumbbell press', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Hip thrust|Glute bridge', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Seated cable row', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Dead bug', 3, '12', 'reps', 'თითო მხარეს', true, 0);
  perform pg_temp.add_ex(did, 6, 'Side plank|Plank', 3, '45', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 305, 3, 'ვარჯიში D', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Walking lunge', 4, '14', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell bench press', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Cable glute kickback|Glute bridge', 3, '15', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 4, 'Reverse dumbbell fly|Face pull', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Cable curl|Dumbbell biceps curl', 3, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 306, 3, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 307, 3, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 401, 4, 'ვარჯიში A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press', 4, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Push-up', 4, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Romanian deadlift', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell shoulder press', 4, '11', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Goblet squat', 3, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 402, 4, 'ვარჯიში B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Pull-up|Lat pulldown', 4, '11', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Glute bridge|Hip thrust', 4, '21', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Dumbbell row', 4, '13', 'reps', 'თითო ხელზე', true, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 4, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Barbell curl|Dumbbell biceps curl', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Overhead dumbbell extension', 3, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Hanging knee raise|Dead bug', 3, '16', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 403, 4, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 404, 4, 'ვარჯიში C', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Goblet squat', 4, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Incline dumbbell press', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Hip thrust|Glute bridge', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Seated cable row', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Dead bug', 3, '13', 'reps', 'თითო მხარეს', true, 0);
  perform pg_temp.add_ex(did, 6, 'Side plank|Plank', 3, '45', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 405, 4, 'ვარჯიში D', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Walking lunge', 4, '15', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell bench press', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Cable glute kickback|Glute bridge', 3, '16', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 4, 'Reverse dumbbell fly|Face pull', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Cable curl|Dumbbell biceps curl', 3, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 406, 4, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 407, 4, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 501, 5, 'ვარჯიში A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Goblet squat', 4, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Push-up', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 3, 'Romanian deadlift', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Walking lunge', 3, '12', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 5, 'Dumbbell shoulder press', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Plank', 3, '45', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 502, 5, 'ვარჯიში B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Lat pulldown', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell row', 4, '12', 'reps', 'თითო ხელზე', true, 0);
  perform pg_temp.add_ex(did, 3, 'Glute bridge|Hip thrust', 4, '20', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 3, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 5, 'Face pull|Reverse dumbbell fly', 3, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Hanging knee raise|Dead bug', 3, '15', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 503, 5, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 504, 5, 'ვარჯიში C', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press', 4, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell bench press', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 3, 'Hip thrust|Glute bridge', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Seated cable row', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 5, 'Hammer curl', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Side plank|Plank', 3, '45', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 505, 5, 'ვარჯიში D', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Walking lunge', 4, '12', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 2, 'Incline dumbbell press', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 3, 'Lying leg curl|Seated leg curl|Glute bridge', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Reverse dumbbell fly|Face pull', 3, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 5, 'Triceps rope pushdown', 3, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Dead bug', 3, '12', 'reps', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 506, 5, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 507, 5, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 601, 6, 'ვარჯიში A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Goblet squat', 4, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Push-up', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 3, 'Romanian deadlift', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Walking lunge', 3, '13', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 5, 'Dumbbell shoulder press', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Plank', 3, '45', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 602, 6, 'ვარჯიში B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Lat pulldown', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell row', 4, '13', 'reps', 'თითო ხელზე', true, 0);
  perform pg_temp.add_ex(did, 3, 'Glute bridge|Hip thrust', 4, '21', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 3, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 5, 'Face pull|Reverse dumbbell fly', 3, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Hanging knee raise|Dead bug', 3, '16', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 603, 6, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 604, 6, 'ვარჯიში C', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press', 4, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell bench press', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 3, 'Hip thrust|Glute bridge', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Seated cable row', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 5, 'Hammer curl', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Side plank|Plank', 3, '45', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 605, 6, 'ვარჯიში D', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Walking lunge', 4, '13', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 2, 'Incline dumbbell press', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 3, 'Lying leg curl|Seated leg curl|Glute bridge', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 4, 'Reverse dumbbell fly|Face pull', 3, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 5, 'Triceps rope pushdown', 3, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Dead bug', 3, '13', 'reps', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 606, 6, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 607, 6, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 701, 7, 'ვარჯიში A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Goblet squat', 4, '20', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Push-up', 4, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Romanian deadlift', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell shoulder press', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Leg press', 3, '15', 'reps', null, false, 2);
  perform pg_temp.add_ex(did, 6, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 702, 7, 'ვარჯიში B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Pull-up|Lat pulldown', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Glute bridge|Hip thrust', 4, '20', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Seated cable row', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 4, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Barbell curl|Dumbbell biceps curl', 3, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Lying triceps extension|Triceps rope pushdown', 3, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Hanging knee raise|Dead bug', 3, '15', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 703, 7, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 704, 7, 'ვარჯიში C', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press', 4, '20', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell bench press', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Hip thrust|Glute bridge', 4, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell row', 4, '12', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 5, 'Hip abduction machine|Glute bridge', 3, '20', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 6, 'Side plank|Plank', 3, '45', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 705, 7, 'ვარჯიში D', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Walking lunge', 4, '16', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 2, 'Incline dumbbell press', 4, '12', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Lying leg curl|Seated leg curl|Glute bridge', 4, '12', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Face pull|Reverse dumbbell fly', 4, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Cable curl|Dumbbell biceps curl', 3, '15', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '15', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 706, 7, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 707, 7, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 801, 8, 'ვარჯიში A', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Goblet squat', 4, '21', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Push-up', 4, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Romanian deadlift', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell shoulder press', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Leg press', 3, '16', 'reps', null, false, 2);
  perform pg_temp.add_ex(did, 6, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 802, 8, 'ვარჯიში B', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Pull-up|Lat pulldown', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Glute bridge|Hip thrust', 4, '21', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Seated cable row', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Lateral raise', 4, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Barbell curl|Dumbbell biceps curl', 3, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Lying triceps extension|Triceps rope pushdown', 3, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Hanging knee raise|Dead bug', 3, '16', 'reps', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 803, 8, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 804, 8, 'ვარჯიში C', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Leg press', 4, '21', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 2, 'Dumbbell bench press', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Hip thrust|Glute bridge', 4, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Dumbbell row', 4, '13', 'reps', 'თითო ხელზე', false, 0);
  perform pg_temp.add_ex(did, 5, 'Hip abduction machine|Glute bridge', 3, '21', 'reps', null, false, 1);
  perform pg_temp.add_ex(did, 6, 'Side plank|Plank', 3, '45', 'time', 'თითო მხარეს', false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 805, 8, 'ვარჯიში D', false) returning id into did;
  perform pg_temp.add_ex(did, 1, 'Walking lunge', 4, '17', 'reps', 'თითო ფეხზე', true, 0);
  perform pg_temp.add_ex(did, 2, 'Incline dumbbell press', 4, '13', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 3, 'Lying leg curl|Seated leg curl|Glute bridge', 4, '13', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 4, 'Face pull|Reverse dumbbell fly', 4, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 5, 'Cable curl|Dumbbell biceps curl', 3, '16', 'reps', null, true, 0);
  perform pg_temp.add_ex(did, 6, 'Triceps rope pushdown', 3, '16', 'reps', null, false, 0);
  perform pg_temp.add_ex(did, 7, 'Plank', 3, '60', 'time', null, false, 0);
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 806, 8, 'დასვენება', true) returning id into did;
  insert into program_days (program_id, day_number, week, name, rest) values (pid, 807, 8, 'დასვენება', true) returning id into did;
  insert into shop_programs (program_id, author_id, author_name, author_email, title, subtitle, cover_text, cover, category, level, weeks, days_per_week, checkins, price_tetri, who_for, risks, about, nutrition, status)
  values (pid, null, 'PockFit', '', 'წონის კლება: მოწინავე, 8 კვირა', 'კვირაში 4 ინტენსიური ვარჯიში სუპერსეტებით. ყოველ 2 კვირაში ახალი ეტაპი.', 'კლება 8 კვირა', 'red', 'weight_loss', 'advanced', 8, 4, 0, 1000, 'ჯანმრთელი ზრდასრულები (18+), ვინც მინიმუმ 6-12 თვეა რეგულარულად ვარჯიშობს დარბაზში და კარგად იცის ძირითადი სავარჯიშოების ტექნიკა. მიზანი: ცხიმის დაწვა კუნთის შენარჩუნებით. დაგჭირდება სრული დარბაზი: ჰანტელები, ტრენაჟორები და კაბელი.', 'არ დაიწყო, თუ გაქვს ზურგის, მუხლის, მხრის ან გულის პრობლემა, მაღალი წნევა, ორსულობა ან ახალი ტრავმა: ჯერ ექიმს ჰკითხე. პირველ კვირაში აიღე მსუბუქი წონა და ისწავლე სწორი ტექნიკა (ყველა სავარჯიშოს ვიდეო და ახსნა აპშია). თუ ტკივილს, თავბრუსხვევას ან სუნთქვის გაძნელებას იგრძნობ (არა ჩვეულებრივ დაღლილობას), შეწყვიტე ვარჯიში. პროგრამა არ არის სამედიცინო რჩევა. შედეგები ინდივიდუალურია.', '8 კვირა, კვირაში 4 ვარჯიში: 2 დღე ვარჯიში, დასვენება, 2 დღე ვარჯიში, 2 დღე დასვენება. სულ 32 ვარჯიში, თითო 45-60 წუთი.

4 ეტაპი, თითო 2 კვირა, ყოველ ეტაპზე ახალი სავარჯიშოები და მეტი დატვირთვა:
1-2 კვირა: სუპერსეტები (2 სავარჯიშო ზედიზედ).
3-4 კვირა: მეტი სეტი და გამეორება.
5-6 კვირა: ტრი-სეტები (3 სავარჯიშო ზედიზედ).
7-8 კვირა: პიკი: სუპერსეტები და დროპ-სეტები.
ყოველი ეტაპის მე-2 კვირაში თითო სავარჯიშოზე +1 გამეორება.

წყვილს ან სამეულს შორის დაისვენე 60-90 წამი. დასვენების დღეებში გაიარე 8-10 ათასი ნაბიჯი. გამოტოვებული ვარჯიში არ იკარგება: პროგრამა გრძელდება იქიდან, სადაც გაჩერდი, და მთავრდება, როცა ბოლო ვარჯიშს გააკეთებ.', 'ჭამე დღეში დაახლოებით 400-600 კკალ-ით ნაკლები, ვიდრე ხარჯავ (კვირაში დაახლოებით -0.5-0.75 კგ). ცილა: 2-2.4 გ თითო კგ სხეულის წონაზე დღეში, რომ კუნთი შეინარჩუნო. ცხიმი: 0.6-0.8 გ/კგ. მეტი ბოსტნეული, ნაკლები ტკბილი და შემწვარი. სვი საკმარისი წყალი და იძინე 7-9 საათი.', 'live');
  raise notice 'Made: წონის კლება: მოწინავე, 8 კვირა';
  end if;
end $$;

notify pgrst, 'reload schema';
