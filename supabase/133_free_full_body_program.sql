-- 133: The first ready program for the shop: "Full body in 4 weeks" (Giorgi, 2026-11-28).
-- 4 weeks, 3 workouts a week (A, rest, B, rest, C, rest, rest = Mon / Wed / Fri), beginner, gym, only starter exercises.
-- Made as a DRAFT owned by the admin account, price 0 (blank): open Admin → Programs, type the price (0 = free),
-- add a cover photo if you want, check the workouts in the builder, then set Live.
-- Needs 126-132. Run once in Supabase (Coach-app-EU) → SQL Editor. Safe to run again (it skips if the program exists).

do $$
declare
  adm uuid;
  pid uuid;
  sid uuid;
  did uuid;
  ttl text := 'მთელი სხეული 4 კვირაში';
  d record;
  x record;
  ex uuid;
begin
  if exists (select 1 from shop_programs where title = ttl) then
    raise notice 'Already there, nothing to do.';
    return;
  end if;
  select user_id into adm from admins order by added_at limit 1;
  if adm is null then raise exception 'No admin account found.'; end if;

  -- the program (owned by the admin, like "New program (from scratch)"); +2.5 kg every round (= every week)
  insert into programs (coach_id, name, is_template, weekly, after_last, add_kg, add_every)
  values (adm, ttl, true, false, 'loop', 2.5, 1) returning id into pid;

  -- 7 days: workout, rest, workout, rest, workout, rest, rest
  for d in select * from (values
    (1, 'ვარჯიში A', false), (2, 'დასვენება', true), (3, 'ვარჯიში B', false), (4, 'დასვენება', true),
    (5, 'ვარჯიში C', false), (6, 'დასვენება', true), (7, 'დასვენება', true)
  ) as v(n, name, rest) loop
    insert into program_days (program_id, day_number, name, rest) values (pid, d.n, d.name, d.rest) returning id into did;
    -- the exercises of this day (starter library, found by their English name)
    for x in select * from (values
      (1, 1, 'Goblet squat', 3, '10', 'reps', null),
      (1, 2, 'Dumbbell bench press', 3, '10', 'reps', null),
      (1, 3, 'Lat pulldown', 3, '10', 'reps', null),
      (1, 4, 'Romanian deadlift', 3, '10', 'reps', null),
      (1, 5, 'Plank', 3, '30', 'time', null),
      (3, 1, 'Leg press', 3, '12', 'reps', null),
      (3, 2, 'Dumbbell shoulder press', 3, '10', 'reps', null),
      (3, 3, 'Seated cable row', 3, '12', 'reps', null),
      (3, 4, 'Hip thrust', 3, '10', 'reps', null),
      (3, 5, 'Dead bug', 3, '10', 'reps', 'თითო მხარეს'),
      (5, 1, 'Walking lunge', 3, '10', 'reps', 'თითო ფეხზე'),
      (5, 2, 'Incline dumbbell press', 3, '10', 'reps', null),
      (5, 3, 'Dumbbell row', 3, '10', 'reps', 'თითო ხელზე'),
      (5, 4, 'Lying leg curl', 3, '12', 'reps', null),
      (5, 5, 'Side plank', 3, '30', 'time', 'თითო მხარეს')
    ) as v(day_n, pos, ex_name, sets, reps, measure, notes) where v.day_n = d.n loop
      select id into ex from exercises where coach_id is null and name = x.ex_name limit 1;
      if ex is null then raise exception 'Starter exercise missing: %', x.ex_name; end if;
      insert into program_exercises (day_id, exercise_id, position, sets, reps, measure, notes)
      values (did, ex, x.pos, x.sets, x.reps, x.measure, x.notes);
    end loop;
  end loop;

  -- the shop page (everything written, price left at 0 for you to set)
  insert into shop_programs (program_id, author_id, author_name, author_email, title, subtitle, cover_text, cover,
    category, level, weeks, days_per_week, checkins, price_tetri, who_for, risks, about, nutrition, status)
  values (pid, null, 'PockFit', '', ttl,
    'კვირაში 3 ვარჯიში დარბაზში. დამწყებთათვის.',
    'მთელი სხეული', 'ok', 'beginner', 'beginner', 4, 3, 0, 0,
    'ჯანმრთელი ზრდასრულები (18+), ვინც დარბაზში ვარჯიშს იწყებს ან შესვენების შემდეგ ბრუნდება. '
      || 'დაგჭირდება ჰანტელები და ძირითადი ტრენაჟორები: ფეხის პრესი, ზედა ბლოკი, ჯდომით ბლოკი და ფეხის მოხრის აპარატი.',
    'არ დაიწყო, თუ გაქვს ზურგის, მუხლის, მხრის ან გულის პრობლემა, მაღალი წნევა, ორსულობა ან ახალი ტრავმა: ჯერ ექიმს ჰკითხე. '
      || 'პირველ კვირაში აიღე მსუბუქი წონა და ისწავლე სწორი ტექნიკა (ყველა სავარჯიშოს ახსნა აპშია). '
      || 'თუ ტკივილს იგრძნობ (არა ჩვეულებრივ დაღლილობას), შეწყვიტე ვარჯიში.',
    '4 კვირა, კვირაში 3 ვარჯიში (მაგალითად ორშაბათი, ოთხშაბათი, პარასკევი), სულ 12 ვარჯიში. '
      || 'ყოველი ვარჯიში ავარჯიშებს მთელ სხეულს: ფეხებს, დუნდულებს, მკერდს, ზურგს, მხრებს და კორს. ერთი ვარჯიში 45-60 წუთია.' || chr(10) || chr(10)
      || 'სეტებს შორის დაისვენე 90 წამი, კორის სავარჯიშოებზე 60 წამი. '
      || 'აპი გაჩვენებს, რამდენი აწიო: ყოველ კვირას +2.5 კგ. თუ ყველა გამეორებას ვერ ასრულებ, დატოვე იგივე წონა.' || chr(10) || chr(10)
      || 'გამოტოვებული ვარჯიში არ იკარგება: პროგრამა გრძელდება იქიდან, სადაც გაჩერდი, და მთავრდება, როცა ბოლო ვარჯიშს გააკეთებ.',
    'ცილა: 1.6-2 გ თითო კგ სხეულის წონაზე დღეში. ცხიმი: 0.8-1 გ/კგ. დანარჩენი ნახშირწყლებია. '
      || 'წონის დაკლება: დღეში დაახლოებით 300-500 კკალ-ით ნაკლები, ვიდრე ხარჯავ. კუნთის მომატება: 200-300 კკალ-ით მეტი. '
      || 'სვი საკმარისი წყალი და იძინე 7-9 საათი.',
    'draft')
  returning id into sid;

  raise notice 'Made the draft program %', sid;
end $$;

notify pgrst, 'reload schema';
