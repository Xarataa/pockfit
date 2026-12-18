import { LEGAL, type LegalDoc } from '../lib/legal'

// Cookies and storage notice, English and Georgian side by side (long legal text lives here, not in ka.ts).
// Word for word the lawyer-checked text, docs/PockFit legal pages - lawyer checked.docx
// (2026-11-15). Do not reword: change only together with the lawyer. Business details (name, ID, address, email, site) come from LEGAL.
const L = LEGAL

export const cookiesEn: LegalDoc = {
  title: `Cookies and storage on your device`,
  intro: `PockFit does not use advertising or tracking cookies. We count visits to the public pages anonymously (Vercel Web Analytics), which stores nothing on your device. We only keep on your phone or computer what the app needs to work.`,
  sections: [
    {
      title: `What we keep on your device`,
      text: [
        `Your login, so you stay logged in (removed when you log out).`,
        `Your settings: language, colour theme, skin, and whether you closed the "install the app" banner.`,
        `The app files, so the app opens quickly and phone notifications work.`,
      ],
    },
    {
      title: `Why there is no cookie banner`,
      text: [
        `This storage is strictly necessary for the app to work, so the law does not require asking first. If we ever add anything that stores tracking data on your device, we will ask for your consent before using it.`,
      ],
    },
    {
      title: `How to remove it`,
      text: [
        `Log out, or clear the site data for ${L.domain} in your browser settings. You will need to log in again.`,
      ],
    },
  ],
}

export const cookiesKa: LegalDoc = {
  title: `Cookie-ები და შენახვა თქვენს მოწყობილობაზე`,
  intro: `PockFit არ იყენებს სარეკლამო ან თვალთვალის cookie-ებს. საჯარო გვერდების ვიზიტებს ანონიმურად ვითვლით (Vercel Web Analytics), რაც თქვენს მოწყობილობაზე არაფერს ინახავს. ტელეფონზე ან კომპიუტერზე ვინახავთ მხოლოდ იმას, რაც აპის მუშაობისთვისაა საჭირო.`,
  sections: [
    {
      title: `რას ვინახავთ თქვენს მოწყობილობაზე`,
      text: [
        `თქვენი შესვლა, რომ შესული დარჩეთ (იშლება, როცა გამოხვალთ).`,
        `თქვენი პარამეტრები: ენა, ფერის თემა, სკინი და დახურეთ თუ არა ბანერი „დააინსტალირეთ აპი“.`,
        `აპის ფაილები, რომ აპი სწრაფად გაიხსნას და ტელეფონის შეტყობინებები იმუშაოს.`,
      ],
    },
    {
      title: `რატომ არ არის cookie-ების ბანერი`,
      text: [
        `ეს შენახვა მკაცრად აუცილებელია აპის მუშაობისთვის, ამიტომ კანონი წინასწარ თანხმობას არ ითხოვს. თუ ოდესმე დავამატებთ რამეს, რაც თქვენს მოწყობილობაზე თვალთვალის მონაცემებს შეინახავს, გამოყენებამდე თანხმობას მოგთხოვთ.`,
      ],
    },
    {
      title: `როგორ წაშალოთ`,
      text: [
        `გამოდით აპიდან ან ბრაუზერის პარამეტრებში წაშალეთ ${L.domain}-ის მონაცემები. ამის შემდეგ ხელახლა შესვლა დაგჭირდებათ.`,
      ],
    },
  ],
}

// Russian: a translation for convenience (2026-11-23), not checked by the lawyer. If it differs, the
// Georgian and English texts above count (LegalPage shows this note on Russian pages).
export const cookiesRu: LegalDoc = {
  title: `Cookies и хранение данных на твоём устройстве`,
  intro: `PockFit не использует рекламные или отслеживающие cookies. Мы анонимно считаем посещения публичных страниц (Vercel Web Analytics), при этом на твоём устройстве ничего не сохраняется. На твоём телефоне или компьютере мы храним только то, что нужно для работы приложения.`,
  sections: [
    {
      title: `Что мы храним на твоём устройстве`,
      text: [
        `Твой вход в аккаунт, чтобы ты оставался в системе (удаляется, когда ты выходишь).`,
        `Твои настройки: язык, цветовая тема, оформление и закрыл ли ты баннер «установи приложение».`,
        `Файлы приложения, чтобы оно быстро открывалось и работали уведомления на телефон.`,
      ],
    },
    {
      title: `Почему нет баннера о cookies`,
      text: [
        `Это хранение строго необходимо для работы приложения, поэтому закон не требует спрашивать заранее. Если мы когда-нибудь добавим что-то, что хранит на твоём устройстве данные для отслеживания, мы попросим твоё согласие до того, как начнём это использовать.`,
      ],
    },
    {
      title: `Как это удалить`,
      text: [
        `Выйди из аккаунта или очисти данные сайта ${L.domain} в настройках браузера. После этого нужно будет войти снова.`,
      ],
    },
  ],
}
