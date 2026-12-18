-- Giorgi's starter exercise list (2026-11-19) + "where" labels: free weights / machine / home.
-- * exercises.place: 'free' | 'machine' | 'home' (empty = no label). Starter exercises all get one;
--   a coach may set one on their own exercises (optional).
-- * Legs splits into Quads, Hamstrings, Calves (starter exercises only; coaches' own keep what they typed).
-- * 15 new starter exercises; the 15 that already existed get Giorgi's text (English names stay, so
--   coaches' programs look the same). The other old starter exercises stay and get a label.
-- "Taken?" works as before (same muscle group); the label only shows under the name.
-- Run in a new query in Coach-app-EU. Safe to run again.

alter table exercises add column if not exists place text;
alter table exercises drop constraint if exists exercises_place_check;
alter table exercises add constraint exercises_place_check check (place is null or place in ('free', 'machine', 'home'));

-- 1. the 15 that already exist: Giorgi's text, group and label
update exercises e set muscle_group = v.grp, place = v.place, name_ka = v.name_ka, instructions = v.instr, instructions_ka = v.instr_ka
from (values
  ('Dumbbell bench press', 'Chest', 'free', 'ჰანტელებით წოლით წნევა',
   'Lie on a flat bench with a dumbbell in each hand above your chest. Lower them slowly to the sides of your chest, then press back up. Keep your feet flat on the floor and squeeze your shoulder blades together.',
   'დაწექი ბრტყელ სკამზე, ჰანტელები მკერდის თავზე. ნელა ჩამოუშვი მკერდის გვერდებამდე და ისევ ზემოთ აწიე. ფეხები იატაკზე გქონდეს, ბეჭები ერთმანეთისკენ მიჭერილი.'),
  ('Push-up', 'Chest', 'home', 'აზიდვა იატაკიდან',
   'Put your hands a bit wider than your shoulders and keep your body straight from head to heels. Lower your chest close to the floor, then push back up. If it’s too hard, do it on your knees.',
   'ხელები მხრებზე ოდნავ განიერად, სხეული თავიდან ქუსლებამდე სწორ ხაზზე. მკერდი ჩაუშვი იატაკთან ახლოს და ისევ აიწიე. თუ რთულია, გააკეთე მუხლებზე დაყრდნობით.'),
  ('Lat pulldown', 'Back', 'machine', 'ზედა ბლოკის მიზიდვა',
   'Sit down and hold the bar wider than your shoulders. Pull it down to your upper chest, then let it go up slowly. Don’t lean far back, and never pull the bar behind your neck.',
   'დაჯექი, ღერო მხრებზე განიერად დაიჭირე. ჩამოსწიე მკერდის ზედა ნაწილამდე, შემდეგ ნელა აუშვი. ძალიან უკან არ გადაიწიო და ღერო კისრის უკან არ ჩამოსწიო.'),
  ('Dumbbell shoulder press', 'Shoulders', 'free', 'ჰანტელების წნევა თავს ზემოთ',
   'Sit or stand with the dumbbells at shoulder height and your palms facing forward. Press straight up until your arms are almost straight, then lower them back to your shoulders. Keep your stomach tight and don’t arch your lower back.',
   'დაჯექი ან დადექი, ჰანტელები მხრების სიმაღლეზე, ხელისგულები წინ. აწიე პირდაპირ ზემოთ, სანამ ხელები თითქმის გაიშლება, შემდეგ ჩამოუშვი მხრებამდე. მუცელი დაჭიმული გქონდეს, წელი არ მოხარო.'),
  ('Dumbbell biceps curl', 'Biceps', 'free', 'ჰანტელით ბიცეფსის მოხრა',
   'Stand with the dumbbells at your sides and your palms facing forward. Bend your elbows to curl the dumbbells up to your shoulders, then lower them slowly. Keep your elbows next to your body and don’t swing.',
   'დადექი, ჰანტელები გვერდებზე, ხელისგულები წინ. იდაყვები მოხარე და ჰანტელები მხრებისკენ აწიე, შემდეგ ნელა ჩაუშვი. იდაყვები სხეულთან დარჩეს, არ გაიქნიო.'),
  ('Cable curl', 'Biceps', 'machine', 'ბლოკზე ბიცეფსის მოხრა',
   'Stand facing a low cable with a straight bar. Curl it up to your chest, squeeze, then lower it slowly. The cable keeps the muscle working the whole time.',
   'დადექი ქვედა ბლოკის წინ, სწორი ღეროთი. მოხარე მკერდამდე, დაჭიმე და ნელა ჩაუშვი. ბლოკი კუნთს მთელი მოძრაობის განმავლობაში დაჭიმულს ტოვებს.'),
  ('Overhead dumbbell extension', 'Triceps', 'free', 'ჰანტელის გაშლა თავს უკნიდან',
   'Hold one dumbbell with both hands above your head. Bend your elbows to lower it behind your head, then straighten your arms. Keep your elbows pointing forward and close to your head.',
   'ერთი ჰანტელი ორივე ხელით დაიჭირე თავს ზემოთ. იდაყვების მოხრით ჩაუშვი თავს უკან, შემდეგ ხელები გაშალე. იდაყვები წინ იყურებოდეს, თავთან ახლოს.'),
  ('Triceps rope pushdown', 'Triceps', 'machine', 'ბლოკზე ტრიცეფსის დაწევა',
   'Stand at a high cable with a rope or bar, elbows at your sides. Push down until your arms are straight, then let it come back up slowly. Only your forearms should move.',
   'დადექი ზედა ბლოკთან თოკით ან ღეროთი, იდაყვები გვერდებზე. დასწიე ქვემოთ, სანამ ხელები გაიშლება, შემდეგ ნელა აუშვი. მოძრაობს მხოლოდ წინამხრები.'),
  ('Bench dip', 'Triceps', 'home', 'სკამზე ბიძგები (დიპსი)',
   'Sit on the edge of a stable chair with your hands next to your hips. Slide forward off the seat and bend your elbows to lower your body, then push back up. Keep your back close to the chair.',
   'დაჯექი მყარი სკამის კიდეზე, ხელები მენჯის გვერდით. წინ გადმოიწიე, იდაყვები მოხარე და სხეული ჩაუშვი, შემდეგ ისევ აიწიე. ზურგი სკამთან ახლოს გქონდეს.'),
  ('Leg press', 'Quads', 'machine', 'ფეხის პრესი',
   'Sit with your back flat and your feet shoulder-width apart on the platform. Lower the platform until your knees are at about 90°, then push it back up. Don’t lock your knees at the top.',
   'დაჯექი, ზურგი მიკრული, ფეხები პლატფორმაზე მხრების სიგანეზე. პლატფორმა ჩამოუშვი, სანამ მუხლები დაახლოებით 90°-ზე მოიხრება, შემდეგ უკან აწიე. ზემოთ მუხლები ბოლომდე არ გაჭიმო.'),
  ('Romanian deadlift', 'Hamstrings', 'free', 'რუმინული დედლიფტი',
   'Hold dumbbells or a barbell in front of your thighs. Push your hips back with a flat back and slightly bent knees, and lower the weight to mid-shin until you feel a stretch. Stand up by squeezing your glutes.',
   'ჰანტელები ან შტანგი ბარძაყების წინ დაიჭირე. მენჯი უკან გაწიე, ზურგი სწორი, მუხლები ოდნავ მოხრილი. წონა წვივის შუამდე ჩაუშვი, სანამ ბარძაყის უკან დაჭიმვას იგრძნობ. დუნდულოების დაჭიმვით წამოდექი.'),
  ('Hip thrust', 'Glutes', 'free', 'შტანგით მენჯის აწევა (ჰიპ თრასტი)',
   'Rest your upper back on a bench with the bar across your hips (use a pad). Push through your heels and lift your hips until your body is straight from knees to shoulders. Squeeze your glutes at the top for 1 second.',
   'ზურგის ზედა ნაწილი სკამზე მიაყრდენი, შტანგი მენჯზე (რბილი ბალიშით). ქუსლებით დააწექი და მენჯი აწიე, სანამ სხეული მუხლებიდან მხრებამდე სწორი გახდება. ზემოთ დუნდულოები 1 წამით დაჭიმე.'),
  ('Cable glute kickback', 'Glutes', 'machine', 'ბლოკზე ფეხის უკან გაწევა',
   'Attach an ankle strap to a low cable and hold onto the machine. Push your leg straight back without arching your lower back, then bring it back slowly.',
   'ქვედა ბლოკზე კოჭის სამაგრი დაიმაგრე და ტრენაჟორს ჩაეჭიდე. ფეხი პირდაპირ უკან გაწიე ისე, რომ წელი არ მოხარო, შემდეგ ნელა დააბრუნე.'),
  ('Glute bridge', 'Glutes', 'home', 'დუნდულოს ხიდი',
   'Lie on your back with your knees bent and your feet flat on the floor. Push through your heels to lift your hips, squeeze, then lower. To make it harder, use one leg or put a backpack on your hips.',
   'დაწექი ზურგზე, მუხლები მოხრილი, ტერფები იატაკზე. ქუსლებით დააწექი და მენჯი აწიე, დაჭიმე, შემდეგ ჩაუშვი. გასართულებლად გააკეთე ერთ ფეხზე ან მენჯზე ზურგჩანთით.'),
  ('Plank', 'Core', 'home', 'პლანკა',
   'Rest on your forearms and toes with your body straight from head to heels. Squeeze your stomach and glutes, and don’t let your hips drop or rise. Hold for 20–60 seconds.',
   'დაეყრდენი წინამხრებს და ფეხის თითებს, სხეული თავიდან ქუსლებამდე სწორი. მუცელი და დუნდულოები დაჭიმე, მენჯი არ ჩაუშვა და არ აწიო. გააჩერე 20–60 წამი.')
) as v(name, grp, place, name_ka, instr, instr_ka)
where e.coach_id is null and e.name = v.name;

-- 2. the 15 new ones (skipped if already added)
insert into exercises (coach_id, name, muscle_group, place, name_ka, instructions, instructions_ka)
select null, v.name, v.grp, v.place, v.name_ka, v.instr, v.instr_ka
from (values
  ('Pec deck (butterfly)', 'Chest', 'machine', 'ბატერფლაი (მკერდის ტრენაჟორი)',
   'Sit with your back against the pad and your arms open at chest height. Bring the handles together in front of you, squeeze your chest for 1 second, then open slowly. Don’t let your arms go too far back.',
   'დაჯექი, ზურგი მიაკარი საზურგეს, ხელები გაშალე მკერდის სიმაღლეზე. სახელურები წინ შეაერთე, მკერდი 1 წამით დაჭიმე და ნელა გაშალე. ხელები ძალიან უკან არ გაიტანო.'),
  ('Bent-over dumbbell row', 'Back', 'free', 'ჰანტელების მიზიდვა დახრილ მდგომარეობაში',
   'Bend forward at the hips with a flat back and let the dumbbells hang. Pull them to your lower ribs with your elbows close to your body, then lower them slowly. Don’t round your back.',
   'მენჯიდან წინ დაიხარე, ზურგი სწორი, ჰანტელები ჩამოკიდებული. მიიზიდე ნეკნების ქვედა ნაწილისკენ, იდაყვები სხეულთან ახლოს, შემდეგ ნელა ჩაუშვი. ზურგი არ მოხარო.'),
  ('Backpack row', 'Back', 'home', 'ზურგჩანთით მიზიდვა',
   'Fill a backpack with books or water bottles. Bend forward with a flat back and pull the bag to your stomach, squeezing your shoulder blades together. Lower it slowly.',
   'ზურგჩანთა გაავსე წიგნებით ან წყლის ბოთლებით. სწორი ზურგით წინ დაიხარე და ჩანთა მუცლისკენ მიიზიდე, ბეჭები ერთმანეთს მიუახლოვე. ნელა ჩაუშვი.'),
  ('Cable lateral raise', 'Shoulders', 'machine', 'ბლოკზე ხელის გვერდზე აწევა',
   'Stand side-on to a low cable and hold the handle with your far hand. Raise your arm out to the side up to shoulder height, then lower it slowly. Use a light weight and keep your elbow slightly bent.',
   'დადექი ქვედა ბლოკის გვერდით, სახელური დაიჭირე შორეული ხელით. ხელი გვერდზე აწიე მხრის სიმაღლემდე და ნელა ჩამოუშვი. აიღე მსუბუქი წონა, იდაყვი ოდნავ მოხრილი.'),
  ('Pike push-up', 'Shoulders', 'home', 'პაიკ აზიდვა',
   'Start in a push-up position, then walk your feet toward your hands so your hips go up high, like an upside-down “V”. Bend your elbows to lower your head toward the floor, then push back up.',
   'დადექი აზიდვის პოზაში, ფეხები ხელებთან მიიტანე ისე, რომ მენჯი მაღლა აიწიოს (შებრუნებული „V“). იდაყვები მოხარე, თავი იატაკისკენ ჩაუშვი და ისევ აიწიე.'),
  ('Backpack curl', 'Biceps', 'home', 'ზურგჩანთით ბიცეფსის მოხრა',
   'Hold a loaded backpack by the top handle. Curl it up like a dumbbell, then lower it slowly. Add more books to make it harder.',
   'დატვირთული ზურგჩანთა დაიჭირე ზედა სახელურით. მოხარე ჰანტელივით და ნელა ჩაუშვი. გასართულებლად მეტი წიგნი ჩადე.'),
  ('Barbell back squat', 'Quads', 'free', 'შტანგით ჩაჯდომა (ბუქნი)',
   'Put the bar on your upper back with your feet shoulder-width apart. Sit down and back as if into a chair until your thighs are about parallel to the floor, then stand up. Keep your chest up and your knees pointing the same way as your toes.',
   'შტანგი ზურგის ზედა ნაწილზე, ფეხები მხრების სიგანეზე. ჩაჯექი უკან, თითქოს სკამზე ჯდები, სანამ ბარძაყები იატაკის პარალელური გახდება, შემდეგ წამოდექი. მკერდი მაღლა, მუხლები თითების მიმართულებით.'),
  ('Bulgarian split squat', 'Quads', 'home', 'ბულგარული ჩაჯდომა',
   'Put one foot behind you on a chair or sofa. Lower your back knee toward the floor, then push up through your front heel. Do all the reps, then switch legs.',
   'ერთი ფეხი უკან სკამზე ან დივანზე დადე. უკანა მუხლი იატაკისკენ ჩაუშვი და წინა ფეხის ქუსლით აიწიე. ჯერ ყველა გამეორება გააკეთე, შემდეგ ფეხი შეცვალე.'),
  ('Lying leg curl', 'Hamstrings', 'machine', 'ფეხის მოხრა წოლით (ტრენაჟორზე)',
   'Lie face down with the pad just above your heels. Curl your heels toward your glutes, pause, then lower slowly. Keep your hips pressed into the bench.',
   'დაწექი მუცლით, ბალიში ქუსლებს ზემოთ. ქუსლები დუნდულოებისკენ მოხარე, შეჩერდი და ნელა ჩაუშვი. მენჯი სკამზე მიჭერილი გქონდეს.'),
  ('Towel leg curl', 'Hamstrings', 'home', 'პირსახოცით ფეხის მოხრა',
   'Lie on your back on a smooth floor with your heels on a towel. Lift your hips into a bridge, bend your knees to pull the towel toward you, then slide it back out slowly.',
   'დაწექი ზურგზე გლუვ იატაკზე, ქუსლები პირსახოცზე. მენჯი ხიდივით აწიე, მუხლების მოხრით პირსახოცი შენკენ მოსწიე, შემდეგ ნელა გააცურე უკან.'),
  ('Standing dumbbell calf raise', 'Calves', 'free', 'ჰანტელებით თითებზე აწევა',
   'Hold the dumbbells and stand with the front of your feet on a weight plate or step. Rise up on your toes as high as you can and pause. Then lower your heels below the step to stretch.',
   'ჰანტელები ხელში, დადექი ისე, რომ ტერფის წინა ნაწილი დისკზე ან საფეხურზე იყოს. თითებზე რაც შეიძლება მაღლა აიწიე და შეჩერდი. შემდეგ ქუსლები საფეხურს ქვემოთ ჩაუშვი.'),
  ('Seated calf raise', 'Calves', 'machine', 'თითებზე აწევა მჯდომარე (ტრენაჟორზე)',
   'Sit with the pad on your lower thighs and the front of your feet on the platform. Lift your heels, hold for 1 second, then lower slowly. This one trains the deeper calf muscle.',
   'დაჯექი, ბალიში ბარძაყების ქვედა ნაწილზე, ტერფის წინა ნაწილი პლატფორმაზე. ქუსლები აწიე, 1 წამი გააჩერე, ნელა ჩაუშვი. ეს ვარჯიში წვივის ღრმა კუნთს ავარჯიშებს.'),
  ('Single-leg calf raise', 'Calves', 'home', 'ერთ ფეხზე თითებზე აწევა',
   'Stand on one foot on a stair and hold the wall for balance. Rise up on your toes, then lower your heel below the step. Do all the reps, then switch feet.',
   'ერთ ფეხზე დადექი კიბის საფეხურზე, წონასწორობისთვის კედელს მოეჭიდე. თითებზე აიწიე, შემდეგ ქუსლი საფეხურს ქვემოთ ჩაუშვი. ყველა გამეორების შემდეგ ფეხი შეცვალე.'),
  ('Russian twist', 'Core', 'free', 'რუსული ტვისტი ჰანტელით',
   'Sit with your knees bent and lean back a little with a straight back. Hold a dumbbell and turn your body from side to side, bringing it next to each hip. Move slowly and turn with your chest, not only your arms.',
   'დაჯექი, მუხლები მოხრილი, სწორი ზურგით ოდნავ უკან გადაიხარე. ჰანტელი ხელში დაიჭირე და სხეული ხან ერთ, ხან მეორე მხარეს შეაბრუნე, მენჯის გვერდამდე. ნელა იმოძრავე, მკერდით შეტრიალდი და არა მარტო ხელებით.'),
  ('Cable crunch', 'Core', 'machine', 'ბლოკზე მუცლის მოხრა მუხლებზე',
   'Kneel facing a high cable and hold the rope next to your head. Curl your body down so your elbows move toward your knees. Use your stomach muscles, not your arms, then come back up slowly.',
   'დაიჩოქე ზედა ბლოკის წინ, თოკი თავის გვერდებზე დაიჭირე. სხეული ქვემოთ მოხარე, იდაყვები მუხლებისკენ მიიტანე. იმუშავე მუცლის კუნთებით და არა ხელებით, შემდეგ ნელა დაბრუნდი.')
) as v(name, grp, place, name_ka, instr, instr_ka)
where not exists (select 1 from exercises x where x.coach_id is null and x.name = v.name);

-- 3. the other old starter exercises: label, and the leg ones into the new groups
update exercises e set place = v.place, muscle_group = coalesce(v.grp, e.muscle_group)
from (values
  ('Goblet squat', 'free', 'Quads'),
  ('Walking lunge', 'free', 'Quads'),
  ('Barbell bench press', 'free', null),
  ('Incline dumbbell press', 'free', null),
  ('Seated cable row', 'machine', null),
  ('Dumbbell row', 'free', null),
  ('Pull-up', 'free', null),
  ('Lateral raise', 'free', null),
  ('Face pull', 'machine', null),
  ('Reverse dumbbell fly', 'free', null),
  ('Barbell curl', 'free', null),
  ('Hammer curl', 'free', null),
  ('Lying triceps extension', 'free', null),
  ('Hip abduction machine', 'machine', null),
  ('Hanging knee raise', 'free', null),
  ('Dead bug', 'home', null),
  ('Side plank', 'home', null)
) as v(name, place, grp)
where e.coach_id is null and e.name = v.name;

notify pgrst, 'reload schema';

-- check: should show 47 starter exercises, every one with a label, and no 'Legs' left
-- select muscle_group, place, count(*) from exercises where coach_id is null group by 1, 2 order by 1, 2;
