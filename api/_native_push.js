// Phone notifications for the App Store / Google Play app (111_device_tokens.sql), used by pushToUser in
// api/_push.js next to the website's notifications. iPhone → Apple (APNs), Android → Google (FCM).
// Each side is skipped until its keys are in Vercel env (never in code):
//   APNs: APNS_KEY (the .p8 file's text), APNS_KEY_ID, APNS_TEAM_ID; APNS_SANDBOX=1 only for Xcode test builds
//   FCM:  FCM_SERVICE_ACCOUNT (the Firebase service account .json file's text)
import { createSign, sign } from 'node:crypto'
import http2 from 'node:http2'

const BUNDLE_ID = 'ge.pockfit.app'
const b64url = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url')
const pem = (s) => String(s ?? '').replace(/\\n/g, '\n').trim()

// ---------- Apple ----------
let apnsJwt = { token: '', at: 0 }
function apnsToken() {
  const key = pem(process.env.APNS_KEY)
  const kid = process.env.APNS_KEY_ID
  const iss = process.env.APNS_TEAM_ID
  if (!key || !kid || !iss) return null
  const now = Math.floor(Date.now() / 1000)
  if (apnsJwt.token && now - apnsJwt.at < 50 * 60) return apnsJwt.token
  const head = b64url({ alg: 'ES256', kid })
  const body = b64url({ iss, iat: now })
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')
  apnsJwt = { token: `${head}.${body}.${sig}`, at: now }
  return apnsJwt.token
}

function apnsSend(session, jwt, token, payload, ttl) {
  return new Promise((resolve) => {
    const req = session.request({
      ':method': 'POST',
      ':path': `/3/device/${token}`,
      authorization: `bearer ${jwt}`,
      'apns-topic': BUNDLE_ID,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'apns-expiration': String(Math.floor(Date.now() / 1000) + ttl),
      ...(payload.tag ? { 'apns-collapse-id': String(payload.tag).slice(0, 64) } : {}),
    })
    let status = 0
    let text = ''
    req.setEncoding('utf8')
    req.on('response', (h) => { status = Number(h[':status']) })
    req.on('data', (c) => { text += c })
    req.on('end', () => {
      let reason = ''
      try { reason = JSON.parse(text).reason ?? '' } catch { /* empty body = sent */ }
      resolve({ status, reason })
    })
    req.on('error', (e) => resolve({ status: 0, reason: String(e?.message ?? e) }))
    req.setTimeout(10000, () => { req.close(); resolve({ status: 0, reason: 'timeout' }) })
    req.end(JSON.stringify({
      aps: { alert: { title: payload.title || 'PockFit', body: payload.body || '' }, sound: 'default', ...(payload.tag ? { 'thread-id': String(payload.tag) } : {}) },
      url: payload.url || '/',
    }))
  })
}

async function sendApple(db, rows, payload, ttl) {
  const jwt = apnsToken()
  if (!jwt || !rows.length) return []
  const host = process.env.APNS_SANDBOX === '1' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com'
  const session = http2.connect(host)
  session.on('error', () => { /* each request reports its own failure */ })
  try {
    return await Promise.all(rows.map(async (r) => {
      const { status, reason } = await apnsSend(session, jwt, r.token, payload, ttl)
      if (status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered') await db.from('device_tokens').delete().eq('id', r.id)
      return { host: 'apns', ok: status === 200, status, detail: reason }
    }))
  } finally {
    session.close()
  }
}

// ---------- Google ----------
let fcmAuth = { token: '', exp: 0, project: '' }
async function fcmAccess() {
  let acc
  try { acc = JSON.parse(process.env.FCM_SERVICE_ACCOUNT || '') } catch { return null }
  if (!acc?.client_email || !acc?.private_key || !acc?.project_id) return null
  const now = Math.floor(Date.now() / 1000)
  if (fcmAuth.token && fcmAuth.exp - now > 300) return fcmAuth
  const head = b64url({ alg: 'RS256', typ: 'JWT' })
  const body = b64url({ iss: acc.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })
  const signer = createSign('RSA-SHA256')
  signer.update(`${head}.${body}`)
  const assertion = `${head}.${body}.${signer.sign(pem(acc.private_key)).toString('base64url')}`
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok || !j.access_token) return null
  fcmAuth = { token: j.access_token, exp: now + Number(j.expires_in || 3600), project: acc.project_id }
  return fcmAuth
}

async function sendGoogle(db, rows, payload, ttl) {
  if (!rows.length) return []
  const auth = await fcmAccess()
  if (!auth) return []
  return Promise.all(rows.map(async (r) => {
    try {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${auth.project}/messages:send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${auth.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: {
            token: r.token,
            notification: { title: payload.title || 'PockFit', body: payload.body || '' },
            data: { url: String(payload.url || '/'), tag: String(payload.tag || '') },
            android: { ttl: `${ttl}s`, priority: 'high', notification: payload.tag ? { tag: String(payload.tag) } : {} },
          },
        }),
      })
      if (res.ok) return { host: 'fcm', ok: true }
      const j = await res.json().catch(() => ({}))
      const code = (j?.error?.details ?? []).map((d) => d?.errorCode).find(Boolean) ?? j?.error?.status ?? ''
      if (res.status === 404 || code === 'UNREGISTERED') await db.from('device_tokens').delete().eq('id', r.id)
      return { host: 'fcm', ok: false, status: res.status, detail: String(code).slice(0, 80) }
    } catch (e) {
      return { host: 'fcm', ok: false, detail: String(e?.message ?? e).slice(0, 80) }
    }
  }))
}

// every phone of one person that has the store app with notifications on
export async function pushToDevices(db, userId, payload, ttl) {
  const { data: rows, error } = await db.from('device_tokens').select('id, platform, token').eq('user_id', userId)
  if (error || !rows?.length) return [] // also before 111 runs: the website's notifications go on as before
  const [apple, google] = await Promise.all([
    sendApple(db, rows.filter((r) => r.platform === 'ios'), payload, ttl).catch(() => []),
    sendGoogle(db, rows.filter((r) => r.platform === 'android'), payload, ttl).catch(() => []),
  ])
  return [...apple, ...google]
}
