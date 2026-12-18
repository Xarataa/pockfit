import { supabase } from './supabase'
import { apiUrl } from './native'

// Chats from Find a coach (Update 3 part 3, 74_market_requests.sql): a client's message request to a coach,
// then the chat before they start working together.
export type MarketChat = {
  id: string
  other_id: string
  other_name: string
  other_avatar: string | null
  i_am_coach: boolean
  status: 'pending' | 'accepted' | 'declined' | 'closed' | 'started'
  last_body: string | null
  last_from_me: boolean | null
  last_at: string
  unread: number
  phone: string | null
  // part 4 (75): who asked to start working together (null = nobody yet); the coach's new client row
  start_by_me: boolean | null
  client_row_id: string | null
  // 78: the coaching that started from this chat is still on (active / paused)
  together: boolean
}

export async function myMarketChats(): Promise<MarketChat[]> {
  const { data } = await supabase.rpc('my_market_chats')
  return (data as MarketChat[] | null) ?? []
}

// after saving a message: ask the server to notify the other person's phone (fire and forget, api/push.js)
export async function notifyMarket(messageId: string) {
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return
    await fetch(apiUrl('/api/push'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ market_message_id: messageId }),
      keepalive: true,
    })
  } catch { /* the message is saved; only the notification is missed */ }
}
