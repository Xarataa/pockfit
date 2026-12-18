import { supabase } from './supabase'
import { apiUrl } from './native'

// Program shop: check-ins with the author (134_program_checkins.sql, mock-up marketing/mockups/shop-checkins.png).
// One check-in = one conversation. The trainee starts it from Chat; the author answers from Inbox → Programs.

export type CheckinCard = {
  title: string
  author_name: string
  total: number
  used: number
  left: number
  open_id: string | null
  open_number: number | null
  latest_id: string | null
  last_body: string | null
  last_from_me: boolean | null
  last_at: string | null
  unread: number
}

export type CheckinThread = {
  id: string
  title: string
  author_name: string
  buyer_name: string
  number: number
  total: number
  left: number
  open: boolean
  closed_by: 'author' | 'auto' | 'no_answer' | null
  closed_at: string | null
  given_back: boolean
  am_author: boolean
  can_start: boolean
  msgs: { id: string; sender_id: string; body: string; created_at: string }[]
}

export type AuthorCheckin = {
  id: string
  buyer_name: string
  title: string
  number: number
  total: number
  open: boolean
  given_back: boolean
  last_at: string
  last_body: string | null
  last_from_me: boolean | null
  unread: number
}

export async function myCheckinCard(): Promise<CheckinCard | null> {
  const { data } = await supabase.rpc('my_checkin_card')
  return (data as CheckinCard | null) ?? null
}

export async function authorCheckins(): Promise<{ author: boolean; rows: AuthorCheckin[] }> {
  const { data } = await supabase.rpc('author_checkins')
  const d = data as { author: boolean; rows: AuthorCheckin[] } | null
  return { author: !!d?.author, rows: d?.rows ?? [] }
}

// after saving a message: ask the server to notify the other person's phone (fire and forget, api/push.js)
export async function notifyCheckin(messageId: string) {
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return
    await fetch(apiUrl('/api/push'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ checkin_message_id: messageId }),
      keepalive: true,
    })
  } catch { /* the message is saved; only the notification is missed */ }
}
