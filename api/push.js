// Vercel serverless function: phone notification for a new chat message (#6).
// The app calls POST /api/push { message_id } with the sender's login token right after saving a message,
// or { market_message_id } for a chat from Find a coach (74_market_requests.sql),
// or { checkin_message_id } for a check-in with a shop program's author (134_program_checkins.sql).
// We check the caller really sent that message (and recently), then notify every phone of the other person.
// Vercel env (Settings → Environment Variables, never in code): SUPABASE_SERVICE_ROLE_KEY, VAPID_PRIVATE_KEY.
import { pushToUser, serverDb } from './_push.js'
import { cors } from './_cors.js'

export default async function handler(req, res) {
  if (cors(req, res)) return
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  const db = serverDb()
  if (!db) return res.status(503).json({ error: 'Notifications are not set up yet' })

  const token = String(req.headers.authorization ?? '').replace(/^Bearer /, '')
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {}
  const messageId = String(body.message_id ?? '')
  const marketId = String(body.market_message_id ?? '')
  const checkinId = String(body.checkin_message_id ?? '')
  const uuid = /^[0-9a-f-]{36}$/i
  if (!token || (!uuid.test(messageId) && !uuid.test(marketId) && !uuid.test(checkinId))) return res.status(400).json({ error: 'Bad request' })

  const { data: who } = await db.auth.getUser(token)
  const me = who?.user?.id
  if (!me) return res.status(401).json({ error: 'Log in again' })

  if (marketId) return marketPush(db, me, marketId, res)
  if (checkinId) return checkinPush(db, me, checkinId, res)

  // only the sender, and only for a fresh message (stops replays and spam of old messages)
  const { data: msg } = await db.from('messages').select('id, client_row_id, sender_id, body, created_at').eq('id', messageId).maybeSingle()
  if (!msg || msg.sender_id !== me) return res.status(403).json({ error: 'Not your message' })
  if (Date.now() - new Date(msg.created_at).getTime() > 5 * 60 * 1000) return res.status(200).json({ sent: 0 })

  const { data: chat } = await db.from('clients').select('id, display_name, coach_id, client_id').eq('id', msg.client_row_id).maybeSingle()
  if (!chat) return res.status(200).json({ sent: 0 })
  const fromCoach = me === chat.coach_id
  const to = fromCoach ? chat.client_id : chat.coach_id
  if (!to) return res.status(200).json({ sent: 0 })

  // the client sees their coach's name; the coach sees the client's name
  let title = chat.display_name || 'Client'
  if (fromCoach) {
    const { data: coach } = await db.from('profiles').select('full_name').eq('id', chat.coach_id).maybeSingle()
    title = coach?.full_name || 'Your coach'
  }
  const results = await pushToUser(db, to, {
    title,
    body: String(msg.body).slice(0, 140),
    tag: `chat-${chat.id}`,
    url: fromCoach ? '/client/chat' : `/coach/inbox?c=${chat.id}`,
  })
  return res.status(200).json({ sent: results.filter((r) => r.ok).length })
}

// a message (or a new request) in a chat from Find a coach: notify the other person
async function marketPush(db, me, id, res) {
  const { data: msg } = await db.from('market_messages').select('id, request_id, sender_id, body, created_at').eq('id', id).maybeSingle()
  if (!msg || msg.sender_id !== me) return res.status(403).json({ error: 'Not your message' })
  if (Date.now() - new Date(msg.created_at).getTime() > 5 * 60 * 1000) return res.status(200).json({ sent: 0 })
  const { data: chat } = await db.from('market_requests').select('id, client_id, coach_id, status').eq('id', msg.request_id).maybeSingle()
  if (!chat) return res.status(200).json({ sent: 0 })
  const fromCoach = me === chat.coach_id
  const to = fromCoach ? chat.client_id : chat.coach_id
  const { data: sender } = await db.from('profiles').select('full_name').eq('id', me).maybeSingle()
  const name = sender?.full_name || (fromCoach ? 'Coach' : 'Client')
  // the server doesn't know the phone's language: a new request says so in both
  const title = chat.status === 'pending' && !fromCoach ? `New message request · ახალი მოთხოვნა: ${name}` : name
  const results = await pushToUser(db, to, {
    title,
    body: String(msg.body).slice(0, 140),
    tag: `market-${chat.id}`,
    url: fromCoach ? `/client/market/${chat.id}` : `/coach/market/${chat.id}`,
  })
  return res.status(200).json({ sent: results.filter((r) => r.ok).length })
}

// a message in a check-in with a shop program's author: notify the other person
async function checkinPush(db, me, id, res) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'Bad request' })
  const { data: msg } = await db.from('program_checkin_messages').select('id, checkin_id, sender_id, body, created_at').eq('id', id).maybeSingle()
  if (!msg || msg.sender_id !== me) return res.status(403).json({ error: 'Not your message' })
  if (Date.now() - new Date(msg.created_at).getTime() > 5 * 60 * 1000) return res.status(200).json({ sent: 0 })
  const { data: chk } = await db.from('program_checkins').select('id, buyer_id, author_id, purchase_id').eq('id', msg.checkin_id).maybeSingle()
  if (!chk) return res.status(200).json({ sent: 0 })
  const fromAuthor = me === chk.author_id
  const to = fromAuthor ? chk.buyer_id : chk.author_id
  const { data: buy } = await db.from('program_purchases').select('shop_id').eq('id', chk.purchase_id).maybeSingle()
  const { data: shop } = buy ? await db.from('shop_programs').select('title, author_name').eq('id', buy.shop_id).maybeSingle() : { data: null }
  let title = shop?.author_name || 'PockFit'
  if (!fromAuthor) {
    const { data: p } = await db.from('profiles').select('full_name').eq('id', me).maybeSingle()
    const parts = String(p?.full_name || '').trim().split(/\s+/)
    const name = parts[0] ? parts[0] + (parts[1] ? ` ${parts[1][0]}.` : '') : 'Trainee'
    title = shop?.title ? `${name} · ${shop.title}` : name
  }
  const results = await pushToUser(db, to, {
    title,
    body: String(msg.body).slice(0, 140),
    tag: `checkin-${chk.id}`,
    url: fromAuthor ? `/client/checkin/${chk.id}` : `/coach/checkin/${chk.id}`,
  })
  return res.status(200).json({ sent: results.filter((r) => r.ok).length })
}
