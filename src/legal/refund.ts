import { LEGAL, type LegalDoc } from '../lib/legal'

// Trial, cancel and refund policy, English and Georgian side by side (long legal text lives here, not in ka.ts).
// Word for word the lawyer-checked text, docs/PockFit legal pages - lawyer checked.docx
// (2026-11-15). Do not reword: change only together with the lawyer. Business details (name, ID, address, email, site) come from LEGAL.
const L = LEGAL

export const refundEn: LegalDoc = {
  title: `Trial, cancelling and refunds`,
  intro: `How the free trial works, how to cancel, and when you get your money back. Short and simple, with no small print.`,
  sections: [
    {
      title: `Free trial`,
      text: [
        `Every new coach gets 14 days free, with all features. The trial starts when we approve your coach account. No card is needed to start.`,
        `The app reminds you before the trial ends. If you do not choose a paid plan, nothing is charged. Your account and data stay, and you can pay later to continue.`,
      ],
    },
    {
      title: `Who pays`,
      text: [
        `Coaches pay a subscription. The app is free for trainees. A trainee without a coach can choose to buy a workout program with a one-time payment. Access to the program opens immediately, so it is not refunded, except for a technical fault we cannot fix (see Terms of use, "Buying workout programs").`,
        `Money between a coach and their trainees (for training sessions or session packs) is agreed between them. We are not part of it and cannot refund it.`,
      ],
    },
    {
      title: `Refund of your first purchase`,
      text: [
        `Changed your mind? Ask within 14 calendar days of your first payment and we refund it in full. No questions asked.`,
        `This applies only to your first purchase. Later payments (renewals, a new plan after cancelling, a higher level) are not refunded, because you can cancel before the next payment.`,
      ],
    },
    {
      title: `Cancel any time`,
      text: [
        `Cancel in the app (Profile -> Billing -> Cancel plan) or by writing to us. Cancelling is as easy as subscribing: one button, no calls, no questions.`,
        `You keep full access until the end of the period you already paid for, and you will not be charged again. Your data stays.`,
      ],
    },
    {
      title: `Level changes`,
      text: [
        `Your level (by number of clients) only changes at the next payment. There is no extra charge and no refund in the middle of a period.`,
      ],
    },
    {
      title: `If something goes wrong on our side`,
      text: [
        `If the app was broken or unavailable for a long time because of us, tell us and we will refund that time, or the whole period if it was unusable.`,
        `If you were charged twice or by mistake, we refund the extra payment.`,
      ],
    },
    {
      title: `How to ask for a refund`,
      text: [
        `Write to ${L.email} from the email of your account. We answer within a few working days.`,
        `Payments are processed by Flitt (a licensed payment service provider in Georgia). The refund goes back to the same card you paid with, usually within 5-10 working days, depending on your bank.`,
      ],
    },
    {
      title: `Your legal rights`,
      text: [
        `Nothing on this page takes away any right you have under consumer law.`,
      ],
    },
  ],
}

export const refundKa: LegalDoc = {
  title: `საცდელი პერიოდი, გაუქმება და თანხის დაბრუნება`,
  intro: `როგორ მუშაობს უფასო საცდელი პერიოდი, როგორ გააუქმოთ პაკეტი და როდის დაგიბრუნდებათ თანხა. მოკლედ და მარტივად, წვრილი შრიფტის გარეშე.`,
  sections: [
    {
      title: `უფასო საცდელი პერიოდი`,
      text: [
        `ყოველი ახალი მწვრთნელი იღებს 14 უფასო დღეს, ყველა ფუნქციით. საცდელი პერიოდი იწყება, როცა თქვენს მწვრთნელის ანგარიშს დავადასტურებთ. დასაწყებად ბარათი არ არის საჭირო.`,
        `საცდელი პერიოდის დასრულებამდე აპი შეგახსენებთ. თუ ფასიან პაკეტს არ აირჩევთ, არაფერი ჩამოგეჭრებათ. თქვენი ანგარიში და მონაცემები რჩება და გაგრძელებისთვის მოგვიანებითაც შეგიძლიათ გადაიხადოთ.`,
      ],
    },
    {
      title: `ვინ იხდის`,
      text: [
        `გამოწერას იხდიან მწვრთნელები. მოვარჯიშეებისთვის აპი უფასოა. მწვრთნელის გარეშე მოვარჯიშეს შეუძლია, სურვილისამებრ, შეიძინოს ვარჯიშის პროგრამა ერთჯერადი გადახდით. პროგრამაზე წვდომა იხსნება დაუყოვნებლივ, ამიტომ თანხა არ ბრუნდება, გარდა ტექნიკური ხარვეზისა, რომელსაც ვერ გამოვასწორებთ (იხ. გამოყენების წესები, „ვარჯიშის პროგრამების შეძენა“).`,
        `ფული მწვრთნელსა და მის მოვარჯიშეებს შორის (ვარჯიშებზე ან სესიების პაკეტებზე) მათ შორის თანხმდება. ჩვენ ამაში არ ვმონაწილეობთ და მის დაბრუნებას ვერ შევძლებთ.`,
      ],
    },
    {
      title: `პირველი შენაძენის თანხის დაბრუნება`,
      text: [
        `გადაიფიქრეთ? მოგვწერეთ პირველი გადახდიდან 14 კალენდარული დღის განმავლობაში და სრულად დაგიბრუნებთ. კითხვების გარეშე.`,
        `ეს ეხება მხოლოდ პირველ შენაძენს. შემდეგი გადახდები (განახლება, ახალი პაკეტი გაუქმების შემდეგ, უფრო მაღალი დონე) არ ბრუნდება, რადგან შემდეგ გადახდამდე გაუქმება ყოველთვის შეგიძლიათ.`,
      ],
    },
    {
      title: `გააუქმეთ ნებისმიერ დროს`,
      text: [
        `გააუქმეთ აპში (პროფილი -> გადახდები -> პაკეტის გაუქმება) ან მოგვწერეთ. გაუქმება ისეთივე მარტივია, როგორც გამოწერა: ერთი ღილაკი, ზარებისა და კითხვების გარეშე.`,
        `სრული წვდომა გრჩებათ უკვე გადახდილი პერიოდის ბოლომდე და აღარაფერი ჩამოგეჭრებათ. თქვენი მონაცემები რჩება.`,
      ],
    },
    {
      title: `დონის ცვლილება`,
      text: [
        `თქვენი დონე (კლიენტების რაოდენობით) იცვლება მხოლოდ შემდეგი გადახდისას. პერიოდის შუაში არც დამატებითი გადახდაა და არც თანხის დაბრუნება.`,
      ],
    },
    {
      title: `თუ ჩვენი მხრიდან რამე არასწორად წავიდა`,
      text: [
        `თუ ჩვენი ბრალით აპი დიდი ხნით არ მუშაობდა, გვითხარით და ამ დროის თანხას დაგიბრუნებთ, ან მთელი პერიოდის თანხას, თუ აპით სარგებლობა შეუძლებელი იყო.`,
        `თუ თანხა ორჯერ ან შეცდომით ჩამოგეჭრათ, ზედმეტ გადახდას დაგიბრუნებთ.`,
      ],
    },
    {
      title: `როგორ მოითხოვოთ თანხის დაბრუნება`,
      text: [
        `მოგვწერეთ ${L.email}-ზე თქვენი ანგარიშის ელფოსტიდან. გიპასუხებთ რამდენიმე სამუშაო დღეში.`,
        `გადახდებს ამუშავებს Flitt (საქართველოში ლიცენზირებული გადახდის მომსახურების პროვაიდერი). თანხა ბრუნდება იმავე ბარათზე, რომლითაც გადაიხადეთ, ჩვეულებრივ 5-10 სამუშაო დღეში, თქვენი ბანკის მიხედვით.`,
      ],
    },
    {
      title: `თქვენი კანონიერი უფლებები`,
      text: [
        `ამ გვერდზე დაწერილი არაფერი გართმევთ იმ უფლებებს, რომლებიც მომხმარებელთა უფლებების დაცვის კანონით გაქვთ.`,
      ],
    },
  ],
}

// Russian: a translation for convenience (2026-11-23), not checked by the lawyer. If it differs, the
// Georgian and English texts above count (LegalPage shows this note on Russian pages).
export const refundRu: LegalDoc = {
  title: `Пробный период, отмена и возвраты`,
  intro: `Как работает бесплатный пробный период, как отменить подписку и когда ты получаешь деньги обратно. Коротко и просто, без мелкого шрифта.`,
  sections: [
    {
      title: `Бесплатный пробный период`,
      text: [
        `Каждый новый тренер получает 14 дней бесплатно, со всеми функциями. Пробный период начинается, когда мы одобряем твой тренерский аккаунт. Для старта карта не нужна.`,
        `Приложение напомнит тебе до конца пробного периода. Если ты не выберешь платный тариф, ничего не списывается. Аккаунт и данные остаются, и ты можешь оплатить позже, чтобы продолжить.`,
      ],
    },
    {
      title: `Кто платит`,
      text: [
        `Тренеры платят подписку. Для тренирующихся приложение бесплатное. Тренирующийся без тренера может по желанию купить программу тренировок разовой оплатой. Доступ к программе открывается сразу, поэтому деньги не возвращаются, кроме технической ошибки, которую мы не можем исправить (см. Условия использования, «Покупка программ тренировок»).`,
        `Деньги между тренером и его учениками (за тренировки или пакеты занятий) — это их договорённость. Мы в ней не участвуем и не можем их вернуть.`,
      ],
    },
    {
      title: `Возврат первой покупки`,
      text: [
        `Передумал? Попроси в течение 14 календарных дней после первого платежа, и мы вернём его полностью. Без вопросов.`,
        `Это касается только первой покупки. Последующие платежи (продления, новый тариф после отмены, более высокий уровень) не возвращаются, потому что ты можешь отменить подписку до следующего платежа.`,
      ],
    },
    {
      title: `Отмена в любое время`,
      text: [
        `Отмени в приложении (Профиль -> Оплата -> Отменить тариф) или напиши нам. Отменить так же просто, как подписаться: одна кнопка, без звонков и вопросов.`,
        `Полный доступ сохраняется до конца уже оплаченного периода, и больше с тебя ничего не спишут. Твои данные остаются.`,
      ],
    },
    {
      title: `Смена уровня`,
      text: [
        `Твой уровень (по числу учеников) меняется только при следующем платеже. Посреди периода нет ни доплат, ни возвратов.`,
      ],
    },
    {
      title: `Если что-то пошло не так с нашей стороны`,
      text: [
        `Если приложение долго не работало или было недоступно по нашей вине, сообщи нам, и мы вернём деньги за это время, или за весь период, если пользоваться было невозможно.`,
        `Если с тебя списали дважды или по ошибке, мы вернём лишний платёж.`,
      ],
    },
    {
      title: `Как запросить возврат`,
      text: [
        `Напиши на ${L.email} с email своего аккаунта. Мы отвечаем в течение нескольких рабочих дней.`,
        `Платежи обрабатывает Flitt (лицензированный поставщик платёжных услуг в Грузии). Деньги возвращаются на ту же карту, с которой ты платил, обычно в течение 5-10 рабочих дней, в зависимости от банка.`,
      ],
    },
    {
      title: `Твои законные права`,
      text: [
        `Ничто на этой странице не отменяет твоих прав по закону о защите прав потребителей.`,
      ],
    },
  ],
}
