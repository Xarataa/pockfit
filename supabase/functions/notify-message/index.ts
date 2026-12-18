// Supabase Edge Function: notify-message
// Sends "you have a message" email via Resend, max 1 per chat per hour.
// Deploy steps are in supabase/functions/notify-message/README.md
// Env: RESEND_API_KEY (supabase secret, never in code), APP_URL

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// names come from users, so make them safe to put inside email HTML
const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

serve(async () => {
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const resendKey = Deno.env.get('RESEND_API_KEY')!
    const appUrl = Deno.env.get('APP_URL') ?? 'http://localhost:5173'
    const db = createClient(url, key)

    // find unread messages older than 5 min (notify_log stops repeat mails)
    const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString()
    const { data: msgs } = await db.from('messages').select('id,client_row_id,sender_id,created_at').is('read_at', null).lt('created_at', fiveMinAgo).order('created_at', { ascending: false }).limit(200)
    if (!msgs || msgs.length === 0) return new Response('no unread', { status: 200 })

    // group by chat + sender, so coach and client each get their own mail
    const groups: Record<string, typeof msgs> = {}
    for (const m of msgs) {
      const k = `${m.client_row_id}|${m.sender_id}`
      groups[k] = groups[k] ?? []
      groups[k].push(m)
    }

    const hourAgo = Date.now() - 60 * 60 * 1000
    let sent = 0
    for (const arr of Object.values(groups)) {
      const chatId = arr[0].client_row_id
      const { data: chat } = await db.from('clients').select('id,display_name,coach_id,client_id').eq('id', chatId).single()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const c = chat as any
      if (!c) continue
      const senderId = arr[0].sender_id
      const isCoachSender = senderId === c.coach_id
      const toUserId = isCoachSender ? c.client_id : c.coach_id
      if (!toUserId) continue
      // max 1 mail per chat per hour, and only for messages newer than the last mail
      const { data: log } = await db.from('notify_log').select('last_sent_at').eq('client_row_id', chatId).eq('recipient_id', toUserId).maybeSingle()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const lastSent = log ? new Date((log as any).last_sent_at).getTime() : 0
      if (lastSent > hourAgo) continue
      if (!arr.some((m) => new Date(m.created_at).getTime() > lastSent)) continue
      // get email via auth admin
      const { data: user } = await db.auth.admin.getUserById(toUserId)
      const email = user.user?.email
      if (!email) continue
      const senderName = isCoachSender ? 'Your coach' : c.display_name
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'Coach app <noreply@your-domain.com>',
          to: email,
          subject: `${senderName} sent you a message`,
          html: `<p>${escapeHtml(senderName)} sent you a message.</p><a href="${escapeHtml(appUrl)}">Open app</a>`,
        }),
      })
      if (!res.ok) continue // not logged, so next run tries again
      await db.from('notify_log').upsert({ client_row_id: chatId, recipient_id: toUserId, last_sent_at: new Date().toISOString() })
      sent++
    }
    return new Response(`sent ${sent}`, { status: 200 })
  } catch (e) {
    return new Response(String(e), { status: 500 })
  }
})
