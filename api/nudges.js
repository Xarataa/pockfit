// Vercel serverless function: sends custom nudges (#7), water reminders (67), the monthly
// "rate your coach" reminder (69), the coach's trial-ending reminders (93) and the trainees' reminder and
// Monday summary emails (141) that are due.
// Called every minute by the Supabase timer (pg_cron job "send-nudges", SQL 34 + 35). claim_due_nudges()
// posts each due nudge in the client's chat and marks it sent for today, and claim_due_water() marks each
// water reminder sent, so calling this more often never sends anything twice. Then the phones get a
// notification.
import { timingSafeEqual } from 'node:crypto'
import { pushToUser, serverDb } from './_push.js'
import { chargeDueRenewals } from './_flitt.js'
import { sendBillingEmails, sendConfirmReminders, sendNewCoachAlerts, sendMonthlyReports, sendProgramReceipts, sendTraineeEmails, sendTrialEmail, sendWelcomeEmails } from './_email.js'

export default async function handler(req, res) {
  // only the Supabase timer may call this: it sends the secret from SQL 58, which also lives in
  // Vercel env NUDGES_SECRET. Without it, anyone could make the app check for due nudges.
  const secret = process.env.NUDGES_SECRET
  if (!secret) return res.status(503).json({ error: 'Nudges are not set up yet' })
  const got = Buffer.from(String(req.headers.authorization ?? ''))
  const want = Buffer.from(`Bearer ${secret}`)
  if (got.length !== want.length || !timingSafeEqual(got, want)) return res.status(401).json({ error: 'Not allowed' })

  const db = serverDb()
  if (!db) return res.status(503).json({ error: 'Notifications are not set up yet' })

  // automatic Flitt payments (100_flitt_payments.sql) run next to the reminders; a problem there never stops them
  const [nudges, water, reviews, billing, renewals] = await Promise.all([
    sendNudges(db), sendWater(db), sendReviewReminders(db), sendBillingReminders(db),
    chargeDueRenewals(db).catch((e) => ({ renewalError: String(e?.message ?? e) })),
  ])
  // emails after the charges, so a receipt for a payment made just now goes out in this same minute
  const emails = await sendBillingEmails(db).catch(() => ({ billingEmails: 0 }))
  // program shop receipts (131_shop_buy.sql)
  const receipts = await sendProgramReceipts(db).catch(() => ({ programReceipts: 0 }))
  // welcome email for newly approved coaches (110_coach_welcome_email.sql)
  const welcome = await sendWelcomeEmails(db).catch(() => ({ welcomeEmails: 0 }))
  if (nudges.error) return res.status(500).json({ error: nudges.error })
  // the admin's alert for each new coach waiting for approval (112_new_coach_alert.sql)
  const alerts = await sendNewCoachAlerts(db).catch(() => ({ coachAlerts: 0 }))
  // trainees: day-2 / day-5 reminders and the Monday summary (141_trainee_emails.sql)
  const tips = await sendTraineeEmails(db, pushToUser).catch(() => ({ traineeEmails: 0 }))
  // the one-off monthly report, only while a run is started (142_monthly_report.sql)
  const monthly = await sendMonthlyReports(db).catch(() => ({ monthly: 0 }))
  // "one step left" for accounts that never confirmed their email (143_confirm_reminder.sql)
  const confirm = await sendConfirmReminders(db).catch(() => ({ confirmReminders: 0 }))
  return res.status(200).json({ ...nudges, ...water, ...reviews, ...billing, ...renewals, ...emails, ...receipts, ...welcome, ...alerts, ...tips, ...monthly, ...confirm })
}

async function sendNudges(db) {
  const { data: rows, error } = await db.rpc('claim_due_nudges')
  if (error) return { error: error.message }
  if (!rows?.length) return { nudges: 0 }

  // coach names for the notification title, in one request
  const coachIds = [...new Set(rows.map((r) => r.from_coach))]
  const { data: coaches } = await db.from('profiles').select('id, full_name').in('id', coachIds)
  const nameOf = Object.fromEntries((coaches ?? []).map((c) => [c.id, c.full_name]))

  let sent = 0
  await Promise.all(
    rows.map(async (r) => {
      try {
        const results = await pushToUser(db, r.to_client, {
          title: nameOf[r.from_coach] || 'Your coach',
          body: String(r.msg_body).slice(0, 140),
          tag: `chat-${r.chat_id}`,
          url: '/client/chat',
        }, 6 * 60 * 60)
        sent += results.filter((x) => x.ok).length
      } catch { /* the nudge is in the chat anyway */ }
    }),
  )
  return { nudges: rows.length, sent }
}

// water reminders: the server doesn't know the phone's language, so the text is in both
async function sendWater(db) {
  const { data: rows, error } = await db.rpc('claim_due_water')
  // before SQL 67 runs the function doesn't exist: nudges still go out
  if (error || !rows?.length) return { water: 0 }
  let waterSent = 0
  await Promise.all(
    rows.map(async (r) => {
      try {
        const results = await pushToUser(db, r.to_client, {
          title: '💧 Time to drink water · დალიე წყალი',
          body: `${r.ml} ml · ${r.ml} მლ`,
          tag: 'water',
          url: '/client/nutrition',
        }, 60 * 60)
        waterSent += results.filter((x) => x.ok).length
      } catch { /* skip this phone; the next reminder comes later */ }
    }),
  )
  return { water: rows.length, waterSent }
}

// once a month, 18:00-20:00 Georgian time (claim_due_review_reminders, 69): "How is your coaching going?"
async function sendReviewReminders(db) {
  const { data: rows, error } = await db.rpc('claim_due_review_reminders')
  // before SQL 69 runs the function doesn't exist: the rest still goes out
  if (error || !rows?.length) return { reviews: 0 }
  let reviewsSent = 0
  await Promise.all(
    rows.map(async (r) => {
      const name = r.coach_name || 'your coach'
      try {
        const results = await pushToUser(db, r.to_client, {
          title: 'How is your coaching going? · როგორ მიდის ვარჯიში?',
          body: `Rate ${name} · შეაფასე ${name}`,
          tag: 'review',
          url: '/client/coach',
        }, 12 * 60 * 60)
        reviewsSent += results.filter((x) => x.ok).length
      } catch { /* next month */ }
    }),
  )
  return { reviews: rows.length, reviewsSent }
}

// the coach's free trial: 3 days left, 1 day left, ended (claim_due_billing_reminders, 93); 11:00-20:00
// Georgian time, each once per end date. Only coaches with the 'billing' switch on.
const BILLING_TEXT = {
  trial_3: { title: '3 days left in your free trial · საცდელში დარჩა 3 დღე', body: 'Choose a plan to keep going. · გასაგრძელებლად აირჩიე პაკეტი.' },
  trial_1: { title: 'Your free trial ends tomorrow · საცდელი ხვალ სრულდება', body: 'Choose a plan so nothing stops. · აირჩიე პაკეტი, რომ არაფერი შეჩერდეს.' },
  ended: { title: 'Your free trial has ended · საცდელი დასრულდა', body: 'Your clients and programs are safe. Choose a plan to open everything again. · შენი მოსწავლეები და პროგრამები დაცულია.' },
}
async function sendBillingReminders(db) {
  const { data: rows, error } = await db.rpc('claim_due_billing_reminders')
  // before SQL 93 runs the function doesn't exist: the rest still goes out
  if (error || !rows?.length) return { billing: 0 }
  let billingSent = 0
  let billingEmailed = 0
  await Promise.all(
    rows.map(async (r) => {
      const text = BILLING_TEXT[r.kind]
      if (!text) return
      // the same reminder by email, with a button to the website (also for coaches using the store app)
      if (await sendTrialEmail(db, r)) billingEmailed++
      try {
        // website/home-screen notifications only: the store app may not say "choose a plan"
        const results = await pushToUser(db, r.to_coach, { ...text, tag: `billing-${r.kind}`, url: '/coach/plans' }, 12 * 60 * 60, { webOnly: true })
        billingSent += results.filter((x) => x.ok).length
      } catch { /* the in-app banner still shows it */ }
    }),
  )
  return { billing: rows.length, billingSent, billingEmailed }
}
