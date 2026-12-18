// Billing emails through Resend (102_billing_emails.sql), in the same look as the Supabase emails
// (supabase/email-templates). Georgian first, then English, then Russian (only while the 'russian' switch
// is On for everyone, 114_russian_names.sql). Vercel env: RESEND_API_KEY (sending access).
// Called every minute from api/nudges.js.
export const FROM = 'PockFit <no-reply@pockfit.ge>'
const MONTHS_KA = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი']
const MONTHS_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const gel = (tetri) => `${(Number(tetri) / 100).toFixed(2)} ₾`
function tbilisi(iso) {
  // the date in Georgia (UTC+4)
  const d = new Date(new Date(iso).getTime() + 4 * 3600 * 1000)
  return { day: d.getUTCDate(), m: d.getUTCMonth(), y: d.getUTCFullYear() }
}
const dateKa = (iso) => { const t = tbilisi(iso); return `${t.day} ${MONTHS_KA[t.m]}, ${t.y}` }
const dateEn = (iso) => { const t = tbilisi(iso); return `${MONTHS_EN[t.m]} ${t.day}, ${t.y}` }
const dateRu = (iso) => { const t = tbilisi(iso); return `${t.day} ${MONTHS_RU[t.m]} ${t.y}` }

// the Russian part of the emails only while Admin → Updates → Russian language is On for everyone
export async function russianOn(db) {
  try {
    const { data } = await db.from('features').select('mode').eq('key', 'russian').maybeSingle()
    return data?.mode === 'on'
  } catch {
    return false
  }
}

export function row(k, v) {
  return `<tr><td style="padding:8px 0;font-size:14px;color:#6B6280;border-bottom:1px solid #F0E4DE;">${k}</td><td align="right" style="padding:8px 0;font-size:14px;font-weight:700;color:#1E1633;border-bottom:1px solid #F0E4DE;">${v}</td></tr>`
}

export function layout({ titleKa, textKa, rowsKa, titleEn, textEn, rowsEn, titleRu, textRu, rowsRu, button }) {
  const btn = button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-top:18px;"><tr><td align="center" style="border-radius:12px;background:#FF5A3C;"><a href="${button.url}" style="display:block;padding:14px 18px;font-size:15px;font-weight:800;color:#1E1633;text-decoration:none;">${button.ka} · ${button.en}${titleRu && button.ru ? ` · ${button.ru}` : ''}</a></td></tr></table>`
    : ''
  return `<!doctype html><html lang="ka"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>PockFit</title></head>
<body style="margin:0;padding:0;background:#FFF6F1;font-family:'Noto Sans Georgian','Segoe UI',Helvetica,Arial,sans-serif;color:#1E1633;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF6F1;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border-radius:20px;overflow:hidden;">
<tr><td style="background:#1E1633;padding:24px 24px 22px;">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:10px;"><img src="https://www.pockfit.ge/icon-192.png" width="40" height="40" alt="" style="display:block;border-radius:11px;"></td>
    <td style="font-size:24px;font-weight:800;color:#FFFFFF;">Pock<span style="color:#FF5A3C;">Fit</span></td>
  </tr></table>
  <p style="margin:10px 0 0;font-size:13px;font-weight:600;color:#CFC7E2;">მთელი ფიტნესი შენს ჯიბეში · Whole fitness in your pocket</p>
</td></tr>
<tr><td style="padding:26px 24px 8px;">
  <h1 style="margin:0 0 10px;font-size:22px;line-height:1.25;font-weight:800;">${titleKa}</h1>
  <p style="margin:0 0 12px;font-size:15px;line-height:1.55;color:#4A4260;">${textKa}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rowsKa}</table>
  ${btn}
</td></tr>
<tr><td style="padding:18px 24px 0;"><div style="border-top:1px solid #F0E4DE;"></div></td></tr>
<tr><td lang="en" style="padding:18px 24px 8px;">
  <h2 style="margin:0 0 8px;font-size:18px;font-weight:800;">${titleEn}</h2>
  <p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#4A4260;">${textEn}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rowsEn}</table>
</td></tr>
${titleRu ? `<tr><td style="padding:18px 24px 0;"><div style="border-top:1px solid #F0E4DE;"></div></td></tr>
<tr><td lang="ru" style="padding:18px 24px 8px;">
  <h2 style="margin:0 0 8px;font-size:18px;font-weight:800;">${titleRu}</h2>
  <p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#4A4260;">${textRu}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rowsRu ?? ''}</table>
</td></tr>` : ''}
<tr><td style="padding:22px 24px 24px;"><p style="margin:0;font-size:12px;line-height:1.5;color:#6B6280;">
  კითხვები? · Questions?${titleRu ? ' · Вопросы?' : ''} <a href="mailto:info@pockfit.ge" style="color:#C2361C;font-weight:700;">info@pockfit.ge</a><br>
  <a href="https://www.pockfit.ge" style="color:#6B6280;">www.pockfit.ge</a></p></td></tr>
</table></td></tr></table></body></html>`
}

const BILLING_URL = 'https://www.pockfit.ge/coach/settings/billing'

// one email for a row from claim_billing_emails(): { kind, amount_tetri, plan, on_date, last4 }
export function billingEmail(r, ru = false) {
  const yearly = r.plan === 'yearly'
  const planKa = yearly ? 'წლიური' : 'თვიური'
  const planEn = yearly ? 'Yearly' : 'Monthly'
  const planRu = yearly ? 'Годовой' : 'Помесячный'
  const card = r.last4 ? `•••• ${esc(r.last4)}` : '—'
  if (r.kind === 'charge_soon') {
    return {
      subject: `შემდეგი გადახდა ${dateKa(r.on_date)} · Next payment ${dateEn(r.on_date)} | PockFit`,
      html: layout({
        titleKa: 'შეხსენება შემდეგ გადახდაზე',
        textKa: `${dateKa(r.on_date)}-ს თქვენი შენახული ბარათიდან ავტომატურად ჩამოიჭრება PockFit-ის გამოწერის თანხა. თუ გაგრძელება არ გსურთ, გააუქმეთ მანამდე: პარამეტრები → გადახდები.`,
        rowsKa: row('თანხა', gel(r.amount_tetri)) + row('თარიღი', dateKa(r.on_date)) + row('პაკეტი', planKa) + row('ბარათი', card),
        titleEn: 'Your next payment',
        textEn: `On ${dateEn(r.on_date)} the PockFit subscription is charged automatically to your saved card. To stop it, cancel before then: Settings → Billing.`,
        rowsEn: row('Amount', gel(r.amount_tetri)) + row('Date', dateEn(r.on_date)) + row('Plan', planEn) + row('Card', card),
        ...(ru ? {
          titleRu: 'Твой следующий платёж',
          textRu: `${dateRu(r.on_date)} подписка PockFit будет автоматически списана с сохранённой карты. Чтобы это остановить, отмени её до этой даты: Настройки → Оплата.`,
          rowsRu: row('Сумма', gel(r.amount_tetri)) + row('Дата', dateRu(r.on_date)) + row('Тариф', planRu) + row('Карта', card),
        } : {}),
        button: { url: BILLING_URL, ka: 'გადახდების ნახვა', en: 'View billing', ru: 'Посмотреть оплату' },
      }),
    }
  }
  if (r.kind === 'receipt') {
    return {
      subject: `გადახდა მიღებულია · Payment received ${gel(r.amount_tetri)} | PockFit`,
      html: layout({
        titleKa: 'გმადლობთ! გადახდა მიღებულია',
        textKa: 'თქვენი PockFit-ის გამოწერა აქტიურია.',
        rowsKa: row('თანხა', gel(r.amount_tetri)) + row('პაკეტი', planKa) + row('ბარათი', card) + (r.on_date ? row('შემდეგი გადახდა', dateKa(r.on_date)) : ''),
        titleEn: 'Thank you! Payment received',
        textEn: 'Your PockFit subscription is active.',
        rowsEn: row('Amount', gel(r.amount_tetri)) + row('Plan', planEn) + row('Card', card) + (r.on_date ? row('Next payment', dateEn(r.on_date)) : ''),
        ...(ru ? {
          titleRu: 'Спасибо! Оплата получена',
          textRu: 'Твоя подписка PockFit активна.',
          rowsRu: row('Сумма', gel(r.amount_tetri)) + row('Тариф', planRu) + row('Карта', card) + (r.on_date ? row('Следующий платёж', dateRu(r.on_date)) : ''),
        } : {}),
        button: null,
      }),
    }
  }
  return {
    subject: 'გადახდა ვერ შესრულდა · Payment failed | PockFit',
    html: layout({
      titleKa: 'გადახდა ვერ შესრულდა',
      textKa: 'შენახული ბარათიდან თანხის ჩამოჭრა ვერ მოხერხდა. ხელახლა ვცდით ყოველდღე 7 დღის განმავლობაში. შეგიძლიათ ბარათი შეცვალოთ: პარამეტრები → გადახდები.',
      rowsKa: row('თანხა', gel(r.amount_tetri)) + row('ბარათი', card),
      titleEn: 'Payment failed',
      textEn: "We couldn't charge your saved card. We'll try again every day for 7 days. You can change the card: Settings → Billing.",
      rowsEn: row('Amount', gel(r.amount_tetri)) + row('Card', card),
      ...(ru ? {
        titleRu: 'Платёж не прошёл',
        textRu: 'Не удалось списать оплату с сохранённой карты. Мы будем пробовать снова каждый день в течение 7 дней. Карту можно сменить: Настройки → Оплата.',
        rowsRu: row('Сумма', gel(r.amount_tetri)) + row('Карта', card),
      } : {}),
      button: { url: BILLING_URL, ka: 'ბარათის შეცვლა', en: 'Change card', ru: 'Сменить карту' },
    }),
  }
}

// ---------- welcome email for a new coach (110_coach_welcome_email.sql) ----------
// thanks, 3 first steps and a "Book a call" button (a Google Calendar booking page of info@pockfit.ge,
// Vercel env COACH_CALL_URL). Signed "PockFit-ის გუნდი"; replies go to info@pockfit.ge.
const step = (n, bold, rest) =>
  `<tr><td valign="top" style="padding:0 10px 10px 0;width:26px;"><div style="width:26px;height:26px;line-height:26px;border-radius:13px;background:#1E1633;color:#FFFFFF;font-size:13px;font-weight:800;text-align:center;">${n}</div></td>` +
  `<td style="padding:0 0 10px;font-size:15px;line-height:1.45;color:#4A4260;"><b style="color:#1E1633;">${bold}</b> — ${rest}</td></tr>`

const button = (url, text, filled) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-top:12px;"><tr><td align="center" style="border-radius:12px;${filled ? 'background:#FF5A3C;' : 'border:1.5px solid #F0E4DE;'}"><a href="${url}" style="display:block;padding:14px 18px;font-size:15px;font-weight:800;color:#1E1633;text-decoration:none;">${text}</a></td></tr></table>`

export function welcomeEmail(fullName, callUrl, ru = false) {
  const first = esc(String(fullName ?? '').trim().split(/\s+/)[0] ?? '')
  const titleKa = first ? `მოგესალმებით PockFit-ში, ${first}! 🎉` : 'მოგესალმებით PockFit-ში! 🎉'
  const titleEn = first ? `Welcome to PockFit, ${first}!` : 'Welcome to PockFit!'
  const titleRu = first ? `Добро пожаловать в PockFit, ${first}!` : 'Добро пожаловать в PockFit!'
  const call = esc(callUrl)
  const html = `<!doctype html><html lang="ka"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>PockFit</title></head>
<body style="margin:0;padding:0;background:#FFF6F1;font-family:'Noto Sans Georgian','Segoe UI',Helvetica,Arial,sans-serif;color:#1E1633;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF6F1;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#FFFFFF;border-radius:20px;overflow:hidden;">
<tr><td style="background:#1E1633;padding:24px 24px 22px;">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:10px;"><img src="https://www.pockfit.ge/icon-192.png" width="40" height="40" alt="" style="display:block;border-radius:11px;"></td>
    <td style="font-size:24px;font-weight:800;color:#FFFFFF;">Pock<span style="color:#FF5A3C;">Fit</span></td>
  </tr></table>
  <p style="margin:10px 0 0;font-size:13px;font-weight:600;color:#CFC7E2;">მთელი ფიტნესი შენს ჯიბეში · Whole fitness in your pocket</p>
</td></tr>
<tr><td style="padding:26px 24px 8px;">
  <h1 style="margin:0 0 10px;font-size:22px;line-height:1.25;font-weight:800;">${titleKa}</h1>
  <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#4A4260;">დიდი მადლობა, რომ PockFit აირჩიეთ. თქვენი ანგარიში დადასტურებულია და უკვე შეგიძლიათ დაიწყოთ. პირველი ნაბიჯები:</p>
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
    ${step(1, 'დაამატეთ პირველი მოსწავლე', 'მოსწავლეები → +')}
    ${step(2, 'შექმენით პროგრამა', 'პროგრამები → +')}
    ${step(3, 'მიანიჭეთ და გაუგზავნეთ მოწვევის ბმული', 'მოსწავლე შემოვა და ვარჯიშს დაიწყებს')}
  </table>
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin-top:8px;"><tr><td style="background:#FBF1EC;border-radius:16px;padding:16px;">
    <p style="margin:0 0 4px;font-size:16px;font-weight:800;">დახმარება გჭირდებათ? 📞</p>
    <p style="margin:0;font-size:14px;line-height:1.55;color:#4A4260;">დაჯავშნეთ უფასო 15-წუთიანი ზარი. ჩვენი გუნდი დაგირეკავთ და პირველ ნაბიჯებს ერთად გავივლით.</p>
    ${button(call, 'ზარის დაჯავშნა · Book a call', true)}
  </td></tr></table>
  ${button('https://www.pockfit.ge/coach', 'PockFit-ის გახსნა · Open PockFit', false)}
  <p style="margin:16px 0 0;font-size:13px;line-height:1.55;color:#6B6280;">თქვენი პაკეტი და გადახდები იმართება საიტზე: <a href="https://www.pockfit.ge" style="color:#C2361C;font-weight:700;">www.pockfit.ge</a></p>
  <p style="margin:18px 0 0;font-size:15px;line-height:1.55;color:#4A4260;">წარმატებებს გისურვებთ,<br><b style="color:#1E1633;">PockFit-ის გუნდი</b></p>
</td></tr>
<tr><td style="padding:18px 24px 0;"><div style="border-top:1px solid #F0E4DE;"></div></td></tr>
<tr><td lang="en" style="padding:18px 24px 8px;">
  <h2 style="margin:0 0 8px;font-size:18px;font-weight:800;">${titleEn}</h2>
  <p style="margin:0 0 10px;font-size:14px;line-height:1.55;color:#4A4260;">Thank you for choosing PockFit. Your account is approved and you can start now: 1) add your first trainee, 2) create a program, 3) assign it and send the invite link.</p>
  <p style="margin:0 0 10px;font-size:14px;line-height:1.55;color:#4A4260;">Need help? <a href="${call}" style="color:#C2361C;font-weight:700;">Book a free 15-minute call</a>, and our team will go through the first steps with you.</p>
  <p style="margin:0 0 10px;font-size:13px;line-height:1.55;color:#6B6280;">Your plan and payments are managed at <a href="https://www.pockfit.ge" style="color:#C2361C;font-weight:700;">www.pockfit.ge</a>.</p>
  <p style="margin:0;font-size:14px;line-height:1.55;color:#4A4260;">Best wishes,<br><b style="color:#1E1633;">The PockFit team</b></p>
</td></tr>
${ru ? `<tr><td style="padding:18px 24px 0;"><div style="border-top:1px solid #F0E4DE;"></div></td></tr>
<tr><td lang="ru" style="padding:18px 24px 8px;">
  <h2 style="margin:0 0 8px;font-size:18px;font-weight:800;">${titleRu}</h2>
  <p style="margin:0 0 10px;font-size:14px;line-height:1.55;color:#4A4260;">Спасибо, что выбрал PockFit. Твой аккаунт одобрен, и можно начинать: 1) добавь первого ученика, 2) создай программу, 3) назначь её и отправь ссылку-приглашение.</p>
  <p style="margin:0 0 10px;font-size:14px;line-height:1.55;color:#4A4260;">Нужна помощь? <a href="${call}" style="color:#C2361C;font-weight:700;">Запишись на бесплатный 15-минутный звонок</a>, и наша команда пройдёт с тобой первые шаги.</p>
  <p style="margin:0 0 10px;font-size:13px;line-height:1.55;color:#6B6280;">Тарифом и оплатой можно управлять на <a href="https://www.pockfit.ge" style="color:#C2361C;font-weight:700;">www.pockfit.ge</a>.</p>
  <p style="margin:0;font-size:14px;line-height:1.55;color:#4A4260;">Удачи,<br><b style="color:#1E1633;">Команда PockFit</b></p>
</td></tr>` : ''}
<tr><td style="padding:22px 24px 24px;"><p style="margin:0;font-size:12px;line-height:1.5;color:#6B6280;">
  კითხვები? · Questions? <a href="mailto:info@pockfit.ge" style="color:#C2361C;font-weight:700;">info@pockfit.ge</a><br>
  <a href="https://www.pockfit.ge" style="color:#6B6280;">www.pockfit.ge</a></p></td></tr>
</table></td></tr></table></body></html>`
  return { subject: 'მოგესალმებით PockFit-ში! 🎉 · Welcome to PockFit', html }
}

// send the waiting welcomes; nothing is sent (they wait, up to 3 days) until COACH_CALL_URL is set
export async function sendWelcomeEmails(db) {
  const key = process.env.RESEND_API_KEY
  const callUrl = process.env.COACH_CALL_URL
  if (!key || !callUrl || !/^https:\/\//.test(callUrl)) return { welcomeEmails: 0 }
  const { data: rows, error } = await db.rpc('claim_welcome_emails')
  if (error || !rows?.length) return { welcomeEmails: 0 }
  const ru = await russianOn(db)
  let sent = 0
  for (const r of rows) {
    try {
      const { data: u } = await db.auth.admin.getUserById(r.coach_id)
      const to = u?.user?.email
      if (!to) continue
      const { subject, html } = welcomeEmail(r.full_name, callUrl, ru)
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: FROM, to: [to], reply_to: 'info@pockfit.ge', subject, html }),
      })
      if (res.ok) sent++
    } catch { /* a failed welcome never stops the timer */ }
  }
  return { welcomeEmails: rows.length, welcomeEmailsSent: sent }
}

// ---------- alert for the admin: a new coach is waiting for approval (112_new_coach_alert.sql) ----------
// Sent at any hour, within a minute of the sign-up, to ADMIN_ALERT_EMAIL (Vercel env; default info@pockfit.ge).
// The button only opens /admin: approving works there exactly as before.
const EXPERIENCE_KA = { lt1: '1 წელზე ნაკლები', '1-3': '1–3 წელი', '3-5': '3–5 წელი', '5+': '5+ წელი' }
const linkTo = (v) => {
  const raw = String(v ?? '').trim()
  if (!raw) return '—'
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  return `<a href="${esc(url)}" style="color:#5236D6;">${esc(raw)}</a>`
}
export function newCoachEmail(r) {
  const name = esc(String(r.full_name ?? '').trim() || '—')
  const rows =
    row('სახელი · Name', name) +
    row('ელფოსტა · Email', esc(r.email ?? '—')) +
    row('გამოცდილება · Experience', esc(EXPERIENCE_KA[r.experience] ?? '—')) +
    row('გვერდი · Page', linkTo(r.social_link)) +
    row('სერტიფიკატი · Certificate', esc(r.certificate || '—'))
  return {
    subject: `🆕 ახალი მწვრთნელი: ${String(r.full_name ?? '').trim() || 'უსახელო'} · New coach | PockFit`,
    html: layout({
      titleKa: '🆕 ახალი მწვრთნელი ელოდება დამტკიცებას',
      textKa: 'გადახედე მის გვერდს და დაამტკიცე ადმინ პანელში (მწვრთნელები).',
      rowsKa: rows,
      titleEn: 'A new coach is waiting for approval',
      textEn: 'Check their page and approve them in the admin panel (Coaches).',
      rowsEn: '',
      button: { url: 'https://www.pockfit.ge/admin', ka: 'გახსენი და დაამტკიცე', en: 'Open and approve' },
    }),
  }
}

export async function sendNewCoachAlerts(db) {
  const key = process.env.RESEND_API_KEY
  if (!key) return { coachAlerts: 0 }
  const to = process.env.ADMIN_ALERT_EMAIL || 'info@pockfit.ge'
  const { data: rows, error } = await db.rpc('claim_new_coach_alerts')
  if (error || !rows?.length) return { coachAlerts: 0 }
  let sent = 0
  for (const r of rows) {
    try {
      const { data: u } = await db.auth.admin.getUserById(r.coach_id)
      const { subject, html } = newCoachEmail({ ...r, email: u?.user?.email })
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: FROM, to: [to], subject, html }),
      })
      if (res.ok) sent++
    } catch { /* a failed alert never stops the timer */ }
  }
  return { coachAlerts: rows.length, coachAlertsSent: sent }
}

// ---------- trial reminders by email (3 days, 1 day, ended) ----------
// The App Store / Google Play app can't say "choose a plan", so these reach every coach by email too,
// with a button to the website (Apple and Google allow emails about paying on the website).
const PLANS_URL = 'https://www.pockfit.ge/coach/plans'
export function trialEmail(kind, fullName, daysLeft, clients, ru = false) {
  const first = esc(String(fullName ?? '').trim().split(/\s+/)[0] ?? '')
  const ends = new Date(Date.now() + Math.max(0, Number(daysLeft) || 0) * 86400000).toISOString()
  const hi = first ? `${first}, ` : ''
  const T = {
    trial_3: {
      subject: 'უფასო პერიოდი 3 დღეში მთავრდება · Your free trial ends in 3 days | PockFit',
      titleKa: 'უფასო პერიოდი 3 დღეში მთავრდება', titleEn: 'Your free trial ends in 3 days',
      textKa: `${hi}PockFit-ის უფასო პერიოდი 3 დღეში მთავრდება (${dateKa(ends)}). რომ გააგრძელოთ, აირჩიეთ პაკეტი ჩვენს საიტზე. აპი ავტომატურად გაიხსნება იმავე ანგარიშით.`,
      textEn: `${hi}your PockFit trial ends on ${dateEn(ends)}. To keep going, choose a plan on our website. The app unlocks on its own with the same account.`,
      titleRu: 'Пробный период закончится через 3 дня',
      textRu: `${hi}твой пробный период PockFit закончится ${dateRu(ends)}. Чтобы продолжить, выбери тариф на нашем сайте. Приложение откроется само, с тем же аккаунтом.`,
    },
    trial_1: {
      subject: 'უფასო პერიოდი ხვალ მთავრდება · Your free trial ends tomorrow | PockFit',
      titleKa: 'უფასო პერიოდი ხვალ მთავრდება', titleEn: 'Your free trial ends tomorrow',
      textKa: `${hi}PockFit-ის უფასო პერიოდი ხვალ მთავრდება. აირჩიეთ პაკეტი ჩვენს საიტზე, რომ არაფერი შეჩერდეს.`,
      textEn: `${hi}your PockFit trial ends tomorrow. Choose a plan on our website so nothing stops.`,
      titleRu: 'Пробный период заканчивается завтра',
      textRu: `${hi}твой пробный период PockFit заканчивается завтра. Выбери тариф на нашем сайте, чтобы ничего не остановилось.`,
    },
    ended: {
      subject: 'უფასო პერიოდი დასრულდა · Your free trial has ended | PockFit',
      titleKa: 'უფასო პერიოდი დასრულდა', titleEn: 'Your free trial has ended',
      textKa: `${hi}მოსწავლეები და ყველა მონაცემი დაცულია, არაფერი წაშლილა. აირჩიეთ პაკეტი ჩვენს საიტზე და ყველაფერი ისევ გაიხსნება, როგორც დატოვეთ.`,
      textEn: `${hi}your clients and all data are safe, nothing is deleted. Choose a plan on our website and everything opens again, exactly as you left it.`,
      titleRu: 'Пробный период закончился',
      textRu: `${hi}твои ученики и все данные в сохранности, ничего не удалено. Выбери тариф на нашем сайте, и всё снова откроется точно как было.`,
    },
  }[kind]
  if (!T) return null
  const rowsKa = (kind !== 'ended' ? row('მთავრდება', dateKa(ends)) : '') + row('აქტიური მოსწავლეები', String(clients))
  const rowsEn = (kind !== 'ended' ? row('Ends', dateEn(ends)) : '') + row('Active clients', String(clients))
  const rowsRu = (kind !== 'ended' ? row('Заканчивается', dateRu(ends)) : '') + row('Активные ученики', String(clients))
  return {
    subject: T.subject,
    html: layout({
      titleKa: T.titleKa, textKa: T.textKa, rowsKa,
      titleEn: T.titleEn, textEn: T.textEn, rowsEn,
      ...(ru ? { titleRu: T.titleRu, textRu: T.textRu, rowsRu } : {}),
      button: { url: PLANS_URL, ka: 'პაკეტის არჩევა', en: 'Choose a plan', ru: 'Выбрать тариф' },
    }),
  }
}

export async function sendTrialEmail(db, r) {
  const key = process.env.RESEND_API_KEY
  if (!key) return false
  try {
    const [{ data: u }, { data: p }, { count }, ru] = await Promise.all([
      db.auth.admin.getUserById(r.to_coach),
      db.from('profiles').select('full_name').eq('id', r.to_coach).maybeSingle(),
      db.from('clients').select('id', { count: 'exact', head: true }).eq('coach_id', r.to_coach).eq('status', 'active'),
      russianOn(db),
    ])
    const to = u?.user?.email
    const mail = trialEmail(r.kind, p?.full_name, r.days_left, count ?? 0, ru)
    if (!to || !mail) return false
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [to], reply_to: 'info@pockfit.ge', subject: mail.subject, html: mail.html }),
    })
    return res.ok
  } catch {
    return false
  }
}

// send the due billing emails; a missing key or a failed email never stops the timer
export async function sendBillingEmails(db) {
  const key = process.env.RESEND_API_KEY
  if (!key) return { billingEmails: 0 }
  const { data: rows, error } = await db.rpc('claim_billing_emails')
  if (error || !rows?.length) return { billingEmails: 0 }
  const ru = await russianOn(db)
  let sent = 0
  for (const r of rows) {
    try {
      const { data: u } = await db.auth.admin.getUserById(r.coach_id)
      const to = u?.user?.email
      if (!to) continue
      const { subject, html } = billingEmail(r, ru)
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: FROM, to: [to], subject, html }),
      })
      if (res.ok) sent++
    } catch { /* the app still shows the dates on the Billing screen */ }
  }
  return { billingEmails: rows.length, billingEmailsSent: sent }
}

// ---------- program shop receipt (131_shop_buy.sql) ----------
// one email per paid program: { first_name, title, amount_tetri, paid_at, order_id, workouts }
export function programReceiptEmail(r, ru = false) {
  const name = r.first_name ? `, ${esc(r.first_name)}` : ''
  const order = esc(String(r.order_id ?? '').slice(0, 11))
  const n = Number(r.workouts) || 0
  return {
    subject: `გადახდა მიღებულია · Payment received ${gel(r.amount_tetri)} | PockFit`,
    html: layout({
      titleKa: 'გადახდა მიღებულია',
      textKa: `გმადლობ${name}! პროგრამა „${esc(r.title)}" შენია. დაიწყე, როცა მზად იქნები${n ? `: ${n} ვარჯიში შენი ტემპით` : ''}. თანხა არ ბრუნდება (ციფრული შინაარსი).`,
      rowsKa: row('პროგრამა', esc(r.title)) + row('თანხა', gel(r.amount_tetri)) + row('თარიღი', dateKa(r.paid_at)) + row('შეკვეთა', order),
      titleEn: 'Payment received',
      textEn: `Thank you${name}! The program "${esc(r.title)}" is yours. Start when you are ready${n ? `: ${n} workouts at your own pace` : ''}. No refunds (digital content).`,
      rowsEn: row('Program', esc(r.title)) + row('Amount', gel(r.amount_tetri)) + row('Date', dateEn(r.paid_at)) + row('Order', order),
      ...(ru ? {
        titleRu: 'Оплата получена',
        textRu: `Спасибо${name}! Программа «${esc(r.title)}» твоя. Начни, когда будешь готов(а)${n ? `: ${n} тренировок в своём темпе` : ''}. Деньги не возвращаются (цифровой контент).`,
        rowsRu: row('Программа', esc(r.title)) + row('Сумма', gel(r.amount_tetri)) + row('Дата', dateRu(r.paid_at)) + row('Заказ', order),
      } : {}),
      button: { url: 'https://www.pockfit.ge/client/programs', ka: 'PockFit-ის გახსნა', en: 'Open PockFit', ru: 'Открыть PockFit' },
    }),
  }
}

export async function sendProgramReceipts(db) {
  const key = process.env.RESEND_API_KEY
  if (!key) return { programReceipts: 0 }
  const { data: rows, error } = await db.rpc('claim_program_receipts')
  if (error || !rows?.length) return { programReceipts: 0 }
  const ru = await russianOn(db)
  let sent = 0
  for (const r of rows) {
    try {
      const { data: u } = await db.auth.admin.getUserById(r.buyer_id)
      const to = u?.user?.email
      if (!to) continue
      const { subject, html } = programReceiptEmail(r, ru)
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: FROM, to: [to], subject, html }),
      })
      if (res.ok) sent++
    } catch { /* the program page still shows "Bought" */ }
  }
  return { programReceipts: rows.length, programReceiptsSent: sent }
}

// ---------- trainees: day-2 / day-5 reminders and the Monday summary (141_trainee_emails.sql) ----------
// Only for trainees with Profile → Emails on. Informal "შენ" like the trainee screens. Each one also goes
// to the phone as a notification where notifications are on (pushToUser, passed in from api/nudges.js).
const APP_URL = 'https://www.pockfit.ge/client/home'
const firstName = (n) => esc(String(n ?? '').trim().split(/\s+/)[0] ?? '')
const OFF_KA = '<br><br><span style="font-size:12px;color:#6B6280;">ამ წერილების გამორთვა: პროფილი → აპი → ელფოსტა.</span>'
const OFF_EN = '<br><br><span style="font-size:12px;color:#6B6280;">To stop these emails: Profile → App → Emails.</span>'
// the "turn off" line as a table row, for emails whose text is followed by steps
const offRow = (off) => `<tr><td colspan="2" style="padding:4px 0 0;">${off.replace('<br><br>', '')}</td></tr>`
const OFF_RU = '<br><br><span style="font-size:12px;color:#6B6280;">Отключить эти письма: Профиль → Приложение → Письма.</span>'

export function traineeReminderEmail(kind, fullName, ru = false) {
  const first = firstName(fullName)
  const hi = (ka, en, r) => (first ? [`${first}, ${ka}`, `${first}, ${en}`, `${first}, ${r}`] : [ka[0].toUpperCase() + ka.slice(1), en[0].toUpperCase() + en.slice(1), r[0].toUpperCase() + r.slice(1)])
  // 'welcome' (SQL 145: 5 minutes after the email is confirmed) is the same email as the old 'day2'
  if (kind === 'welcome' || kind === 'day2') {
    const [titleKa, titleEn, titleRu] = hi('პირველ ნაბიჯს 1 წუთი სჭირდება 💪', 'your first step takes 1 minute', 'первый шаг займёт 1 минуту')
    const rowsKa = step(1, 'აირჩიე უფასო პროგრამა', 'მზა გეგმა ვიდეოებით, ყოველი დღის ვარჯიშით') + step(2, 'ჩაწერე ერთი კვება', 'ქართული კერძებიც სიაშია') + step(3, 'დაამატე შენი წონა', 'საწყისი წერტილი, რომ მერე პროგრესი დაინახო')
    const rowsEn = step(1, 'Pick a free program', 'a ready plan with videos and a workout for every day') + step(2, 'Log one meal', 'Georgian dishes are in the list too') + step(3, 'Add your weight', 'your starting point, so you can see progress later')
    const rowsRu = step(1, 'Выбери бесплатную программу', 'готовый план с видео и тренировкой на каждый день') + step(2, 'Запиши один приём пищи', 'грузинские блюда тоже есть в списке') + step(3, 'Добавь свой вес', 'точка отсчёта, чтобы потом видеть прогресс')
    return {
      subject: 'პირველი ნაბიჯი 1 წუთია 💪 · Your first step in PockFit',
      html: layout({
        titleKa, textKa: 'შენი PockFit-ის ანგარიში მზადაა. დაიწყე ერთი პატარა ნაბიჯით:', rowsKa: rowsKa + offRow(OFF_KA),
        titleEn, textEn: 'Your PockFit account is ready. Start with one small step:', rowsEn: rowsEn + offRow(OFF_EN),
        ...(ru ? { titleRu, textRu: 'Твой аккаунт PockFit готов. Начни с одного маленького шага:', rowsRu: rowsRu + offRow(OFF_RU) } : {}),
        button: { url: APP_URL, ka: 'PockFit-ის გახსნა', en: 'Open PockFit', ru: 'Открыть PockFit' },
      }),
      push: { title: 'პირველი ნაბიჯი 1 წუთია 💪 · Your first step', body: 'აირჩიე უფასო პროგრამა ან ჩაწერე ერთი კვება · Pick a free program or log one meal' },
    }
  }
  const [titleKa, titleEn, titleRu] = hi('გაგრძელება მარტივია 🙂', 'getting back is easy', 'вернуться просто')
  return {
    subject: 'გაგრძელება მარტივია 🙂 · Getting back is easy',
    html: layout({
      titleKa, textKa: 'რამდენიმე დღე გამოტოვე? არაფერი დაკარგულა. დღეს მხოლოდ ერთი რამ გააკეთე: ერთი ვარჯიში ან ერთი კვების ჩაწერა, და ისევ გზაზე ხარ.' + OFF_KA, rowsKa: '',
      titleEn, textEn: 'Missed a few days? Nothing is lost. Do just one thing today: one workout or one meal logged, and you are back on track.' + OFF_EN, rowsEn: '',
      ...(ru ? { titleRu, textRu: 'Пропустил несколько дней? Ничего не потеряно. Сделай сегодня одно: одну тренировку или одну запись еды, и ты снова в пути.' + OFF_RU, rowsRu: '' } : {}),
      button: { url: APP_URL, ka: 'PockFit-ის გახსნა', en: 'Open PockFit', ru: 'Открыть PockFit' },
    }),
    push: { title: 'გაგრძელება მარტივია 🙂 · Getting back is easy', body: 'დღეს ერთი ვარჯიში ან ერთი კვება საკმარისია · One workout or one meal today is enough' },
  }
}

export function weeklySummaryEmail(r, ru = false) {
  const first = firstName(r.full_name)
  const kg = (v) => `${Number(v).toFixed(1)}`
  const change = r.weight_change == null ? '' : ` (${Number(r.weight_change) > 0 ? '+' : Number(r.weight_change) < 0 ? '−' : '±'}${Math.abs(Number(r.weight_change)).toFixed(1)})`
  const has = (n) => Number(n ?? 0) > 0
  const rowsKa =
    row('აქტიური დღეები', `${r.active_days} / 7`) +
    row('ვარჯიში', String(r.workouts ?? 0)) +
    (has(r.food_days) ? row('კვება ჩაწერილი', `${r.food_days} დღე`) + (has(r.avg_kcal) ? row('საშუალოდ', `${r.avg_kcal} კკალ დღეში`) : '') : '') +
    (r.weight_now != null ? row('წონა', `${kg(r.weight_now)} კგ${change}`) : '')
  const rowsEn =
    row('Active days', `${r.active_days} / 7`) +
    row('Workouts', String(r.workouts ?? 0)) +
    (has(r.food_days) ? row('Food logged', `${r.food_days} days`) + (has(r.avg_kcal) ? row('Average', `${r.avg_kcal} kcal a day`) : '') : '') +
    (r.weight_now != null ? row('Weight', `${kg(r.weight_now)} kg${change}`) : '')
  const rowsRu =
    row('Активные дни', `${r.active_days} / 7`) +
    row('Тренировки', String(r.workouts ?? 0)) +
    (has(r.food_days) ? row('Еда записана', `${r.food_days} дн.`) + (has(r.avg_kcal) ? row('В среднем', `${r.avg_kcal} ккал в день`) : '') : '') +
    (r.weight_now != null ? row('Вес', `${kg(r.weight_now)} кг${change}`) : '')
  const html = layout({
    titleKa: 'შენი კვირა ციფრებში 📊', textKa: `${first ? `${first}, ` : ''}აი, როგორ ჩაიარა გასულმა კვირამ. ამ კვირასაც გააგრძელე 💪` + OFF_KA, rowsKa,
    titleEn: 'Your week in numbers', textEn: `${first ? `${first}, ` : ''}here is how last week went. Keep it going this week!` + OFF_EN, rowsEn,
    ...(ru ? { titleRu: 'Твоя неделя в цифрах', textRu: `${first ? `${first}, ` : ''}вот как прошла прошлая неделя. Продолжай и на этой!` + OFF_RU, rowsRu } : {}),
    button: { url: APP_URL, ka: 'PockFit-ის გახსნა', en: 'Open PockFit', ru: 'Открыть PockFit' },
  })
  const bits = [`${r.active_days}/7`, `🏋️ ${r.workouts ?? 0}`, ...(has(r.food_days) ? [`🍽 ${r.food_days}`] : []), ...(r.weight_now != null ? [`⚖️ ${kg(r.weight_now)}${change}`] : [])]
  return {
    subject: 'შენი კვირა ციფრებში 📊 · Your week in numbers',
    html,
    push: { title: 'შენი კვირა ციფრებში 📊 · Your week in numbers', body: bits.join(' · ') },
  }
}

async function sendResend(key, to, subject, html) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], reply_to: 'info@pockfit.ge', subject, html }),
  })
  return res.ok
}

// the timer: claim (marks them sent at once) and send; push is pushToUser from api/_push.js
export async function sendTraineeEmails(db, push) {
  const key = process.env.RESEND_API_KEY
  if (!key) return { traineeEmails: 0 }
  const [rem, week] = await Promise.all([db.rpc('claim_trainee_reminders'), db.rpc('claim_weekly_summaries')])
  // before SQL 141 runs the functions don't exist: nothing to send
  const jobs = [
    ...(rem.error ? [] : (rem.data ?? []).map((r) => ({ uid: r.user_id, make: (ru) => traineeReminderEmail(r.kind, r.full_name, ru) }))),
    ...(week.error ? [] : (week.data ?? []).map((r) => ({ uid: r.user_id, make: (ru) => weeklySummaryEmail(r, ru) }))),
  ]
  if (!jobs.length) return { traineeEmails: 0 }
  const ru = await russianOn(db)
  let sent = 0
  for (const [i, j] of jobs.entries()) {
    // Resend allows about 2 emails a second
    if (i) await new Promise((ok) => setTimeout(ok, 600))
    try {
      const msg = j.make(ru)
      const { data: u } = await db.auth.admin.getUserById(j.uid)
      const to = u?.user?.email
      if (to && (await sendResend(key, to, msg.subject, msg.html))) sent++
      await push(db, j.uid, { ...msg.push, tag: 'pockfit-tips', url: '/client/home' }, 12 * 60 * 60).catch(() => {})
    } catch { /* one failed email never stops the timer */ }
  }
  return { traineeEmails: jobs.length, traineeEmailsSent: sent }
}

// ---------- one-off monthly report to every registered account (draft 2026-12-12, waiting for Giorgi's OK) ----------
// 3 versions: 'active' trainee (their month in numbers), 'new' trainee (signed up, logged nothing yet: a pull-in),
// 'coach' (their clients' month). Each ends with what is new in PockFit (only features that are live today).
const tile = (big, small) =>
  `<td width="50%" style="padding:5px;"><div style="background:#FBF1EC;border-radius:14px;padding:14px 12px;text-align:center;">` +
  `<div style="font-size:26px;line-height:1.1;font-weight:800;color:#1E1633;">${big}</div>` +
  `<div style="margin-top:4px;font-size:12px;font-weight:600;color:#6B6280;">${small}</div></div></td>`
const tiles = (list) => {
  let out = ''
  for (let i = 0; i < list.length; i += 2) out += `<tr>${tile(...list[i])}${list[i + 1] ? tile(...list[i + 1]) : '<td width="50%"></td>'}</tr>`
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px -5px 6px;">${out}</table>`
}
const newsKa = (coach) => coach
  ? step('🏗', 'პროგრამის ბილდერი', 'კვირები, სუპერსეტები, დროფ-სეტები და დასვენების დღეები') + step('📅', 'კალენდარი და პაკეტები', 'სესიები და დარჩენილი ვარჯიშები ერთ ადგილას') + step('🛍', 'მზა პროგრამები', 'მოსწავლეებს შეუძლიათ PockFit-ის პროგრამების დაწყება')
  : step('📋', 'უფასო მზა პროგრამები', 'დამწყებისთვისაც, ვიდეოებით') + step('🔍', 'შტრიხკოდის სკანერი', 'ეტიკეტის კითხვა აღარ გჭირდება') + step('🥟', 'ქართული კერძები', 'ხინკალიც, მწვადიც, ბადრიჯანიც') + step('👟', 'ნაბიჯები', 'Apple Health-დან, iPhone-ის აპში') + step('📲', 'სთორიში გაზიარება', 'შენი შედეგი ერთი შეხებით')
const newsEn = (coach) => coach
  ? 'New this month: a program builder with weeks, supersets, drop sets and rest days; calendar and session packs; ready PockFit programs your trainees can start.'
  : 'New in PockFit: free ready programs with videos, a barcode scanner, Georgian dishes, steps from Apple Health (iPhone app) and one-tap sharing to your story.'
const newsRu = (coach) => coach
  ? 'Новое за месяц: конструктор программ с неделями, суперсетами, дроп-сетами и днями отдыха; календарь и пакеты занятий; готовые программы PockFit для твоих учеников.'
  : 'Новое в PockFit: бесплатные готовые программы с видео, сканер штрихкодов, грузинские блюда, шаги из Apple Health (приложение для iPhone) и публикация результата в сторис одним нажатием.'
const newsTitle = (t) => `<tr><td colspan="2" style="padding:14px 0 8px;font-size:16px;font-weight:800;color:#1E1633;">${t}</td></tr>`

export function monthlyReportEmail(kind, r, ru = false) {
  const first = firstName(r.full_name)
  const hi = first ? `${first}, ` : ''
  // 'first' = joined in December: the same numbers email, about their first days
  const isFirst = kind === 'first'
  if (isFirst) kind = 'active'
  const mKa = isFirst ? 'პირველი დღეები' : r.month_ka ?? 'ნოემბერი', mEn = isFirst ? 'first days' : r.month_en ?? 'November', mRu = r.month_ru ?? 'ноябрь'
  const ruTitle = isFirst ? 'Твои первые дни в цифрах' : `Твой ${mRu} в цифрах`
  const kg = (v) => Math.round(Number(v)).toLocaleString('en-US')
  const ch = (v) => `${Number(v) > 0 ? '+' : Number(v) < 0 ? '−' : '±'}${Math.abs(Number(v)).toFixed(1)}`
  const btn = (url) => ({ url, ka: 'PockFit-ის გახსნა', en: 'Open PockFit', ru: 'Открыть PockFit' })
  const off = { ka: OFF_KA, en: OFF_EN, ru: OFF_RU }

  if (kind === 'coach') {
    const t = tiles([[r.active_clients, 'აქტიური მოსწავლე'], [r.client_workouts, 'ვარჯიში მოსწავლეებმა'], [r.client_food_days, 'დღე კვებით'], [r.new_clients, 'ახალი მოსწავლე']])
    return {
      subject: `თქვენი ${mKa} PockFit-ში 📊 · Your ${mEn} in PockFit`,
      html: layout({
        titleKa: `თქვენი ${mKa} PockFit-ში 📊`, textKa: `${hi}აი, რა გააკეთეს თქვენმა მოსწავლეებმა ამ თვეში:` + t, rowsKa: newsTitle('რა არის ახალი') + newsKa(true),
        titleEn: `Your ${mEn} in PockFit`, textEn: `${hi}your trainees this month: ${r.active_clients} active, ${r.client_workouts} workouts done, ${r.client_food_days} days with food logged, ${r.new_clients} new. ${newsEn(true)}`, rowsEn: '',
        ...(ru ? { titleRu: `Твой ${mRu} в PockFit`, textRu: `${hi}твои ученики за месяц: активных ${r.active_clients}, тренировок ${r.client_workouts}, дней с едой ${r.client_food_days}, новых ${r.new_clients}. ${newsRu(true)}`, rowsRu: '' } : {}),
        button: btn('https://www.pockfit.ge/coach'),
      }),
    }
  }

  if (kind === 'active') {
    const list = [[`${r.active_days}`, 'აქტიური დღე'], [`${r.workouts}`, 'ვარჯიში']]
    if (Number(r.kg_lifted) > 0) list.push([`${kg(r.kg_lifted)} კგ`, 'სულ აწეული'])
    if (Number(r.meals) > 0) list.push([`${r.meals}`, 'ჩაწერილი კვება'])
    if (r.weight_change != null) list.push([`${ch(r.weight_change)} კგ`, 'წონის ცვლილება'])
    if (r.best_name) list.push([`${kg(r.best_kg)} კგ`, `რეკორდი: ${esc(r.best_name)}`])
    const en = [`${r.active_days} active days`, `${r.workouts} workouts`, ...(Number(r.kg_lifted) > 0 ? [`${kg(r.kg_lifted)} kg lifted`] : []), ...(Number(r.meals) > 0 ? [`${r.meals} meals logged`] : []), ...(r.weight_change != null ? [`weight ${ch(r.weight_change)} kg`] : [])].join(', ')
    const rus = [`активных дней: ${r.active_days}`, `тренировок: ${r.workouts}`, ...(Number(r.kg_lifted) > 0 ? [`поднято ${kg(r.kg_lifted)} кг`] : []), ...(Number(r.meals) > 0 ? [`записей еды: ${r.meals}`] : []), ...(r.weight_change != null ? [`вес ${ch(r.weight_change)} кг`] : [])].join(', ')
    return {
      subject: `შენი ${mKa} ციფრებში 📊 · Your ${mEn} in numbers`,
      html: layout({
        titleKa: `შენი ${mKa} ციფრებში 📊`, textKa: `${hi}აი, რა გააკეთე ${isFirst ? 'პირველ დღეებში' : 'ამ თვეში'}. ასე გააგრძელე 💪` + tiles(list), rowsKa: newsTitle('რა არის ახალი PockFit-ში') + newsKa(false) + offRow(off.ka),
        titleEn: `Your ${mEn} in numbers`, textEn: `${hi}${isFirst ? 'so far' : 'this month'}: ${en}. Keep it going! ${newsEn(false)}` + off.en, rowsEn: '',
        ...(ru ? { titleRu: ruTitle, textRu: `${hi}${isFirst ? 'с первого дня' : 'за месяц'}: ${rus}. Так держать! ${newsRu(false)}` + off.ru, rowsRu: '' } : {}),
        button: btn(APP_URL),
      }),
    }
  }

  // 'new': signed up, nothing logged yet
  return {
    subject: 'შენი უფასო გეგმა გელოდება 💪 · Your free plan is waiting',
    html: layout({
      titleKa: 'შენი უფასო გეგმა გელოდება 💪',
      textKa: `${hi}PockFit-ში ანგარიში უკვე გაქვს, მაგრამ ჯერ არ დაგიწყია. ამ თვეში ბევრი რამ დაემატა, და დაწყებას 1 წუთი სჭირდება:`,
      rowsKa: step(1, 'აირჩიე უფასო პროგრამა', 'მზა გეგმა ვიდეოებით') + step(2, 'ჩაწერე ერთი კვება', 'ან დაასკანერე შტრიხკოდი') + step(3, 'დაამატე შენი წონა', 'საწყისი წერტილი') + newsTitle('რა არის ახალი PockFit-ში') + newsKa(false) + offRow(off.ka),
      titleEn: 'Your free plan is waiting', textEn: `${hi}you have a PockFit account but haven't started yet. Starting takes 1 minute: pick a free program, log one meal, add your weight. ${newsEn(false)}` + off.en, rowsEn: '',
      ...(ru ? { titleRu: 'Твой бесплатный план ждёт', textRu: `${hi}у тебя есть аккаунт PockFit, но ты ещё не начал. Начать можно за 1 минуту: выбери бесплатную программу, запиши один приём пищи, добавь вес. ${newsRu(false)}` + off.ru, rowsRu: '' } : {}),
      button: btn(APP_URL),
    }),
  }
}

// the timer: up to 20 a minute while a monthly_report_runs row exists (142_monthly_report.sql)
export async function sendMonthlyReports(db) {
  const key = process.env.RESEND_API_KEY
  if (!key) return { monthly: 0 }
  const { data: rows, error } = await db.rpc('claim_monthly_reports')
  // before SQL 142 runs, or no run started: nothing to send
  if (error || !rows?.length) return { monthly: 0 }
  const ru = await russianOn(db)
  let sent = 0
  for (const [i, r] of rows.entries()) {
    if (i) await new Promise((ok) => setTimeout(ok, 600))
    try {
      const { data: u } = await db.auth.admin.getUserById(r.user_id)
      const to = u?.user?.email
      if (!to) continue
      const msg = monthlyReportEmail(r.kind, r, ru)
      if (await sendResend(key, to, msg.subject, msg.html)) sent++
    } catch { /* one failed email never stops the timer */ }
  }
  return { monthly: rows.length, monthlySent: sent }
}

// ---------- "one tap left": signed up but never confirmed the email (143_confirm_reminder.sql) ----------
// The button is a personal one-time login link (Supabase admin generateLink 'magiclink'): one tap confirms
// the email and logs them in on that phone (Giorgi, 2026-12-12). It lasts as long as Supabase → Auth → Email
// OTP expiration (set to 24 hours). Expired: logging in at /login sends a fresh code (Login.tsx).
const note = (t) => `<tr><td colspan="2" style="padding:10px 0 0;font-size:13px;line-height:1.5;color:#6B6280;">${t}</td></tr>`
export function confirmReminderEmail(fullName, url, ru = false) {
  const first = firstName(fullName)
  const hi = first ? `${first}, ` : ''
  return {
    subject: 'ერთი შეხება დარჩა ✉️ · One tap left',
    html: layout({
      titleKa: `${hi}ერთი შეხება დარჩა ✉️`,
      textKa: 'შენი PockFit-ის ანგარიში თითქმის მზადაა. დააჭირე ღილაკს: ელფოსტა დადასტურდება და PockFit-ში პირდაპირ შეხვალ. პაროლი არ დაგჭირდება.',
      rowsKa: note('ღილაკი მოქმედებს 24 საათი. ვადა გაუვიდა? უბრალოდ შედი pockfit.ge-ზე და ახალ კოდს გამოგიგზავნით.'),
      titleEn: `${hi}one tap left`,
      textEn: 'Your PockFit account is almost ready. Tap the button: your email is confirmed and you are logged in to PockFit right away. No password needed.',
      rowsEn: note('The button works for 24 hours. Expired? Just log in at pockfit.ge and we send you a new code.'),
      ...(ru ? { titleRu: `${hi}остался один шаг`, textRu: 'Твой аккаунт PockFit почти готов. Нажми кнопку: email подтвердится, и ты сразу войдёшь в PockFit. Пароль не нужен.', rowsRu: note('Кнопка действует 24 часа. Срок истёк? Просто войди на pockfit.ge, и мы пришлём новый код.') } : {}),
      button: { url: esc(url), ka: 'დადასტურება და შესვლა', en: 'Confirm and open PockFit', ru: 'Подтвердить и открыть' },
    }),
  }
}

export async function sendConfirmReminders(db) {
  const key = process.env.RESEND_API_KEY
  if (!key) return { confirmReminders: 0 }
  const { data: rows, error } = await db.rpc('claim_confirm_reminders')
  // before SQL 143 runs: nothing to send
  if (error || !rows?.length) return { confirmReminders: 0 }
  const ru = await russianOn(db)
  let sent = 0
  for (const [i, r] of rows.entries()) {
    if (i) await new Promise((ok) => setTimeout(ok, 600))
    try {
      const { data: u } = await db.auth.admin.getUserById(r.user_id)
      const to = u?.user?.email
      if (!to) continue
      // a personal one-time login link; using it also confirms the email
      const { data: link } = await db.auth.admin.generateLink({ type: 'magiclink', email: to, options: { redirectTo: 'https://www.pockfit.ge/login' } })
      const url = link?.properties?.action_link
      if (!url) continue
      const msg = confirmReminderEmail(r.full_name, url, ru)
      if (await sendResend(key, to, msg.subject, msg.html)) sent++
    } catch { /* one failed email never stops the timer */ }
  }
  return { confirmReminders: rows.length, confirmRemindersSent: sent }
}
