// Shared by api/push.js (chat messages) and api/nudges.js (scheduled nudges). Files starting with _
// are not web addresses on Vercel. Secrets come from Vercel env, never from code.
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { pushToDevices } from './_native_push.js'

const VAPID_PUBLIC_KEY = 'BFl66nL32KkAoKT_9_kHco1MHkhqkxkvrZm2QMdqyEttNzSax7yH9Qj0jKDxg2SbAurMysDVQ5hNej4tSV6WuAc'
const APP_URL = 'https://www.pockfit.ge'

// database with the server key (skips access rules), or null when Vercel env is missing
export function serverDb() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY
  if (!url || !serviceKey || !vapidPrivate) return null
  webpush.setVapidDetails(APP_URL, VAPID_PUBLIC_KEY, vapidPrivate)
  return createClient(url, serviceKey, { auth: { persistSession: false } })
}

// only the real push services of the browsers (Chrome/Android/Opera/Samsung, Firefox, Edge, Safari/iPhone).
// A saved address anywhere else is skipped, so nobody can make our server call a website of their choice (SSRF).
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.apple\.com$/]
export function isPushHost(endpoint) {
  try {
    const u = new URL(endpoint)
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some((re) => re.test(u.hostname))
  } catch {
    return false
  }
}

// notify every phone of one person; phones that turned notifications off are forgotten.
// Website/home-screen phones (push_subscriptions) as before, plus the store app's phones (_native_push.js).
// webOnly: skip the store app's phones (trial/plan reminders: Apple and Google don't allow "choose a plan" there)
export async function pushToUser(db, userId, payload, ttl = 24 * 60 * 60, { webOnly = false } = {}) {
  const { data: subs, error } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId)
  if (error) throw new Error(error.message)
  const [web, app] = await Promise.all([pushToWeb(db, subs, payload, ttl), webOnly ? [] : pushToDevices(db, userId, payload, ttl).catch(() => [])])
  return [...web, ...app]
}

function pushToWeb(db, subs, payload, ttl) {
  return Promise.all(
    (subs ?? []).map(async (s) => {
      if (!isPushHost(s.endpoint)) return { host: 'not a push service', ok: false }
      const host = new URL(s.endpoint).host
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: ttl })
        return { host, ok: true }
      } catch (e) {
        if (e?.statusCode === 404 || e?.statusCode === 410) await db.from('push_subscriptions').delete().eq('id', s.id)
        return { host, ok: false, status: e?.statusCode, detail: String(e?.body || e?.message || '').slice(0, 160) }
      }
    }),
  )
}
