import { LEGAL, type LegalDoc } from '../lib/legal'

// Terms of use, English and Georgian side by side (long legal text lives here, not in ka.ts).
// Word for word the lawyer-checked text, docs/PockFit legal pages - lawyer checked.docx
// (2026-11-15). Do not reword: change only together with the lawyer.
// The two program sections (Buying workout programs + Programs: health and safety) were added 2026-12-04 from
// docs/PROGRAM_SHOP_LEGAL_DRAFT.md at Giorgi's request, before the lawyer's check. Business details (name, ID, address, email, site) come from LEGAL.
const L = LEGAL

export const termsEn: LegalDoc = {
  title: `Terms of use`,
  intro: `These are the rules for using PockFit (${L.domain}). By creating an account you agree to them, together with our Privacy policy, the Cookies and storage on your device page, and the Trial, cancelling and refunds page. We kept them short and plain.`,
  sections: [
    {
      title: `Who we are`,
      text: [
        `PockFit is run by ${L.ownerEn}, registered in Georgia, ID code ${L.idCode}. Address: ${L.addressEn}. Contact: ${L.email}, ${L.phone}.`,
        `PockFit is a digital service: there is nothing to ship. Paid access opens in the app (${L.domain}) right after the payment is confirmed.`,
      ],
    },
    {
      title: `Who can use it`,
      text: [
        `You must be 16 or older.`,
        `Give true information when you sign up. One account is for one person; keep your password to yourself. You are responsible for what happens in your account.`,
        `New coach accounts are checked and approved by us before they can be used.`,
      ],
    },
    {
      title: `What the app is (and is not)`,
      text: [
        `PockFit is a tool that helps coaches and trainees work together: programs, workouts, food, water, habits, activities, progress and chat. Trainees without a coach can also find a coach in the app.`,
        `We are not your coach, doctor or dietitian, and we do not check the advice coaches give. The app does not give medical advice. Calorie numbers for foods and activities are estimates.`,
        `The calorie calculator uses the Mifflin-St Jeor formula with an activity index. It gives approximate daily calories and macros, not exact ones: real needs differ from person to person. Use the numbers as a starting point, check your weight over 2–3 weeks and adjust.`,
        `Exercise and diet changes carry risk. Talk to a doctor before you start if you have a health problem, are pregnant or are unsure. Stop and get help if something hurts.`,
      ],
    },
    {
      title: `Coaches`,
      text: [
        `You are responsible for your programs, advice and work with your trainees, and for the information about yourself (experience, certificates, prices) being true.`,
        `Only add information about a trainee that they agreed to share with you.`,
        `Any agreement or money between you and your trainees (sessions, session packs) is between you and them. We are not part of it.`,
        `Coaches pay a subscription after the free trial. See "Paid plans" below.`,
      ],
    },
    {
      title: `Trainees`,
      text: [
        `The app is free for trainees. If paid extras for trainees come later, they will be optional and shown with their price before you pay.`,
        `Your current coach can see what you log. You can stop training with a coach at any time.`,
      ],
    },
    {
      title: `Buying workout programs`,
      text: [
        `PockFit offers ready workout programs ("programs"), made by PockFit or by an author coach. A program is digital content: a workout plan, exercise descriptions and videos, and general nutrition guidance.`,
        `Programs are available only to users who do not have a coach in PockFit.`,
        `The price, length in weeks, workouts per week, total number of workouts and (if included) the number of consultations with the author are shown on the program page before you buy. Payment is one-time and is made on the website ${L.domain} through our payment partner Flitt. There are no automatic repeat charges.`,
        `Buying gives you a personal, non-transferable right to use the program from the start day you choose until you finish all of its workouts. The program ends as soon as you finish its last workout; access then closes and can be opened again only by buying it again. What you logged (finished workouts, weights, records) stays in your history.`,
        `Only one program can be active at a time. If you join a coach in PockFit while a program is active, the program ends; the value of unfinished workouts is not refunded.`,
        `A program has no end date. Missing a day loses nothing: you continue with the next workout, and the program ends when you finish its last workout.`,
        `Consultations with the author (if included): a consultation is a chat in the app that starts with your question and ends when the author closes it, or automatically 48 hours after the last message. One consultation can be open at a time. If the author does not answer within 72 hours, the consultation is given back to you. Unused consultations expire when the program ends. A consultation is not medical advice.`,
        `Copying, sharing or selling program content is not allowed. PockFit may end access if this rule is broken.`,
        `PockFit may change or remove programs from the list. A program you already bought stays available to you, as you bought it, until you finish it.`,
        `Refunds: a program is digital content that starts immediately, with your prior consent. Because of this, the right to withdraw and get a refund does not apply after purchase, except when the program could not be opened because of a technical fault that PockFit could not fix within a reasonable time.`,
      ],
    },
    {
      title: `Programs: health and safety`,
      text: [
        `Programs are meant for healthy people over ${L.minAge} and are not medical advice, diagnosis or treatment.`,
        `Talk to a doctor before you start, especially if you have heart, blood pressure, joint or back problems, an injury, are pregnant or have another medical condition.`,
        `Each program page says who the program is for and what the risks are (for example injuries for which the program is not recommended). You are responsible for reading this information.`,
        `You train at your own risk. Stop and see a doctor if you feel pain, dizziness, nausea or difficulty breathing.`,
        `Correct technique, choosing a suitable weight and a safe place to train are your responsibility.`,
        `Nutrition guidance is general (for example protein and fat in grams per kilogram of body weight) and does not take your health into account. If you have dietary limits or an illness, talk to a doctor or dietitian.`,
        `Results differ from person to person and are not guaranteed.`,
        `PockFit and the program author are not responsible for injury or harm to health caused by doing the program, except where the law does not allow such a limit.`,
      ],
    },
    {
      title: `Paid plans for coaches`,
      text: [
        `The price depends on how many active clients you have (active and paused clients count; invited and ended clients do not). There are four levels: 0-10, 11-30, 31-50 and 51 or more clients. The current prices are in the price list at the end of this document and in the app. Exactly 10, 30 or 50 clients stay on the lower level.`,
        `You can pay monthly or yearly. A yearly plan costs 10 months (2 months free).`,
        `Prices are in Georgian lari (GEL). The price shown before you pay is the final price: no hidden fees, nothing added at checkout. PockFit is not registered for VAT, so no VAT is added.`,
        `Your plan renews automatically at the end of each period with the card you saved, until you cancel. Before you pay the first time, you confirm that you agree to automatic renewal.`,
        `Your level only changes at the next payment, never in the middle of a period: no extra charge, no refund and no blocked clients mid-period. If your client count crosses a level, the app tells you. At the next payment: if you went above your paid level during the period, the next period uses the highest level you reached; otherwise it uses the level of your client count on payment day.`,
        `Coaches on level 2 or higher (11+ clients) also get early access to new features (about 1 week before everyone, for the coach and their clients; early features may still have small bugs) and priority support by email (we aim to answer within 24 hours). These are extras, not guarantees.`,
        `We may give free time or discount codes. They are shown in the app with their end date.`,
        `Payments are processed by Flitt (a licensed payment service provider in Georgia). We do not see or store your card number.`,
        `If a payment fails, you have 7 days to update your card; after that your coach account is paused until you pay. Pausing never deletes anything: your programs, clients and data stay, and your trainees can keep logging. Paying again opens everything as it was.`,
        `If we change a price, we tell you at least 30 days before it applies to you. You can cancel before then.`,
        `Free trial, cancelling and refunds are explained on the Trial, cancelling and refunds page.`,
      ],
    },
    {
      title: `Plates (in-app points)`,
      text: [
        `Plates are points you earn in the app (for example for streaks) and can spend on looks for the app, like skins. Plates have no money value: they cannot be bought, sold, exchanged for money or moved to another account. Plates you earned are not taken away, but we may change what they can be spent on.`,
      ],
    },
    {
      title: `Your content`,
      text: [
        `What you add (programs, exercises, videos, photos, logs, messages, reviews) stays yours.`,
        `You allow us to store it and show it to the people it is meant for, only to run the app. We do not sell it or use it for ads.`,
        `Only upload things you have the right to share. No illegal, hateful, sexual or violent content, and nothing that belongs to someone else without their permission.`,
      ],
    },
    {
      title: `Fair use`,
      text: [
        `Do not break or overload the app, try to get into other people's accounts or data, copy the app or its data with automatic tools, send spam, or harass anyone.`,
        `Do not resell access to the app or use it for anything illegal.`,
      ],
    },
    {
      title: `Blocking and closing accounts`,
      text: [
        `You can delete your account any time in Profile. If you have a paid plan, deleting your account also cancels it, so you are not charged again.`,
        `If someone breaks these rules, we may warn them, hide content, or block the account. For serious cases (danger to others, illegal content, attacks on the app) we may block right away.`,
        `If we block a paid account because of a mistake on our side, we refund the unused time.`,
      ],
    },
    {
      title: `Changes to the app`,
      text: [
        `The app is still growing. We may add, change or remove features. We try to keep it running all the time, but it can sometimes be slow or down for a short while.`,
        `If we ever close the app, we will tell you at least 30 days before, so you can download your data, and refund unused paid time.`,
      ],
    },
    {
      title: `Responsibility`,
      text: [
        `As far as the law allows, we are not responsible for indirect losses (like lost income) or for results of training and diet advice from coaches.`,
        `As far as the law allows, our total responsibility to you is limited to what you paid us in the last 12 months.`,
        `Nothing here limits responsibility that the law does not allow to limit, or your rights as a consumer.`,
      ],
    },
    {
      title: `Changes to these terms`,
      text: [
        `If we change these terms in an important way, we tell you in the app at least 14 days before they apply. If you do not agree, you can cancel and delete your account before then.`,
      ],
    },
    {
      title: `Law and disputes`,
      text: [
        `These terms follow the law of Georgia, and disputes go to the courts of Tbilisi.`,
        `If you are a consumer in another country (for example in the EU), you also keep the protection of your own country's law.`,
        `Please write to us first at ${L.email}. Most problems can be solved quickly.`,
      ],
    },
  ],
}

export const termsKa: LegalDoc = {
  title: `გამოყენების წესები`,
  intro: `ეს არის PockFit-ის (${L.domain}) გამოყენების წესები. ანგარიშის შექმნით ეთანხმებით მათ, ასევე ჩვენს კონფიდენციალურობის პოლიტიკას, გვერდს „Cookie-ები და შენახვა თქვენს მოწყობილობაზე“ და საცდელი პერიოდის, გაუქმებისა და თანხის დაბრუნების გვერდს. მოკლედ და მარტივად დავწერეთ.`,
  sections: [
    {
      title: `ვინ ვართ`,
      text: [
        `PockFit-ს მართავს ${L.ownerKa}, რეგისტრირებული საქართველოში, საიდენტიფიკაციო კოდი ${L.idCode}. მისამართი: ${L.addressKa}. კონტაქტი: ${L.email}, ${L.phone}.`,
        `PockFit ციფრული სერვისია: ფიზიკური მიწოდება არ ხდება. ფასიანი წვდომა აპში (${L.domain}) იხსნება გადახდის დადასტურებისთანავე.`,
      ],
    },
    {
      title: `ვის შეუძლია გამოყენება`,
      text: [
        `უნდა იყოთ 16 წლის ან უფროსი.`,
        `რეგისტრაციისას მიუთითეთ სწორი ინფორმაცია. ერთი ანგარიში ერთი ადამიანისთვისაა; პაროლი არავის გაუზიაროთ. თქვენს ანგარიშში მომხდარზე პასუხისმგებელი თქვენ ხართ.`,
        `ახალ მწვრთნელის ანგარიშებს ჩვენ ვამოწმებთ და ვადასტურებთ, სანამ მათი გამოყენება დაიწყება.`,
      ],
    },
    {
      title: `რა არის აპი (და რა არა)`,
      text: [
        `PockFit არის ხელსაწყო, რომელიც მწვრთნელებს და მოვარჯიშეებს ერთად მუშაობაში ეხმარება: პროგრამები, ვარჯიშები, კვება, წყალი, ჩვევები, აქტივობები, პროგრესი და ჩატი. მწვრთნელის გარეშე მოვარჯიშეებს აპში მწვრთნელის პოვნაც შეუძლიათ.`,
        `ჩვენ არ ვართ თქვენი მწვრთნელი, ექიმი ან დიეტოლოგი და არ ვამოწმებთ მწვრთნელების რჩევებს. აპი სამედიცინო რჩევას არ იძლევა. საკვებისა და აქტივობების კალორიები მიახლოებითია.`,
        `კალორიების კალკულატორი იყენებს მიფლინ-სან ჟეორის ფორმულას აქტიურობის ინდექსით. ის გაძლევთ დღიური კალორიებისა და მაკროების მიახლოებით და არა ზუსტ რაოდენობას: რეალური მოთხოვნილება ადამიანიდან ადამიანამდე განსხვავდება. რიცხვები გამოიყენეთ საწყის წერტილად, 2–3 კვირა თვალი ადევნეთ წონას და საჭიროებისამებრ შეცვალეთ.`,
        `ვარჯიში და კვების ცვლილება რისკს შეიცავს. დაწყებამდე ექიმს ესაუბრეთ, თუ ჯანმრთელობის პრობლემა გაქვთ, ორსულად ხართ ან დარწმუნებული არ ხართ. თუ რამე გტკივათ, შეჩერდით და დახმარება მოითხოვეთ.`,
      ],
    },
    {
      title: `მწვრთნელები`,
      text: [
        `თქვენ ხართ პასუხისმგებელი თქვენს პროგრამებზე, რჩევებზე და მოვარჯიშეებთან მუშაობაზე, ასევე იმაზე, რომ თქვენ შესახებ ინფორმაცია (გამოცდილება, სერტიფიკატები, ფასები) სიმართლეა.`,
        `მოვარჯიშის შესახებ დაამატეთ მხოლოდ ის ინფორმაცია, რომლის გაზიარებაზეც ის დაგთანხმდათ.`,
        `თქვენსა და თქვენს მოვარჯიშეებს შორის შეთანხმება და ფული (ვარჯიშები, სესიების პაკეტები) თქვენს შორისაა. ჩვენ ამაში არ ვმონაწილეობთ.`,
        `მწვრთნელები უფასო საცდელი პერიოდის შემდეგ იხდიან გამოწერას. იხილეთ „ფასიანი პაკეტები“ ქვემოთ.`,
      ],
    },
    {
      title: `მოვარჯიშეები`,
      text: [
        `მოვარჯიშეებისთვის აპი უფასოა. თუ მოგვიანებით მოვარჯიშეებისთვის ფასიანი დამატებები გაჩნდება, ისინი არჩევითი იქნება და ფასს გადახდამდე ნახავთ.`,
        `თქვენი ამჟამინდელი მწვრთნელი ხედავს იმას, რასაც ჩაწერთ. მწვრთნელთან ვარჯიშის შეწყვეტა ნებისმიერ დროს შეგიძლიათ.`,
      ],
    },
    {
      title: `ვარჯიშის პროგრამების შეძენა`,
      text: [
        `PockFit გთავაზობთ მზა ვარჯიშის პროგრამებს (შემდგომში — „პროგრამა“), რომლებსაც ადგენს PockFit ან მისი ავტორი მწვრთნელი. პროგრამა არის ციფრული შინაარსი: ვარჯიშების გეგმა, სავარჯიშოების აღწერა და ვიდეოები, ასევე ზოგად კვებასთან დაკავშირებული რეკომენდაციები.`,
        `პროგრამა ხელმისაწვდომია მხოლოდ იმ მომხმარებლისთვის, რომელსაც PockFit-ში მწვრთნელი არ ჰყავს.`,
        `პროგრამის ფასი, ხანგრძლივობა კვირებში, ვარჯიშების რაოდენობა კვირაში, ვარჯიშების საერთო რაოდენობა და (ასეთის არსებობისას) ავტორთან კონსულტაციების რაოდენობა მითითებულია პროგრამის გვერდზე ყიდვამდე. გადახდა ერთჯერადია და ხორციელდება ვებგვერდზე ${L.domain}, გადახდის პარტნიორის (Flitt) მეშვეობით. ავტომატური განმეორებითი ჩამოჭრა არ ხდება.`,
        `შეძენით მომხმარებელი იღებს პროგრამით სარგებლობის პირად, გადაუცემად უფლებას არჩეული დაწყების დღიდან პროგრამის ყველა ვარჯიშის შესრულებამდე. პროგრამა მთავრდება მისი ბოლო ვარჯიშის შესრულებისთანავე; ამის შემდეგ პროგრამაზე წვდომა იხურება და მისი ხელახლა გახსნა შესაძლებელია მხოლოდ ხელახალი შეძენით. მომხმარებლის მიერ ჩაწერილი მონაცემები (შესრულებული ვარჯიშები, წონები, რეკორდები) რჩება მის ისტორიაში.`,
        `ერთ დროს აქტიური შეიძლება იყოს მხოლოდ ერთი პროგრამა. თუ მომხმარებელი აქტიური პროგრამის დროს დაუკავშირდება მწვრთნელს PockFit-ში, შეძენილი პროგრამა წყდება; შეუსრულებელი ვარჯიშების ღირებულება არ ბრუნდება.`,
        `პროგრამას არ აქვს დასრულების თარიღი. გამოტოვებული დღე არაფერს კარგავს: მომხმარებელი აგრძელებს შემდეგი ვარჯიშით და პროგრამა მთავრდება, როცა მის ბოლო ვარჯიშს შეასრულებს.`,
        `ავტორთან კონსულტაციები (თუ პროგრამაში შედის): კონსულტაცია არის მიმოწერა აპის ჩატში, რომელიც იწყება მომხმარებლის შეკითხვით და სრულდება, როცა ავტორი მას დახურავს, ან ავტომატურად ბოლო შეტყობინებიდან 48 საათში. ერთ დროს ღიაა ერთი კონსულტაცია. თუ ავტორი 72 საათში არ უპასუხებს, კონსულტაცია უბრუნდება მომხმარებელს. გამოუყენებელი კონსულტაციები იწურება პროგრამის დასრულებასთან ერთად. კონსულტაცია არ არის სამედიცინო რჩევა.`,
        `პროგრამის შინაარსის კოპირება, გავრცელება ან გაყიდვა აკრძალულია. PockFit-ს შეუძლია შეწყვიტოს წვდომა ამ წესის დარღვევისას.`,
        `PockFit-ს შეუძლია შეცვალოს ან გააუქმოს პროგრამების ჩამონათვალი. უკვე შეძენილი პროგრამა რჩება მომხმარებლისთვის მის დასრულებამდე იმ სახით, როგორც შეიძინა.`,
        `თანხის დაბრუნება: პროგრამა არის ციფრული შინაარსი, რომლის მიწოდებაც იწყება დაუყოვნებლივ, მომხმარებლის წინასწარი თანხმობით. შესაბამისად, შეძენის შემდეგ ხელშეკრულებიდან უარის თქმისა და თანხის დაბრუნების უფლება არ მოქმედებს, გარდა იმ შემთხვევისა, როცა პროგრამა ტექნიკური ხარვეზის გამო ვერ გაიხსნა და PockFit-მა ეს ხარვეზი გონივრულ ვადაში ვერ გამოასწორა.`,
      ],
    },
    {
      title: `პროგრამები: ჯანმრთელობა და უსაფრთხოება`,
      text: [
        `პროგრამები განკუთვნილია ჯანმრთელი, ${L.minAge} წელს გადაცილებული ადამიანებისთვის და არ არის სამედიცინო რჩევა, დიაგნოზი ან მკურნალობა.`,
        `ვარჯიშის დაწყებამდე გაიარეთ კონსულტაცია ექიმთან, განსაკუთრებით თუ გაქვთ გულის, წნევის, სახსრების ან ზურგის პრობლემები, ტრავმა, ორსულობა ან სხვა სამედიცინო მდგომარეობა.`,
        `თითოეული პროგრამის გვერდზე მითითებულია, ვისთვისაა განკუთვნილი და რა რისკები ახლავს (მაგ. ტრავმები, რომელთა დროსაც პროგრამა არ არის რეკომენდებული). მომხმარებელი პასუხისმგებელია, წაიკითხოს ეს ინფორმაცია.`,
        `ვარჯიშს ასრულებთ საკუთარი რისკით. შეწყვიტეთ ვარჯიში და მიმართეთ ექიმს, თუ იგრძნობთ ტკივილს, თავბრუსხვევას, გულისრევას ან სუნთქვის გაძნელებას.`,
        `სწორი ტექნიკა, შესაფერისი წონის არჩევა და უსაფრთხო გარემო მომხმარებლის პასუხისმგებლობაა.`,
        `კვების რეკომენდაციები ზოგადია (მაგ. ცილა და ცხიმი გრამებში სხეულის წონის კილოგრამზე) და არ ითვალისწინებს თქვენს ჯანმრთელობის მდგომარეობას. დიეტური შეზღუდვების ან დაავადების შემთხვევაში მიმართეთ ექიმს ან დიეტოლოგს.`,
        `შედეგები ინდივიდუალურია და არ არის გარანტირებული.`,
        `PockFit და პროგრამის ავტორი არ აგებენ პასუხს ტრავმაზე ან ჯანმრთელობის ზიანზე, რომელიც გამოწვეულია პროგრამის შესრულებით, გარდა იმ შემთხვევისა, როცა კანონი ასეთ შეზღუდვას არ უშვებს.`,
      ],
    },
    {
      title: `ფასიანი პაკეტები მწვრთნელებისთვის`,
      text: [
        `ფასი დამოკიდებულია იმაზე, რამდენი აქტიური კლიენტი გყავთ (ითვლება აქტიური და შეჩერებული კლიენტები; მოწვეული და დასრულებული — არა). არის ოთხი დონე: 0-10, 11-30, 31-50 და 51 ან მეტი კლიენტი. მიმდინარე ფასები მოცემულია ამ დოკუმენტის ბოლოს არსებულ ფასების სიაში და აპში. ზუსტად 10, 30 ან 50 კლიენტი ქვედა დონეზე რჩება.`,
        `გადახდა შეგიძლიათ ყოველთვიურად ან წლიურად. წლიური პაკეტი 10 თვის ფასი ღირს (2 თვე უფასოდ).`,
        `ფასები ქართულ ლარშია (GEL). გადახდამდე ნაჩვენები ფასი საბოლოოა: დამალული საკომისიოს გარეშე, გადახდისას არაფერი ემატება. PockFit არ არის დღგ-ის გადამხდელი, ამიტომ ფასს დღგ არ ემატება.`,
        `პაკეტი ყოველი პერიოდის ბოლოს ავტომატურად განახლდება შენახული ბარათით, სანამ არ გააუქმებთ. პირველ გადახდამდე ადასტურებთ, რომ ავტომატურ განახლებას ეთანხმებით.`,
        `დონე იცვლება მხოლოდ შემდეგი გადახდისას, არასდროს პერიოდის შუაში: პერიოდის შუაში არც დამატებითი გადახდაა, არც თანხის დაბრუნება და არც კლიენტების დაბლოკვა. თუ კლიენტების რაოდენობა სხვა დონეზე გადავა, აპი გაცნობებთ. შემდეგი გადახდისას: თუ პერიოდის განმავლობაში გადახდილ დონეს გადააჭარბეთ, შემდეგი პერიოდი უმაღლესი მიღწეული დონით იქნება; თუ არა — გადახდის დღეს არსებული კლიენტების რაოდენობის დონით.`,
        `მე-2 და უფრო მაღალი დონის მწვრთნელები (11+ კლიენტი) დამატებით იღებენ ახალ ფუნქციებზე ადრეულ წვდომას (დაახლოებით 1 კვირით ადრე, მწვრთნელისთვის და მისი კლიენტებისთვის; ადრეულ ფუნქციებში შეიძლება მცირე ხარვეზები იყოს) და პრიორიტეტულ მხარდაჭერას ელფოსტით (ვცდილობთ, 24 საათში ვუპასუხოთ). ეს დამატებებია და არა გარანტია.`,
        `შეიძლება მოგცეთ უფასო დრო ან ფასდაკლების კოდი. ისინი აპში ჩანს დასრულების თარიღით.`,
        `გადახდებს ამუშავებს Flitt (საქართველოში ლიცენზირებული გადახდის მომსახურების პროვაიდერი). თქვენი ბარათის ნომერს ჩვენ ვერ ვხედავთ და არ ვინახავთ.`,
        `თუ გადახდა ვერ შესრულდა, ბარათის განახლებისთვის გაქვთ 7 დღე; ამის შემდეგ მწვრთნელის ანგარიში შეჩერდება გადახდამდე. შეჩერებისას არაფერი იშლება: პროგრამები, კლიენტები და მონაცემები რჩება, მოვარჯიშეებს კი ჩაწერის გაგრძელება შეუძლიათ. გადახდისთანავე ყველაფერი ისე გაიხსნება, როგორც იყო.`,
        `თუ ფასს შევცვლით, გეტყვით მინიმუმ 30 დღით ადრე, სანამ თქვენზე გავრცელდება. მანამდე გაუქმება შეგიძლიათ.`,
        `უფასო საცდელი პერიოდი, გაუქმება და თანხის დაბრუნება ახსნილია საცდელი პერიოდის, გაუქმებისა და თანხის დაბრუნების გვერდზე.`,
      ],
    },
    {
      title: `Plates (აპის ქულები)`,
      text: [
        `Plates არის ქულები, რომლებსაც აპში აგროვებთ (მაგალითად, სერიებისთვის) და შეგიძლიათ დახარჯოთ აპის იერსახეზე, მაგალითად სკინებზე. Plates-ს ფულადი ღირებულება არ აქვს: მათი ყიდვა, გაყიდვა, ფულზე გადაცვლა ან სხვა ანგარიშზე გადატანა შეუძლებელია. მოპოვებულ Plates-ს არ გართმევთ, მაგრამ შეიძლება შევცვალოთ, რაზე იხარჯება.`,
      ],
    },
    {
      title: `თქვენი კონტენტი`,
      text: [
        `რასაც ამატებთ (პროგრამები, სავარჯიშოები, ვიდეოები, ფოტოები, ჩანაწერები, შეტყობინებები, შეფასებები), თქვენი რჩება.`,
        `ნებას გვრთავთ, შევინახოთ და ვაჩვენოთ იმ ადამიანებს, ვისთვისაც არის განკუთვნილი, მხოლოდ აპის მუშაობისთვის. არ ვყიდით და რეკლამისთვის არ ვიყენებთ.`,
        `ატვირთეთ მხოლოდ ის, რის გაზიარების უფლებაც გაქვთ. არანაირი უკანონო, სიძულვილის, სექსუალური ან ძალადობრივი კონტენტი და არაფერი სხვისი, მისი ნებართვის გარეშე.`,
      ],
    },
    {
      title: `სამართლიანი გამოყენება`,
      text: [
        `არ დააზიანოთ ან არ გადატვირთოთ აპი, არ სცადოთ სხვის ანგარიშებზე ან მონაცემებზე წვდომის მოპოვება, არ დააკოპიროთ აპი ან მისი მონაცემები ავტომატური ხელსაწყოებით, არ გააგზავნოთ სპამი და არავის შეავიწროოთ.`,
        `არ გადაყიდოთ აპზე წვდომა და არ გამოიყენოთ უკანონო მიზნით.`,
      ],
    },
    {
      title: `ანგარიშის დაბლოკვა და დახურვა`,
      text: [
        `ანგარიშის წაშლა ნებისმიერ დროს შეგიძლიათ პროფილში. თუ ფასიანი პაკეტი გაქვთ, ანგარიშის წაშლისას ისიც გაუქმდება და თანხა აღარ ჩამოგეჭრებათ.`,
        `თუ ვინმე ამ წესებს არღვევს, შეიძლება გავაფრთხილოთ, დავმალოთ კონტენტი ან დავბლოკოთ ანგარიში. სერიოზულ შემთხვევებში (საფრთხე სხვებისთვის, უკანონო კონტენტი, თავდასხმა აპზე) შეიძლება მაშინვე დავბლოკოთ.`,
        `თუ ფასიან ანგარიშს ჩვენი შეცდომით დავბლოკავთ, გამოუყენებელი დროის თანხას დაგიბრუნებთ.`,
      ],
    },
    {
      title: `ცვლილებები აპში`,
      text: [
        `აპი ჯერ კიდევ იზრდება. შეიძლება დავამატოთ, შევცვალოთ ან მოვხსნათ ფუნქციები. ვცდილობთ, აპი ყოველთვის მუშაობდეს, მაგრამ ზოგჯერ შეიძლება ნელა იმუშაოს ან ცოტა ხნით გაითიშოს.`,
        `თუ ოდესმე აპს დავხურავთ, გეტყვით მინიმუმ 30 დღით ადრე, რომ მონაცემები ჩამოტვირთოთ, და გამოუყენებელი ფასიანი დროის თანხას დაგიბრუნებთ.`,
      ],
    },
    {
      title: `პასუხისმგებლობა`,
      text: [
        `კანონით დაშვებულ ფარგლებში, არ ვართ პასუხისმგებელი არაპირდაპირ ზარალზე (მაგალითად, დაკარგულ შემოსავალზე) ან მწვრთნელების ვარჯიშისა და კვების რჩევების შედეგებზე.`,
        `კანონით დაშვებულ ფარგლებში, ჩვენი სრული პასუხისმგებლობა თქვენ წინაშე შემოიფარგლება იმით, რაც ბოლო 12 თვეში გადაგვიხადეთ.`,
        `აქ დაწერილი არაფერი ზღუდავს პასუხისმგებლობას, რომლის შეზღუდვასაც კანონი არ უშვებს, ან თქვენს უფლებებს, როგორც მომხმარებლის.`,
      ],
    },
    {
      title: `ცვლილებები ამ წესებში`,
      text: [
        `თუ ამ წესებს მნიშვნელოვნად შევცვლით, აპში გეტყვით მინიმუმ 14 დღით ადრე. თუ არ ეთანხმებით, მანამდე შეგიძლიათ პაკეტი გააუქმოთ და ანგარიში წაშალოთ.`,
      ],
    },
    {
      title: `კანონი და დავები`,
      text: [
        `ეს წესები ექვემდებარება საქართველოს კანონმდებლობას, დავები კი თბილისის სასამართლოებში განიხილება.`,
        `თუ სხვა ქვეყნის მომხმარებელი ხართ (მაგალითად, ევროკავშირში), თქვენი ქვეყნის კანონის დაცვაც გრჩებათ.`,
        `ჯერ მოგვწერეთ ${L.email}-ზე. პრობლემების უმეტესობა სწრაფად წყდება.`,
      ],
    },
  ],
}

// Russian: a translation for convenience (2026-11-23), not checked by the lawyer. If it differs, the
// Georgian and English texts above count (LegalPage shows this note on Russian pages).
export const termsRu: LegalDoc = {
  title: `Условия использования`,
  intro: `Это правила пользования PockFit (${L.domain}). Создавая аккаунт, ты соглашаешься с ними, а также с нашей Политикой конфиденциальности, страницей «Cookies и хранение данных на твоём устройстве» и страницей «Пробный период, отмена и возвраты». Мы написали их коротко и просто.`,
  sections: [
    {
      title: `Кто мы`,
      text: [
        `PockFit управляет ${L.ownerEn}, зарегистрированный в Грузии, идентификационный код ${L.idCode}. Адрес: ${L.addressEn}. Контакты: ${L.email}, ${L.phone}.`,
        `PockFit — цифровой сервис: ничего не доставляется. Платный доступ открывается в приложении (${L.domain}) сразу после подтверждения оплаты.`,
      ],
    },
    {
      title: `Кто может пользоваться`,
      text: [
        `Тебе должно быть 16 лет или больше.`,
        `Указывай правдивые данные при регистрации. Один аккаунт — для одного человека; никому не сообщай свой пароль. Ты отвечаешь за то, что происходит в твоём аккаунте.`,
        `Новые тренерские аккаунты проверяются и одобряются нами, прежде чем ими можно пользоваться.`,
      ],
    },
    {
      title: `Что такое приложение (и чем оно не является)`,
      text: [
        `PockFit — это инструмент, который помогает тренерам и тренирующимся работать вместе: программы, тренировки, питание, вода, привычки, активности, прогресс и чат. Тренирующиеся без тренера также могут найти тренера в приложении.`,
        `Мы не твой тренер, врач или диетолог, и мы не проверяем советы, которые дают тренеры. Приложение не даёт медицинских советов. Калорийность продуктов и активностей — примерная.`,
        `Калькулятор калорий использует формулу Миффлина-Сан Жеора с индексом активности. Он даёт примерные дневные калории и БЖУ, а не точные: реальные потребности у всех разные. Используй цифры как отправную точку, следи за весом 2–3 недели и корректируй.`,
        `Изменения в тренировках и питании связаны с риском. Поговори с врачом перед началом, если у тебя есть проблемы со здоровьем, ты беременна или не уверен(а). Остановись и обратись за помощью, если что-то болит.`,
      ],
    },
    {
      title: `Тренеры`,
      text: [
        `Ты отвечаешь за свои программы, советы и работу с учениками, а также за то, чтобы информация о тебе (опыт, сертификаты, цены) была правдивой.`,
        `Добавляй об ученике только ту информацию, которой он согласился с тобой поделиться.`,
        `Любые договорённости или деньги между тобой и твоими учениками (занятия, пакеты занятий) — это между вами. Мы в этом не участвуем.`,
        `Тренеры платят подписку после бесплатного пробного периода. См. «Платные тарифы» ниже.`,
      ],
    },
    {
      title: `Тренирующиеся`,
      text: [
        `Приложение бесплатно для тренирующихся. Если позже появятся платные дополнения для тренирующихся, они будут необязательными и с ценой, показанной до оплаты.`,
        `Твой текущий тренер видит то, что ты записываешь. Ты можешь прекратить работу с тренером в любое время.`,
      ],
    },
    {
      title: `Покупка программ тренировок`,
      text: [
        `PockFit предлагает готовые программы тренировок («программы»), составленные PockFit или тренером-автором. Программа — это цифровой контент: план тренировок, описания и видео упражнений, а также общие рекомендации по питанию.`,
        `Программы доступны только пользователям, у которых нет тренера в PockFit.`,
        `Цена, длительность в неделях, число тренировок в неделю, общее число тренировок и (если входят) число консультаций с автором указаны на странице программы до покупки. Оплата разовая и проходит на сайте ${L.domain} через нашего платёжного партнёра Flitt. Автоматических повторных списаний нет.`,
        `Покупка даёт тебе личное, непередаваемое право пользоваться программой с выбранного дня начала до выполнения всех её тренировок. Программа заканчивается сразу после её последней тренировки; после этого доступ закрывается и снова открыть его можно только новой покупкой. То, что ты записал (выполненные тренировки, веса, рекорды), остаётся в твоей истории.`,
        `Одновременно может быть активна только одна программа. Если во время активной программы ты присоединишься к тренеру в PockFit, программа заканчивается; стоимость невыполненных тренировок не возвращается.`,
        `У программы нет даты окончания. Пропущенный день ничего не отнимает: ты продолжаешь со следующей тренировки, и программа заканчивается, когда ты выполнишь её последнюю тренировку.`,
        `Консультации с автором (если входят): консультация — это переписка в чате приложения, которая начинается с твоего вопроса и заканчивается, когда автор её закрывает, или автоматически через 48 часов после последнего сообщения. Одновременно открыта одна консультация. Если автор не ответит за 72 часа, консультация возвращается тебе. Неиспользованные консультации сгорают вместе с окончанием программы. Консультация не является медицинским советом.`,
        `Копировать, распространять или продавать содержимое программ запрещено. PockFit может закрыть доступ при нарушении этого правила.`,
        `PockFit может менять или убирать программы из списка. Уже купленная программа остаётся у тебя в том виде, в каком ты её купил, до её завершения.`,
        `Возвраты: программа — это цифровой контент, доступ к которому открывается сразу, с твоего предварительного согласия. Поэтому после покупки право отказаться от договора и вернуть деньги не действует, кроме случая, когда программа не открылась из-за технической ошибки, которую PockFit не смог исправить в разумный срок.`,
      ],
    },
    {
      title: `Программы: здоровье и безопасность`,
      text: [
        `Программы предназначены для здоровых людей старше ${L.minAge} лет и не являются медицинским советом, диагнозом или лечением.`,
        `Перед началом посоветуйся с врачом, особенно если у тебя проблемы с сердцем, давлением, суставами или спиной, травма, беременность или другое медицинское состояние.`,
        `На странице каждой программы указано, для кого она и какие есть риски (например, травмы, при которых программа не рекомендуется). Ты отвечаешь за то, чтобы прочитать эту информацию.`,
        `Ты тренируешься на свой риск. Остановись и обратись к врачу, если почувствуешь боль, головокружение, тошноту или затруднённое дыхание.`,
        `Правильная техника, выбор подходящего веса и безопасное место для тренировок — твоя ответственность.`,
        `Рекомендации по питанию общие (например, белок и жир в граммах на килограмм веса тела) и не учитывают состояние твоего здоровья. При диетических ограничениях или заболевании обратись к врачу или диетологу.`,
        `Результаты индивидуальны и не гарантируются.`,
        `PockFit и автор программы не отвечают за травмы или вред здоровью, вызванные выполнением программы, кроме случаев, когда закон не допускает такого ограничения.`,
      ],
    },
    {
      title: `Платные тарифы для тренеров`,
      text: [
        `Цена зависит от числа активных учеников (считаются активные и на паузе; приглашённые и завершённые — нет). Есть четыре уровня: 0-10, 11-30, 31-50 и 51 или больше учеников. Текущие цены — в прайс-листе в конце этого документа и в приложении. Ровно 10, 30 или 50 учеников остаются на нижнем уровне.`,
        `Платить можно помесячно или за год. Годовой тариф стоит как 10 месяцев (2 месяца бесплатно).`,
        `Цены в грузинских лари (GEL). Цена, показанная перед оплатой, окончательная: без скрытых комиссий, при оплате ничего не добавляется. PockFit не зарегистрирован как плательщик НДС, поэтому НДС не добавляется.`,
        `Тариф продлевается автоматически в конце каждого периода с сохранённой карты, пока ты не отменишь. Перед первой оплатой ты подтверждаешь согласие на автоматическое продление.`,
        `Уровень меняется только при следующем платеже, никогда посреди периода: без доплат, без возвратов и без блокировки учеников посреди периода. Если число учеников переходит границу уровня, приложение сообщит тебе. При следующем платеже: если за период ты превысил оплаченный уровень, следующий период будет по самому высокому достигнутому уровню; иначе — по уровню, соответствующему числу учеников в день оплаты.`,
        `Тренеры на уровне 2 и выше (11+ учеников) также получают ранний доступ к новым функциям (примерно за 1 неделю до всех, для тренера и его учеников; в ранних функциях ещё могут быть небольшие ошибки) и приоритетную поддержку по email (стараемся ответить в течение 24 часов). Это дополнения, а не гарантии.`,
        `Мы можем давать бесплатное время или коды скидок. Они показываются в приложении с датой окончания.`,
        `Платежи обрабатывает Flitt (лицензированный поставщик платёжных услуг в Грузии). Мы не видим и не храним номер твоей карты.`,
        `Если платёж не прошёл, у тебя есть 7 дней, чтобы обновить карту; после этого тренерский аккаунт ставится на паузу до оплаты. Пауза никогда ничего не удаляет: программы, ученики и данные остаются, а ученики могут продолжать записывать. После оплаты всё открывается как было.`,
        `Если мы меняем цену, мы сообщаем тебе минимум за 30 дней до того, как она начнёт для тебя действовать. Ты можешь отменить подписку до этого.`,
        `Бесплатный пробный период, отмена и возвраты описаны на странице «Пробный период, отмена и возвраты».`,
      ],
    },
    {
      title: `Plates (баллы в приложении)`,
      text: [
        `Plates — это баллы, которые ты получаешь в приложении (например, за серии) и можешь тратить на внешний вид приложения, например оформления. Plates не имеют денежной стоимости: их нельзя купить, продать, обменять на деньги или перевести на другой аккаунт. Заработанные Plates не забираются, но мы можем менять то, на что их можно тратить.`,
      ],
    },
    {
      title: `Твой контент`,
      text: [
        `То, что ты добавляешь (программы, упражнения, видео, фото, записи, сообщения, отзывы), остаётся твоим.`,
        `Ты разрешаешь нам хранить это и показывать тем, для кого это предназначено, только для работы приложения. Мы не продаём это и не используем для рекламы.`,
        `Загружай только то, чем ты имеешь право делиться. Никакого незаконного, разжигающего ненависть, сексуального или жестокого контента, и ничего чужого без разрешения владельца.`,
      ],
    },
    {
      title: `Честное использование`,
      text: [
        `Не ломай и не перегружай приложение, не пытайся попасть в чужие аккаунты или данные, не копируй приложение или его данные автоматическими инструментами, не рассылай спам и никого не преследуй.`,
        `Не перепродавай доступ к приложению и не используй его для чего-либо незаконного.`,
      ],
    },
    {
      title: `Блокировка и закрытие аккаунтов`,
      text: [
        `Ты можешь удалить аккаунт в любое время в Профиле. Если у тебя платный тариф, удаление аккаунта также отменяет его, и с тебя больше ничего не спишут.`,
        `Если кто-то нарушает эти правила, мы можем предупредить его, скрыть контент или заблокировать аккаунт. В серьёзных случаях (опасность для других, незаконный контент, атаки на приложение) мы можем заблокировать сразу.`,
        `Если мы заблокируем платный аккаунт по своей ошибке, мы вернём деньги за неиспользованное время.`,
      ],
    },
    {
      title: `Изменения в приложении`,
      text: [
        `Приложение ещё развивается. Мы можем добавлять, менять или убирать функции. Мы стараемся, чтобы оно работало всё время, но иногда оно может работать медленно или быть недоступно на короткое время.`,
        `Если мы когда-нибудь закроем приложение, мы сообщим тебе минимум за 30 дней, чтобы ты мог скачать свои данные, и вернём деньги за неиспользованное оплаченное время.`,
      ],
    },
    {
      title: `Ответственность`,
      text: [
        `В пределах, допускаемых законом, мы не несём ответственности за косвенные убытки (например, упущенный доход) или за результаты тренировочных и диетических советов тренеров.`,
        `В пределах, допускаемых законом, наша общая ответственность перед тобой ограничена суммой, которую ты заплатил нам за последние 12 месяцев.`,
        `Ничто здесь не ограничивает ответственность, которую закон не позволяет ограничивать, и твои права потребителя.`,
      ],
    },
    {
      title: `Изменения этих условий`,
      text: [
        `Если мы существенно изменим эти условия, мы сообщим тебе в приложении минимум за 14 дней до вступления в силу. Если ты не согласен, ты можешь отменить подписку и удалить аккаунт до этого.`,
      ],
    },
    {
      title: `Право и споры`,
      text: [
        `Эти условия регулируются законодательством Грузии, а споры рассматриваются судами Тбилиси.`,
        `Если ты потребитель в другой стране (например, в ЕС), за тобой также сохраняется защита по законам твоей страны.`,
        `Пожалуйста, сначала напиши нам на ${L.email}. Большинство проблем решается быстро.`,
      ],
    },
  ],
}
