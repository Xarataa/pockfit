// Flitt (TBC) payments, shared by api/flitt.js and api/nudges.js (100_flitt_payments.sql). Files starting
// with _ are not web addresses on Vercel. Secrets come from Vercel env, never from code:
//   FLITT_MERCHANT_ID, FLITT_SECRET_KEY   (test: 1549901 / test, from docs.flitt.com/api/testing)
//   FLITT_SHOP_MERCHANT_ID, FLITT_SHOP_SECRET_KEY   program shop (one-time payments), Flitt's second merchant
//   (2026-12-04). Until they are set, programs use the first merchant.
import { createHash, timingSafeEqual } from 'node:crypto'

export const APP_URL = 'https://www.pockfit.ge'
const API = 'https://pay.flitt.com/api'

export function flittConfig() {
  const merchant = process.env.FLITT_MERCHANT_ID
  const secret = process.env.FLITT_SECRET_KEY
  if (!merchant || !secret) return null
  return { merchant: Number(merchant), secret }
}

// the program shop's own merchant (Flitt made a second one for one-time payments); falls back to the first
export function shopFlittConfig() {
  const merchant = process.env.FLITT_SHOP_MERCHANT_ID
  const secret = process.env.FLITT_SHOP_SECRET_KEY
  if (!merchant || !secret) return flittConfig()
  return { merchant: Number(merchant), secret }
}

// program shop orders (131_shop_buy.sql) start with pp_
export const isProgramOrder = (orderId) => String(orderId ?? '').startsWith('pp_')

// Flitt's signature: sha1 of the secret and every non-empty value, sorted by name, joined with "|"
// (docs.flitt.com/api/building-signature). "signature" and "response_signature_string" are left out.
export function sign(secret, params) {
  const values = Object.keys(params)
    .filter((k) => k !== 'signature' && k !== 'response_signature_string')
    .sort()
    .map((k) => params[k])
    .filter((v) => v !== undefined && v !== null && v !== '')
    .map((v) => String(v))
  return createHash('sha1').update([secret, ...values].join('|'), 'utf8').digest('hex')
}

// is this answer really from Flitt? (a fake "approved" would otherwise give free months)
export function signatureOk(secret, params) {
  const got = Buffer.from(String(params?.signature ?? ''))
  const want = Buffer.from(sign(secret, params ?? {}))
  return got.length === want.length && timingSafeEqual(got, want)
}

async function post(path, request) {
  const r = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ request }),
  })
  const data = await r.json().catch(() => null)
  return data?.response ?? null
}

// the hosted payment page for a first payment; it also saves the card for the automatic payments
// verify = a card change: Flitt holds the small amount and gives it back at once (verification)
// saveCard false = a one-time payment (program shop, 131): no card is kept
export async function checkoutUrl(cfg, { orderId, amount, desc, email, verify = false, saveCard = true }) {
  const request = {
    version: '1.0.1',
    merchant_id: cfg.merchant,
    order_id: orderId,
    order_desc: desc,
    amount,
    currency: 'GEL',
    ...(saveCard ? { required_rectoken: 'Y' } : {}),
    ...(verify ? { verification: 'Y' } : {}),
    lifetime: 3600,
    lang: 'ka',
    response_url: `${APP_URL}/api/flitt?do=back`,
    server_callback_url: `${APP_URL}/api/flitt?do=callback`,
    ...(email ? { sender_email: email } : {}),
  }
  request.signature = sign(cfg.secret, request)
  return post('/checkout/url', request)
}

// an automatic payment with the saved card (merchant-initiated, no page, answer comes back at once)
export async function chargeSavedCard(cfg, { orderId, amount, desc, rectoken }) {
  const request = {
    version: '1.0.1',
    merchant_id: cfg.merchant,
    order_id: orderId,
    order_desc: desc,
    amount,
    currency: 'GEL',
    rectoken,
    server_callback_url: `${APP_URL}/api/flitt?do=callback`,
  }
  request.signature = sign(cfg.secret, request)
  return post('/recurring', request)
}

// hand Flitt's answer to the database (checked first by the caller)
export async function applyAnswer(db, a) {
  if (isProgramOrder(a.order_id)) {
    const { data, error } = await db.rpc('apply_program_payment', {
      p_order: String(a.order_id),
      p_status: String(a.order_status ?? ''),
      p_amount: a.amount == null || a.amount === '' ? null : Number(a.amount),
      p_payment_id: a.payment_id == null ? null : String(a.payment_id),
    })
    if (error) throw new Error(error.message)
    return data
  }
  const { data, error } = await db.rpc('apply_payment', {
    p_order: String(a.order_id ?? ''),
    p_status: String(a.order_status ?? ''),
    p_amount: a.amount == null || a.amount === '' ? null : Number(a.amount),
    p_payment_id: a.payment_id == null ? null : String(a.payment_id),
    p_rectoken: a.rectoken ? String(a.rectoken) : null,
    p_masked_card: a.masked_card ? String(a.masked_card) : null,
    p_card_type: a.card_type ? String(a.card_type) : null,
  })
  if (error) throw new Error(error.message)
  return data
}

// every minute from api/nudges.js: charge the saved cards whose paid time is ending
export async function chargeDueRenewals(db) {
  const cfg = flittConfig()
  if (!cfg) return { renewals: 0 }
  const { data: rows, error } = await db.rpc('claim_due_renewals')
  if (error) return { renewals: 0, renewalError: error.message }
  let paid = 0
  for (const r of rows ?? []) {
    try {
      const ans = await chargeSavedCard(cfg, { orderId: r.order_id, amount: r.amount_tetri, desc: r.order_desc, rectoken: r.rectoken })
      if (ans && ans.order_id && signatureOk(cfg.secret, ans)) {
        if ((await applyAnswer(db, ans)) === 'paid') paid++
      } else {
        // no clear answer: count it as a failed try (one more try tomorrow, 7 days in all)
        await applyAnswer(db, { order_id: r.order_id, order_status: 'failed' })
      }
    } catch {
      await applyAnswer(db, { order_id: r.order_id, order_status: 'failed' }).catch(() => {})
    }
  }
  return { renewals: rows?.length ?? 0, renewalsPaid: paid }
}
