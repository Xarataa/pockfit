// Vercel serverless function: invite the waitlist (107_waitlist_invites.sql).
//   POST /api/invite?do=send     { ids?: number[] }  the ADMIN's login token → personal invite emails
//   POST /api/invite?do=preview                      the admin's login token → the email for one example person
// Each email is made from that person's own row: their name, their language, their own secret link.
// Sent only while billing is On for everyone (so the 14-day trial and the 20% start at sign-up).
// Vercel env: SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY.
import { createClient } from '@supabase/supabase-js'
import { FROM, esc, layout } from './_email.js'

const APP_URL = 'https://www.pockfit.ge'

function db() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null
}

export function inviteEmail({ full_name, token }) {
  // only letters (Georgian, Latin…), apostrophe or hyphen, at most 30: a name typed on the waitlist can't put
  // links or other text into an email sent from PockFit (security review 2026-11-19)
  const word = String(full_name ?? '').trim().split(/\s+/)[0] || ''
  const plain = /^[\p{L}'-]{1,30}$/u.test(word) ? word : ''
  const first = esc(plain)
  const url = `${APP_URL}/signup?invite=${encodeURIComponent(token)}`
  const perks = (a, b, c) => `<tr><td style="padding:12px;background:#FBF1EC;border-radius:14px;font-size:14px;line-height:1.9;color:#1E1633;">${a}<br>${b}<br>${c}</td></tr>`
  return {
    subject: `${plain ? `${plain}, ` : ''}PockFit მზადაა! · PockFit is ready | 20% სამუდამოდ`,
    html: layout({
      titleKa: `${first ? `${first}, ` : ''}PockFit მზადაა! 🎉`,
      textKa: 'მადლობა, რომ მოლოდინის სიაში ჩაეწერე. როგორც პირველ მწვრთნელებს, გთავაზობთ:',
      rowsKa: perks('✅ <b>მყისიერი დადასტურება</b>, ლოდინის გარეშე', '🎁 <b>14 დღე უფასოდ</b>, ბარათის გარეშე', '💜 <b>20% ფასდაკლება სამუდამოდ</b>, სანამ გამოწერა გაქვს'),
      titleEn: `${first ? `${first}, ` : ''}PockFit is ready!`,
      textEn: 'Thanks for joining the waitlist. As one of our first coaches you get instant approval, 14 days free (no card) and 20% off for life while you keep your plan. The button works only with the email this message was sent to, for 30 days.',
      rowsEn: '',
      button: { url, ka: 'ანგარიშის შექმნა', en: 'Create account' },
    }),
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  const sb = db()
  const key = process.env.RESEND_API_KEY
  if (!sb || !key) return res.status(503).json({ error: 'Email is not set up yet' })

  // only an admin (the admins table, which the app itself can't read)
  const token = String(req.headers.authorization ?? '').replace(/^Bearer /, '')
  const { data: who } = token ? await sb.auth.getUser(token) : { data: null }
  const uid = who?.user?.id
  if (!uid) return res.status(401).json({ error: 'Log in again' })
  const { data: adm } = await sb.from('admins').select('user_id').eq('user_id', uid).maybeSingle()
  if (!adm) return res.status(403).json({ error: 'Admins only.' })

  if (String(req.query.do ?? '') === 'preview') {
    return res.status(200).json(inviteEmail({ full_name: 'ნინო ბერიძე', token: 'example' }))
  }

  const { data: feat } = await sb.from('features').select('mode').eq('key', 'billing').maybeSingle()
  if (feat?.mode !== 'on') return res.status(409).json({ error: 'Turn billing On for everyone first (Admin → Updates), then send the invites.' })

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {}
  const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 500) : null
  const { data: rows, error } = await sb.rpc('create_waitlist_invites', { p_ids: ids && ids.length ? ids : null })
  if (error) return res.status(400).json({ error: error.message })

  let sent = 0
  for (const r of rows ?? []) {
    const { subject, html } = inviteEmail(r)
    try {
      const out = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: FROM, to: [r.email], subject, html }),
      })
      if (out.ok) sent++
    } catch { /* counted as not sent; "send again" retries */ }
  }
  return res.status(200).json({ invited: rows?.length ?? 0, sent })
}
