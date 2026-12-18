import { LEGAL, type LegalDoc } from '../lib/legal'

// Privacy policy, English and Georgian side by side (long legal text lives here, not in ka.ts).
// Word for word the lawyer-checked text, docs/PockFit legal pages - lawyer checked.docx
// (2026-11-15). Do not reword: change only together with the lawyer. The Apple Health lines were added
// 2026-12-05 at Giorgi's request, before the lawyer's check (needed for the App Store). Business details (name, ID, address, email, site) come from LEGAL.
const L = LEGAL

export const privacyEn: LegalDoc = {
  title: `Privacy policy`,
  intro: `PockFit helps fitness coaches and the people they train. This page explains what personal data we keep, why, who can see it, and what you can do about it. We wrote it in plain words on purpose.`,
  sections: [
    {
      title: `Who we are`,
      text: [
        `PockFit is run by ${L.ownerEn}, registered in Georgia. We are the "controller" of your data: we decide how the app uses it.`,
        `Questions or requests about your data: ${L.email}.`,
      ],
    },
    {
      title: `What we keep`,
      text: [
        `Account: your name, email, password (stored scrambled, we can never read it), whether you are a coach or a trainee, your language, and that you confirmed you are 16 or older, accepted the Terms of use and this Privacy policy, and gave consent for health-related data (each with the date).`,
        `Coaches: profile photo, headline, bio, certificates, sign-up answers (experience, certificate, social link), exercises and videos you add, programs, calendar sessions, session packs, messages and automatic nudges. If you show yourself in "Find a coach": your listing (city and area, how you train, prices, languages, specialties) and before & after photos you add.`,
        `Trainees: workouts and sets, body weight and measurements, progress photos, food log and nutrition targets, water, habits, activities (type, minutes, estimated calories), goals, exercise notes, chat messages, your body goal, reviews you write, and your Plates points.`,
        `Billing (coaches): your plan, level, number of active clients, payment dates, amounts and status, discount codes used. We do not keep card numbers: Flitt keeps them.`,
        `Purchases (trainees): the program you bought, its price, date and status. We do not keep card details: Flitt keeps them.`,
        `Phone notifications: if you turn them on, a technical address for your phone so we can send them.`,
        `Reports and blocks you make in messages, so we can stop misuse.`,
        `Technical logs: when you use the app, our hosting and database services automatically record technical data such as your IP address, browser type and the time of each request. We use it only to keep the app secure and fix errors, and it is deleted after a short time.`,
      ],
    },
    {
      title: `Health-related data`,
      text: [
        `Weight, body measurements, progress and before & after photos, food logs and activities can tell something about your health, so the law treats them with extra care. We only keep them because you (or your coach, with your agreement) add them, and only to run the coaching.`,
        `We ask for your explicit consent for this separately, with its own tick box, before you add this data, and we save the date. You can take it back any time by deleting the data or your account, or by writing to us.`,
        `Apple Health (iPhone app only): if you tap Connect, the app reads only your step count from Apple Health, after Apple's own permission screen. The Steps screen reads it on your phone and does not send it to us. If you have a Steps habit, your daily step count is saved in that habit, like a number you type in, so you and your coach can see it. We never write to Apple Health, never use this data for advertising or marketing, never sell it and never share it with anyone else. You can stop it any time in the iPhone's Settings → Health → Data Access & Devices → PockFit.`,
        `The app is for fitness, not medicine. Please do not upload medical records.`,
      ],
    },
    {
      title: `Why we use it (and the legal reason)`,
      text: [
        `To run the app for you: show your programs, save your workouts and food, let you and your coach talk, show coaches in "Find a coach" (contract).`,
        `Health-related data: your explicit consent (see above).`,
        `To keep the app safe: approve new coaches, look at reports, block misuse, keep technical logs, fix errors (legitimate interest).`,
        `To send phone notifications you turned on (consent; turn them off any time in Profile).`,
        `To send emails the app needs, like password reset (contract). We send no marketing emails.`,
        `Billing: charging your plan and keeping payment records as the tax law requires (contract and legal duty).`,
        `We do not sell your data, show ads, track you across other sites, or use your data to train AI.`,
      ],
    },
    {
      title: `Who can see your data`,
      text: [
        `A trainee's data: only the trainee and their current coach (and a former coach, for the time you trained together; see below). Other coaches and trainees never see it, except reviews you write and before & after photos you agreed to show (see below).`,
        `A trainee with no coach: only the trainee. When you join a coach, that coach sees what you log from then on, plus your exercise notes. Anything else you logged before joining, including food, stays private to you.`,
        `When coaching ends, the old coach keeps seeing what was logged while you trained together, but nothing new.`,
        `Coaches in "Find a coach": your listing, profile photo, before & after photos and reviews are shown to logged-in trainees who have no coach.`,
        `Trainees' before & after photos: your coach may show them in "Find a coach" only if you agreed. Logged-in trainees who have no coach can then see them. You can ask your coach or us to remove them at any time.`,
        `Reviews: your stars and comment are shown on your coach's page with your first name and the first letter of your last name, or as "Client" if you choose.`,
        `Consultations with a program author: the author sees only your name and the consultation chat. The author does not see your workouts, food, weight or photos.`,
        `Program ratings: your plates rating and comment are shown on the program page with your first name and the first letter of your last name (or as "User"); comments are published after the admin checks them.`,
        `PockFit rating: if you rate PockFit itself (1–5 plates and an optional comment), we use it to improve PockFit. Every rating counts, without names, in the average shown on our website. Your comment and first name are shown on the website only if you allow it; you can change or withdraw this any time in Settings → My PockFit rating.`,
        `Profile photos are public, like a photo on a website. Progress photos and workout videos are private and open through links that stop working after one hour.`,
        `Our admin sees accounts and numbers only (names, emails, how many clients a coach has, plan and payment status), to approve coaches, handle billing and stop misuse. The admin can hide reported photos. The admin never sees food logs, weights, progress photos or chats, except content that someone reported, which the admin sees only to handle the report.`,
      ],
    },
    {
      title: `Services we use`,
      text: [
        `Supabase: database, login and file storage (servers in Frankfurt, Germany).`,
        `Vercel: hosting the app, sending phone notifications, and counting website visits without cookies (anonymous visit statistics).`,
        `Resend: sends the app's automatic emails, like password reset (EU servers).`,
        `domenebi.ge: our domain and our email inbox (${L.email}).`,
        `Flitt (a licensed payment service provider in Georgia): processes card payments and refunds for coaches and trainees and keeps the card details.`,
        `Open Food Facts: when you search packaged foods online or scan a barcode, the search words or barcode are sent to Open Food Facts. Your name, email and logs are not sent.`,
        `The push service of your phone or browser (Apple, Google, Mozilla or Microsoft): it delivers phone notifications if you turn them on.`,
        `Supabase, Vercel and Resend only process data for us and must keep it safe. Flitt also keeps payment data under its own legal duties as a licensed payment provider. Some of them may store data outside Georgia and the EU (for example in the USA); when that happens they use the legal safeguards the law requires, such as standard contractual clauses.`,
      ],
    },
    {
      title: `How long we keep it`,
      text: [
        `Until you (or your coach, for coaching data) delete it, or until you delete your account.`,
        `Deleting a coach account deletes that coach's programs, exercises and coaching records. Trainee accounts stay, together with what trainees logged themselves (workouts, food, weight, photos).`,
        `Payment records are kept as long as the tax law requires, even after you delete your account.`,
      ],
    },
    {
      title: `Your rights`,
      text: [
        `See and copy your data: Profile -> "Download my data" gives you a file with all of it.`,
        `Correct it: change it in the app, or ask us.`,
        `Delete it: Profile -> "Delete my account" deletes your account and data right away, except payment records we must keep by tax law (see above).`,
        `Take back consent, object, or limit how we use your data: write to us.`,
        `We answer within 10 working days. You can also complain to the State Audit Office of Georgia (sao.ge), which supervises personal data protection, or to the data protection authority in your EU country.`,
      ],
    },
    {
      title: `Age`,
      text: [
        `You must be 16 or older to use PockFit. We do not knowingly keep data of younger children; if we find it, we delete it.`,
      ],
    },
    {
      title: `Security`,
      text: [
        `Data travels encrypted (https). Database rules let each person reach only their own data, and private files open only through short-lived links. No system is perfect: if something goes wrong that puts your data at risk, we will tell you and the authorities as the law requires.`,
      ],
    },
    {
      title: `Changes`,
      text: [
        `If we change this policy, we update the date and tell you in the app when the change matters.`,
      ],
    },
  ],
}

export const privacyKa: LegalDoc = {
  title: `კონფიდენციალურობის პოლიტიკა`,
  intro: `PockFit ეხმარება ფიტნეს მწვრთნელებს და მათ მოვარჯიშეებს. ამ გვერდზე მარტივად გიხსნით, რა პერსონალურ მონაცემებს ვინახავთ, რატომ, ვინ ხედავს მათ და რისი გაკეთება შეგიძლიათ.`,
  sections: [
    {
      title: `ვინ ვართ`,
      text: [
        `PockFit-ს მართავს ${L.ownerKa}, რეგისტრირებული საქართველოში. ჩვენ ვართ თქვენი მონაცემების დამმუშავებელი: ჩვენ ვწყვეტთ, როგორ იყენებს მათ აპი.`,
        `კითხვები ან მოთხოვნები თქვენს მონაცემებზე: ${L.email}.`,
      ],
    },
    {
      title: `რას ვინახავთ`,
      text: [
        `ანგარიში: სახელი, ელფოსტა, პაროლი (დაშიფრული სახით, ჩვენ მას ვერასდროს ვხედავთ), მწვრთნელი ხართ თუ მოვარჯიშე, ენა, და ის, რომ დაადასტურეთ 16 წლის ან უფროსი ასაკი, დაეთანხმეთ გამოყენების წესებს და ამ პოლიტიკას და მოგვეცით თანხმობა ჯანმრთელობასთან დაკავშირებული მონაცემების დამუშავებაზე (თითოეული თარიღით).`,
        `მწვრთნელები: პროფილის ფოტო, სათაური, ბიო, სერტიფიკატები, რეგისტრაციის პასუხები (გამოცდილება, სერტიფიკატი, სოციალური ბმული), თქვენ მიერ დამატებული სავარჯიშოები და ვიდეოები, პროგრამები, კალენდრის სესიები, სესიების პაკეტები, ჩატის შეტყობინებები და ავტომატური შეხსენებები. თუ თავს „მწვრთნელის პოვნაში“ აჩვენებთ: თქვენი განცხადება (ქალაქი და უბანი, ვარჯიშის ფორმა, ფასები, ენები, სპეციალიზაცია) და თქვენ მიერ დამატებული ფოტოები „მანამდე და შემდეგ“.`,
        `მოვარჯიშეები: ვარჯიშები და სეტები, წონა და სხეულის ზომები, პროგრესის ფოტოები, კვების დღიური და კვების მიზნები, წყალი, ჩვევები, აქტივობები (სახეობა, წუთები, მიახლოებითი კალორიები), მიზნები, ჩანაწერები სავარჯიშოებზე, ჩატი, სხეულის მიზანი, თქვენ მიერ დაწერილი შეფასებები და თქვენი Plates ქულები.`,
        `გადახდები (მწვრთნელები): თქვენი პაკეტი, დონე, აქტიური კლიენტების რაოდენობა, გადახდის თარიღები, თანხები და სტატუსი, გამოყენებული ფასდაკლების კოდები. ბარათის ნომრებს არ ვინახავთ: მათ ინახავს Flitt.`,
        `შესყიდვები (მოვარჯიშეები): შეძენილი პროგრამა, ფასი, თარიღი და სტატუსი. ბარათის მონაცემებს არ ვინახავთ: მათ ინახავს Flitt.`,
        `ტელეფონის შეტყობინებები: თუ ჩართავთ, თქვენი ტელეფონის ტექნიკური მისამართი, რომ შეტყობინება გამოგიგზავნოთ.`,
        `ჩატში თქვენ მიერ გაკეთებული რეპორტები და დაბლოკვები, ბოროტად გამოყენების შესაჩერებლად.`,
        `ტექნიკური ჩანაწერები (ლოგები): აპის გამოყენებისას ჩვენი ჰოსტინგისა და მონაცემთა ბაზის სერვისები ავტომატურად აღრიცხავენ ტექნიკურ მონაცემებს, როგორიცაა თქვენი IP მისამართი, ბრაუზერის ტიპი და თითოეული მოთხოვნის დრო. მათ ვიყენებთ მხოლოდ აპის უსაფრთხოებისა და შეცდომების გასწორებისთვის და ისინი მოკლე დროში იშლება.`,
      ],
    },
    {
      title: `ჯანმრთელობასთან დაკავშირებული მონაცემები`,
      text: [
        `წონა, სხეულის ზომები, პროგრესისა და „მანამდე და შემდეგ“ ფოტოები, კვების დღიური და აქტივობები შეიძლება რაღაცას ამბობდეს თქვენს ჯანმრთელობაზე, ამიტომ კანონი მათ განსაკუთრებულ დაცვას ითხოვს. მათ მხოლოდ იმიტომ ვინახავთ, რომ თქვენ (ან თქვენი მწვრთნელი, თქვენი თანხმობით) ამატებთ, და მხოლოდ ვარჯიშის პროცესისთვის.`,
        `ამაზე აშკარა თანხმობას ცალკე გთხოვთ, საკუთარი მოსანიშნი ველით, სანამ ამ მონაცემებს დაამატებთ, და თანხმობის თარიღს ვინახავთ. თანხმობის გაუქმება ნებისმიერ დროს შეგიძლიათ მონაცემების ან ანგარიშის წაშლით, ან ჩვენთვის მოწერით.`,
        `Apple Health (მხოლოდ iPhone-ის აპში): თუ „დაკავშირებას“ დააჭერთ, აპი Apple Health-დან მხოლოდ თქვენი ნაბიჯების რაოდენობას კითხულობს, Apple-ის საკუთარი ნებართვის ეკრანის შემდეგ. ნაბიჯების ეკრანი მათ თქვენს ტელეფონზე კითხულობს და ჩვენ არ გვიგზავნის. თუ ნაბიჯების ჩვევა გაქვთ, დღის ნაბიჯები ამ ჩვევაში ინახება, ისევე როგორც ხელით შეყვანილი რიცხვი, რომ თქვენ და თქვენმა მწვრთნელმა დაინახოთ. Apple Health-ში არასდროს ვწერთ, ამ მონაცემებს არასდროს ვიყენებთ რეკლამისა თუ მარკეტინგისთვის, არ ვყიდით და არავის ვუზიარებთ. გაჩერება ნებისმიერ დროს შეგიძლიათ iPhone-ის პარამეტრებში → Health → Data Access & Devices → PockFit.`,
        `აპი ფიტნესისთვისაა და არა მედიცინისთვის. გთხოვთ, სამედიცინო დოკუმენტები არ ატვირთოთ.`,
      ],
    },
    {
      title: `რისთვის ვიყენებთ (და სამართლებრივი საფუძველი)`,
      text: [
        `აპის მუშაობისთვის: პროგრამების ჩვენება, ვარჯიშისა და კვების შენახვა, თქვენი და მწვრთნელის მიმოწერა, მწვრთნელების ჩვენება „მწვრთნელის პოვნაში“ (ხელშეკრულება).`,
        `ჯანმრთელობასთან დაკავშირებული მონაცემები: თქვენი აშკარა თანხმობა (იხ. ზემოთ).`,
        `აპის უსაფრთხოებისთვის: ახალი მწვრთნელების დადასტურება, რეპორტების განხილვა, ბოროტად გამოყენების შეჩერება, ტექნიკური ჩანაწერების შენახვა, შეცდომების გასწორება (ლეგიტიმური ინტერესი).`,
        `თქვენ მიერ ჩართული ტელეფონის შეტყობინებებისთვის (თანხმობა; გამორთვა ნებისმიერ დროს შეგიძლიათ პროფილში).`,
        `აპისთვის საჭირო წერილებისთვის, მაგალითად პაროლის აღდგენა (ხელშეკრულება). სარეკლამო წერილებს არ ვგზავნით.`,
        `გადახდები: პაკეტის გადახდა და გადახდის ჩანაწერების შენახვა, როგორც საგადასახადო კანონი ითხოვს (ხელშეკრულება და კანონისმიერი ვალდებულება).`,
        `თქვენს მონაცემებს არ ვყიდით, რეკლამას არ ვაჩვენებთ, სხვა საიტებზე არ გადევნებთ თვალს და ხელოვნური ინტელექტის გასაწვრთნელად არ ვიყენებთ.`,
      ],
    },
    {
      title: `ვინ ხედავს თქვენს მონაცემებს`,
      text: [
        `მოვარჯიშის მონაცემებს ხედავს მხოლოდ თავად მოვარჯიშე და მისი ამჟამინდელი მწვრთნელი (და ყოფილი მწვრთნელი — ერთად ვარჯიშის პერიოდის მონაცემებს; იხ. ქვემოთ). სხვა მწვრთნელები და მოვარჯიშეები მათ ვერასდროს ხედავენ, გარდა თქვენ მიერ დაწერილი შეფასებებისა და იმ ფოტოებისა „მანამდე და შემდეგ“, რომელთა ჩვენებაზეც დათანხმდით (იხ. ქვემოთ).`,
        `მოვარჯიშე მწვრთნელის გარეშე: მხოლოდ თავად. მწვრთნელთან შეერთებისას მწვრთნელი ხედავს იმას, რასაც მას შემდეგ ჩაწერთ, და თქვენს ჩანაწერებს სავარჯიშოებზე. შეერთებამდე ჩაწერილი ყველაფერი დანარჩენი, მათ შორის კვება, მხოლოდ თქვენთვის რჩება.`,
        `ვარჯიშის დასრულების შემდეგ ყოფილი მწვრთნელი ხედავს იმას, რაც ერთად ვარჯიშისას ჩაიწერა, მაგრამ ახალს — არა.`,
        `მწვრთნელები „მწვრთნელის პოვნაში“: თქვენი განცხადება, პროფილის ფოტო, ფოტოები „მანამდე და შემდეგ“ და შეფასებები ჩანს აპში შესული იმ მოვარჯიშეებისთვის, რომლებსაც მწვრთნელი არ ჰყავთ.`,
        `მოვარჯიშეების ფოტოები „მანამდე და შემდეგ“: მწვრთნელს შეუძლია ისინი „მწვრთნელის პოვნაში“ აჩვენოს მხოლოდ თქვენი თანხმობით. ასეთ შემთხვევაში მათ ხედავენ აპში შესული მოვარჯიშეები, რომლებსაც მწვრთნელი არ ჰყავთ. ნებისმიერ დროს შეგიძლიათ მათი წაშლა მოითხოვოთ მწვრთნელისგან ან ჩვენგან.`,
        `შეფასებები: თქვენი ვარსკვლავები და კომენტარი ჩანს მწვრთნელის გვერდზე თქვენი სახელით და გვარის პირველი ასოთი, ან „კლიენტად“, თუ ასე აირჩევთ.`,
        `პროგრამის ავტორთან კონსულტაცია: ავტორი ხედავს მხოლოდ თქვენს სახელს და კონსულტაციის მიმოწერას. თქვენს ვარჯიშებს, კვებას, წონას და ფოტოებს ავტორი არ ხედავს.`,
        `პროგრამის შეფასება: თეფშებით შეფასება და კომენტარი ჩანს პროგრამის გვერდზე თქვენი სახელით და გვარის პირველი ასოთი (ან „მომხმარებელი“); კომენტარი ქვეყნდება ადმინის შემოწმების შემდეგ.`,
        `PockFit-ის შეფასება: თუ თავად PockFit-ს შეაფასებთ (1–5 დისკი და, სურვილისამებრ, კომენტარი), მას PockFit-ის გასაუმჯობესებლად ვიყენებთ. ყველა შეფასება, სახელების გარეშე, ითვლება ჩვენს ვებგვერდზე ნაჩვენებ საშუალო ქულაში. თქვენი კომენტარი და სახელი ვებგვერდზე ჩანს მხოლოდ თქვენი თანხმობით; ამის შეცვლა ან გაუქმება ნებისმიერ დროს შეგიძლიათ: პარამეტრები → ჩემი შეფასება.`,
        `პროფილის ფოტოები საჯაროა, როგორც ფოტო ვებგვერდზე. პროგრესის ფოტოები და ვარჯიშის ვიდეოები პირადია და იხსნება ბმულით, რომელიც ერთ საათში წყვეტს მუშაობას.`,
        `ჩვენი ადმინისტრატორი ხედავს მხოლოდ ანგარიშებს და რიცხვებს (სახელები, ელფოსტები, რამდენი კლიენტი ჰყავს მწვრთნელს, პაკეტი და გადახდის სტატუსი), მწვრთნელების დასადასტურებლად, გადახდების სამართავად და ბოროტად გამოყენების შესაჩერებლად. ადმინისტრატორს შეუძლია დარეპორტებული ფოტოების დამალვა. ადმინისტრატორი ვერასდროს ხედავს კვებას, წონას, პროგრესის ფოტოებს ან ჩატს, გარდა დარეპორტებული კონტენტისა, რომელსაც მხოლოდ რეპორტის განსახილველად ხედავს.`,
      ],
    },
    {
      title: `სერვისები, რომლებსაც ვიყენებთ`,
      text: [
        `Supabase: მონაცემთა ბაზა, შესვლა და ფაილების შენახვა (სერვერები ფრანკფურტში, გერმანია).`,
        `Vercel: აპის განთავსება, ტელეფონის შეტყობინებების გაგზავნა და საიტის ვიზიტების დათვლა ქუქი-ფაილების გარეშე (ანონიმური სტატისტიკა).`,
        `Resend: აგზავნის აპის ავტომატურ წერილებს, მაგალითად პაროლის აღდგენას (სერვერები ევროკავშირში).`,
        `domenebi.ge: ჩვენი დომენი და ელფოსტა (${L.email}).`,
        `Flitt (საქართველოში ლიცენზირებული გადახდის მომსახურების პროვაიდერი): ამუშავებს მწვრთნელებისა და მოვარჯიშეების ბარათით გადახდებს და თანხის დაბრუნებას და ინახავს ბარათის მონაცემებს.`,
        `Open Food Facts: როცა შეფუთულ პროდუქტებს ინტერნეტში ეძებთ ან შტრიხკოდს ასკანერებთ, საძიებო სიტყვები ან შტრიხკოდი Open Food Facts-ს ეგზავნება. თქვენი სახელი, ელფოსტა და ჩანაწერები არ იგზავნება.`,
        `თქვენი ტელეფონის ან ბრაუზერის შეტყობინებების სერვისი (Apple, Google, Mozilla ან Microsoft): ის აწვდის ტელეფონის შეტყობინებებს, თუ ჩართავთ.`,
        `Supabase, Vercel და Resend მონაცემებს მხოლოდ ჩვენთვის ამუშავებენ და მათი დაცვა ევალებათ. Flitt, როგორც ლიცენზირებული გადახდის პროვაიდერი, გადახდის მონაცემებს საკუთარი კანონიერი ვალდებულებების ფარგლებშიც ინახავს. ზოგი მათგანი შეიძლება მონაცემებს საქართველოსა და ევროკავშირის გარეთ ინახავდეს (მაგალითად, აშშ-ში); ასეთ შემთხვევაში ისინი იყენებენ კანონით მოთხოვნილ სამართლებრივ გარანტიებს, მაგალითად სტანდარტულ სახელშეკრულებო პირობებს.`,
      ],
    },
    {
      title: `რამდენ ხანს ვინახავთ`,
      text: [
        `მანამ, სანამ თქვენ ან თქვენი მწვრთნელი (ვარჯიშის მონაცემებისთვის) არ წაშლით, ან სანამ ანგარიშს არ წაშლით.`,
        `მწვრთნელის ანგარიშის წაშლისას იშლება მისი პროგრამები, სავარჯიშოები და მწვრთნელის ჩანაწერები. მოვარჯიშეების ანგარიშები რჩება, მათ მიერ ჩაწერილ მონაცემებთან ერთად (ვარჯიშები, კვება, წონა, ფოტოები).`,
        `გადახდის ჩანაწერებს იმდენ ხანს ვინახავთ, რამდენსაც საგადასახადო კანონი ითხოვს, ანგარიშის წაშლის შემდეგაც.`,
      ],
    },
    {
      title: `თქვენი უფლებები`,
      text: [
        `მონაცემების ნახვა და ასლის მიღება: პროფილი -> „ჩემი მონაცემების ჩამოტვირთვა“ — ფაილი ყველა მონაცემით.`,
        `გასწორება: შეცვალეთ აპში ან მოგვწერეთ.`,
        `წაშლა: პროფილი -> „ანგარიშის წაშლა“ — ანგარიში და მონაცემები მაშინვე იშლება, გარდა გადახდის ჩანაწერებისა, რომლებიც საგადასახადო კანონით უნდა შევინახოთ (იხ. ზემოთ).`,
        `თანხმობის გაუქმება, გამოყენების გაპროტესტება ან შეზღუდვა: მოგვწერეთ.`,
        `ვპასუხობთ 10 სამუშაო დღეში. საჩივრით ასევე შეგიძლიათ მიმართოთ საქართველოს სახელმწიფო აუდიტის სამსახურს (sao.ge), რომელიც პერსონალურ მონაცემთა დაცვაზე ზედამხედველობას ახორციელებს, ან თქვენი ევროკავშირის ქვეყნის მონაცემთა დაცვის ორგანოს.`,
      ],
    },
    {
      title: `ასაკი`,
      text: [
        `PockFit-ის გამოსაყენებლად უნდა იყოთ 16 წლის ან უფროსი. 16 წლამდე ბავშვების მონაცემებს შეგნებულად არ ვინახავთ; თუ ასეთს აღმოვაჩენთ, ვშლით.`,
      ],
    },
    {
      title: `უსაფრთხოება`,
      text: [
        `მონაცემები დაშიფრულად მოძრაობს (https). ბაზის წესები თითოეულ ადამიანს მხოლოდ საკუთარ მონაცემებთან აძლევს წვდომას, პირადი ფაილები კი მხოლოდ მოკლევადიანი ბმულით იხსნება. არცერთი სისტემა არ არის სრულყოფილი: თუ რამე მოხდება, რაც თქვენს მონაცემებს საფრთხეს შეუქმნის, ამას გაცნობებთ თქვენ და შესაბამის ორგანოებს, როგორც კანონი ითხოვს.`,
      ],
    },
    {
      title: `ცვლილებები`,
      text: [
        `თუ ამ პოლიტიკას შევცვლით, განვაახლებთ თარიღს, ხოლო მნიშვნელოვანი ცვლილების შესახებ აპში გაცნობებთ.`,
      ],
    },
  ],
}

// Russian: a translation for convenience (2026-11-23), not checked by the lawyer. If it differs, the
// Georgian and English texts above count (LegalPage shows this note on Russian pages).
export const privacyRu: LegalDoc = {
  title: `Политика конфиденциальности`,
  intro: `PockFit помогает фитнес-тренерам и людям, которых они тренируют. На этой странице объясняется, какие персональные данные мы храним, зачем, кто может их видеть и что ты можешь с этим сделать. Мы специально написали её простыми словами.`,
  sections: [
    {
      title: `Кто мы`,
      text: [
        `PockFit управляет ${L.ownerEn}, зарегистрированный в Грузии. Мы являемся «контролёром» твоих данных: мы решаем, как приложение их использует.`,
        `Вопросы или запросы о твоих данных: ${L.email}.`,
      ],
    },
    {
      title: `Что мы храним`,
      text: [
        `Аккаунт: твоё имя, email, пароль (хранится в зашифрованном виде, мы никогда не можем его прочитать), тренер ты или тренирующийся, твой язык, а также то, что ты подтвердил, что тебе 16 лет или больше, принял Условия использования и эту Политику конфиденциальности и дал согласие на обработку данных, связанных со здоровьем (каждое — с датой).`,
        `Тренеры: фото профиля, заголовок, описание, сертификаты, ответы при регистрации (опыт, сертификат, ссылка на соцсеть), добавленные упражнения и видео, программы, занятия в календаре, пакеты занятий, сообщения и автоматические напоминания. Если ты показываешь себя в «Найти тренера»: твоя анкета (город и район, как ты тренируешь, цены, языки, специализации) и добавленные фото «до и после».`,
        `Тренирующиеся: тренировки и подходы, вес тела и замеры, фото прогресса, дневник питания и цели по питанию, вода, привычки, активности (вид, минуты, примерные калории), цели, заметки по упражнениям, сообщения в чате, цель по телу, написанные отзывы и баллы Plates.`,
        `Оплата (тренеры): твой тариф, уровень, число активных учеников, даты платежей, суммы и статус, использованные коды скидок. Мы не храним номера карт: их хранит Flitt.`,
        `Покупки (тренирующиеся): купленная программа, цена, дата и статус. Мы не храним данные карт: их хранит Flitt.`,
        `Уведомления на телефон: если ты их включаешь, технический адрес твоего телефона, чтобы мы могли их отправлять.`,
        `Жалобы и блокировки, которые ты делаешь в сообщениях, чтобы мы могли остановить злоупотребления.`,
        `Технические журналы: когда ты пользуешься приложением, наши сервисы хостинга и базы данных автоматически записывают технические данные, например твой IP-адрес, тип браузера и время каждого запроса. Мы используем их только для безопасности приложения и исправления ошибок, и они удаляются через короткое время.`,
      ],
    },
    {
      title: `Данные, связанные со здоровьем`,
      text: [
        `Вес, замеры тела, фото прогресса и «до и после», дневник питания и активности могут что-то говорить о твоём здоровье, поэтому закон требует обращаться с ними особенно бережно. Мы храним их только потому, что их добавляешь ты (или твой тренер с твоего согласия), и только для тренировочного процесса.`,
        `Мы отдельно просим твоё явное согласие на это, с отдельной галочкой, до того как ты добавишь эти данные, и сохраняем дату. Ты можешь отозвать его в любое время, удалив данные или аккаунт, или написав нам.`,
        `Apple Health (только в приложении для iPhone): если ты нажмёшь «Подключить», приложение читает из Apple Health только количество шагов, после собственного экрана разрешения Apple. Экран «Шаги» читает их на твоём телефоне и не отправляет нам. Если у тебя есть привычка «Шаги», дневное число шагов сохраняется в этой привычке, как число, введённое вручную, чтобы ты и твой тренер могли его видеть. Мы никогда не записываем в Apple Health, никогда не используем эти данные для рекламы или маркетинга, не продаём их и никому не передаём. Отключить можно в любое время: Настройки iPhone → Здоровье → Доступ к данным и устройства → PockFit.`,
        `Приложение для фитнеса, а не для медицины. Пожалуйста, не загружай медицинские документы.`,
      ],
    },
    {
      title: `Зачем мы их используем (и правовое основание)`,
      text: [
        `Чтобы приложение работало для тебя: показывать твои программы, сохранять тренировки и питание, давать тебе и тренеру общаться, показывать тренеров в «Найти тренера» (договор).`,
        `Данные, связанные со здоровьем: твоё явное согласие (см. выше).`,
        `Чтобы приложение было безопасным: одобрять новых тренеров, рассматривать жалобы, блокировать злоупотребления, вести технические журналы, исправлять ошибки (законный интерес).`,
        `Чтобы отправлять уведомления на телефон, которые ты включил (согласие; выключить можно в любое время в Профиле).`,
        `Чтобы отправлять письма, нужные приложению, например для сброса пароля (договор). Рекламных писем мы не отправляем.`,
        `Оплата: списание оплаты за тариф и хранение платёжных записей, как требует налоговое законодательство (договор и обязанность по закону).`,
        `Мы не продаём твои данные, не показываем рекламу, не отслеживаем тебя на других сайтах и не используем твои данные для обучения ИИ.`,
      ],
    },
    {
      title: `Кто может видеть твои данные`,
      text: [
        `Данные тренирующегося: только сам тренирующийся и его текущий тренер (и бывший тренер — за время совместных тренировок; см. ниже). Другие тренеры и тренирующиеся их никогда не видят, кроме написанных тобой отзывов и фото «до и после», которые ты согласился показать (см. ниже).`,
        `Тренирующийся без тренера: только он сам. Когда ты присоединяешься к тренеру, этот тренер видит то, что ты записываешь с этого момента, а также твои заметки по упражнениям. Всё остальное, что ты записал до этого, включая питание, остаётся видимым только тебе.`,
        `Когда работа с тренером заканчивается, бывший тренер продолжает видеть то, что было записано за время совместных тренировок, но ничего нового.`,
        `Тренеры в «Найти тренера»: твоя анкета, фото профиля, фото «до и после» и отзывы показываются вошедшим в аккаунт тренирующимся, у которых нет тренера.`,
        `Фото «до и после» тренирующихся: твой тренер может показать их в «Найти тренера», только если ты согласился. Тогда их могут видеть вошедшие в аккаунт тренирующиеся без тренера. Ты можешь в любое время попросить тренера или нас их убрать.`,
        `Отзывы: твои звёзды и комментарий показываются на странице тренера с твоим именем и первой буквой фамилии, или как «Ученик», если ты так выберешь.`,
        `Консультации с автором программы: автор видит только твоё имя и переписку консультации. Твои тренировки, питание, вес и фото автор не видит.`,
        `Оценки программ: твоя оценка в блинах и комментарий показываются на странице программы с твоим именем и первой буквой фамилии (или как «Пользователь»); комментарии публикуются после проверки администратором.`,
        `Оценка PockFit: если ты оцениваешь сам PockFit (1–5 блинов и необязательный комментарий), мы используем это, чтобы улучшать PockFit. Каждая оценка без имени учитывается в средней оценке на нашем сайте. Твой комментарий и имя показываются на сайте, только если ты разрешишь; изменить или отозвать это можно в любое время в Настройки → Моя оценка PockFit.`,
        `Фото профиля публичные, как фото на сайте. Фото прогресса и видео тренировок закрыты и открываются по ссылкам, которые перестают работать через час.`,
        `Наш администратор видит только аккаунты и цифры (имена, email, сколько учеников у тренера, тариф и статус оплаты), чтобы одобрять тренеров, вести оплату и останавливать злоупотребления. Администратор может скрыть фото, на которые пожаловались. Администратор никогда не видит дневники питания, вес, фото прогресса или чаты, кроме контента, на который кто-то пожаловался, — его администратор видит только для рассмотрения жалобы.`,
      ],
    },
    {
      title: `Сервисы, которые мы используем`,
      text: [
        `Supabase: база данных, вход и хранение файлов (серверы во Франкфурте, Германия).`,
        `Vercel: хостинг приложения, отправка уведомлений на телефон и подсчёт посещений сайта без cookies (анонимная статистика).`,
        `Resend: отправляет автоматические письма приложения, например для сброса пароля (серверы в ЕС).`,
        `domenebi.ge: наш домен и почтовый ящик (${L.email}).`,
        `Flitt (лицензированный поставщик платёжных услуг в Грузии): обрабатывает оплату картой и возвраты для тренеров и тренирующихся и хранит данные карт.`,
        `Open Food Facts: когда ты ищешь упакованные продукты онлайн или сканируешь штрихкод, слова поиска или штрихкод отправляются в Open Food Facts. Твоё имя, email и записи не отправляются.`,
        `Push-сервис твоего телефона или браузера (Apple, Google, Mozilla или Microsoft): доставляет уведомления на телефон, если ты их включил.`,
        `Supabase, Vercel и Resend обрабатывают данные только для нас и обязаны их защищать. Flitt также хранит платёжные данные в рамках своих обязанностей как лицензированный платёжный провайдер. Некоторые из них могут хранить данные за пределами Грузии и ЕС (например, в США); в таком случае они используют требуемые законом правовые гарантии, например стандартные договорные положения.`,
      ],
    },
    {
      title: `Как долго мы храним данные`,
      text: [
        `Пока ты (или твой тренер — для тренировочных данных) их не удалишь, или пока ты не удалишь аккаунт.`,
        `Удаление тренерского аккаунта удаляет программы, упражнения и тренировочные записи этого тренера. Аккаунты тренирующихся остаются вместе с тем, что они записывали сами (тренировки, питание, вес, фото).`,
        `Платёжные записи хранятся столько, сколько требует налоговое законодательство, даже после удаления аккаунта.`,
      ],
    },
    {
      title: `Твои права`,
      text: [
        `Посмотреть и скопировать свои данные: Профиль -> «Скачать мои данные» даёт файл со всеми данными.`,
        `Исправить их: измени в приложении или попроси нас.`,
        `Удалить их: Профиль -> «Удалить мой аккаунт» сразу удаляет аккаунт и данные, кроме платёжных записей, которые мы обязаны хранить по налоговому закону (см. выше).`,
        `Отозвать согласие, возразить или ограничить использование твоих данных: напиши нам.`,
        `Мы отвечаем в течение 10 рабочих дней. Ты также можешь подать жалобу в Государственную аудиторскую службу Грузии (sao.ge), которая контролирует защиту персональных данных, или в орган по защите данных своей страны ЕС.`,
      ],
    },
    {
      title: `Возраст`,
      text: [
        `Чтобы пользоваться PockFit, тебе должно быть 16 лет или больше. Мы сознательно не храним данные детей младше этого возраста; если мы их обнаружим, мы их удалим.`,
      ],
    },
    {
      title: `Безопасность`,
      text: [
        `Данные передаются в зашифрованном виде (https). Правила базы данных дают каждому человеку доступ только к своим данным, а личные файлы открываются только по ссылкам с коротким сроком действия. Идеальных систем нет: если что-то пойдёт не так и твои данные окажутся под угрозой, мы сообщим тебе и властям, как требует закон.`,
      ],
    },
    {
      title: `Изменения`,
      text: [
        `Если мы изменим эту политику, мы обновим дату и сообщим тебе в приложении, когда изменение важно.`,
      ],
    },
  ],
}
