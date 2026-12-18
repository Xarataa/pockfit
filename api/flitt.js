// Vercel serverless function for Flitt payments (100_flitt_payments.sql):
//   POST /api/flitt?do=checkout  { plan }   the coach's login token → the address of Flitt's payment page.
//                                           The server decides the amount (never the browser).
//   POST /api/flitt?do=card                 the coach's login token → Flitt's page to save a new card
//                                           (a 1 GEL check, given back at once)
//   POST /api/flitt?do=callback             Flitt tells us the result (checked by signature) → database
//   POST /api/flitt?do=back                 Flitt sends the coach back here after paying → Billing screen
//   POST /api/flitt?do=program { purchase } a trainee's pending program purchase (131_shop_buy.sql) → Flitt's page
//                                           (one-time, the price from the database; back → the program's page)
// Vercel env: SUPABASE_SERVICE_ROLE_KEY, FLITT_MERCHANT_ID, FLITT_SECRET_KEY.
import { createClient } from '@supabase/supabase-js'
import { APP_URL, applyAnswer, checkoutUrl, flittConfig, isProgramOrder, shopFlittConfig, signatureOk } from './_flitt.js'

function db() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null
}

function body(req) {
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body || '{}')
    } catch {
      return Object.fromEntries(new URLSearchParams(req.body))
    }
  }
  return req.body ?? {}
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  const cfg = flittConfig()
  const sb = db()
  if (!cfg || !sb) return res.status(503).json({ error: 'Payments are not set up yet' })
  const step = String(req.query.do ?? '')

  if (step === 'program') {
    const token = String(req.headers.authorization ?? '').replace(/^Bearer /, '')
    const { data: who } = token ? await sb.auth.getUser(token) : { data: null }
    const user = who?.user
    if (!user) return res.status(401).json({ error: 'Log in again' })
    const purchase = String(body(req).purchase ?? '')
    if (!/^[0-9a-f-]{36}$/.test(purchase)) return res.status(400).json({ error: 'Could not start the payment' })
    const { data, error } = await sb.rpc('program_order', { p_purchase: purchase, p_buyer: user.id })
    const o = data?.[0]
    if (error || !o) return res.status(400).json({ error: 'Could not start the payment' })
    const ans = await checkoutUrl(shopFlittConfig(), { orderId: o.order_id, amount: o.amount_tetri, desc: o.order_desc, email: user.email, saveCard: false })
    if (!ans?.checkout_url) return res.status(502).json({ error: ans?.error_message || 'Flitt did not answer. Try again.' })
    return res.status(200).json({ url: ans.checkout_url })
  }

  if (step === 'checkout' || step === 'card') {
    const token = String(req.headers.authorization ?? '').replace(/^Bearer /, '')
    const { data: who } = token ? await sb.auth.getUser(token) : { data: null }
    const user = who?.user
    if (!user) return res.status(401).json({ error: 'Log in again' })
    const b = body(req)
    const plan = b.plan === 'yearly' ? 'yearly' : 'monthly'
    // a higher level the coach chose (106_choose_level.sql); the database never goes below what the clients need
    const level = [1, 2, 3, 4].includes(Number(b.level)) ? Number(b.level) : null
    const { data, error } = step === 'card'
      ? await sb.rpc('begin_card_change', { coach: user.id })
      : await sb.rpc('begin_payment', { coach: user.id, p_plan: plan, p_level: level })
    if (error) return res.status(400).json({ error: error.message })
    const o = data?.[0]
    if (!o) return res.status(400).json({ error: 'Could not start the payment' })
    const ans = await checkoutUrl(cfg, { orderId: o.order_id, amount: o.amount_tetri, desc: o.order_desc, email: user.email, verify: step === 'card' })
    if (!ans?.checkout_url) return res.status(502).json({ error: ans?.error_message || 'Flitt did not answer. Try again.' })
    return res.status(200).json({ url: ans.checkout_url })
  }

  if (step === 'callback' || step === 'back') {
    const a = body(req)
    // program orders are signed with the shop merchant's key, coach plans with the first one
    const ok = a?.order_id && signatureOk(isProgramOrder(a.order_id) ? shopFlittConfig().secret : cfg.secret, a)
    let result = 'bad signature'
    if (ok) {
      try {
        result = await applyAnswer(sb, a)
      } catch (e) {
        if (step === 'callback') return res.status(500).json({ error: String(e?.message ?? e) }) // Flitt tries again
      }
    }
    if (step === 'callback') return res.status(ok ? 200 : 400).json({ result })
    // a program order: back to that program's page (it shows "Paid · when do we start?" or the failure)
    if (isProgramOrder(a?.order_id)) {
      const ok2 = ok && (result === 'paid' || result === 'already applied')
      const { data: pr } = await sb.from('program_purchases').select('shop_id').eq('flitt_order', String(a.order_id)).maybeSingle()
      res.setHeader('Location', pr?.shop_id ? `${APP_URL}/client/programs/${pr.shop_id}?paid=${ok2 ? '1' : '0'}` : `${APP_URL}/client/programs`)
      return res.status(303).end()
    }
    // back to the app: the Billing screen shows the result (the callback also updates it)
    const paid = ok && (result === 'paid' || result === 'already applied' || result === 'card saved')
    res.setHeader('Location', `${APP_URL}/coach/settings/billing?paid=${paid ? '1' : '0'}`)
    return res.status(303).end()
  }

  return res.status(404).json({ error: 'Unknown step' })
}
