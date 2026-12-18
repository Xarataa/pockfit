import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { avatarUrl } from '../lib/supabase'
import { t } from '../lib/i18n'
import { shortWhen } from '../lib/date'
import { useFeature } from '../lib/features'
import { type MarketChat, myMarketChats } from '../lib/marketChat'
import { list } from '../styles'
import { Avatar } from '../ui'

// The list of chats from Find a coach: on the coach's Inbox (requests and chats with possible clients)
// and on the client's Find a coach page (their chats with coaches). Shows nothing while there are none.

const STATUS: Record<MarketChat['status'], string> = { pending: 'Request', accepted: 'Chat', declined: 'Declined', closed: 'Closed', started: 'Working together' }
const label = (r: MarketChat) => (r.status === 'started' && !r.together ? 'Ended' : STATUS[r.status])

// hideTogether: leave out chats that became a working coach-client pair (the coach's Inbox shows those under Clients)
export function MarketChatList({ base, title, hideTogether = false }: { base: '/coach/market' | '/client/market'; title: string; hideTogether?: boolean }) {
  const on = useFeature('marketplace')
  const [rows, setRows] = useState<MarketChat[] | null>(null)
  useEffect(() => {
    if (on) myMarketChats().then((all) => setRows(hideTogether ? all.filter((c) => !(c.status === 'started' && c.together)) : all))
  }, [on, hideTogether])
  if (!on || !rows || rows.length === 0) return null
  const waiting = rows.filter((r) => r.i_am_coach && r.status === 'pending').length
  return (
    <>
      {title && <p className="big mt-1 text-[18px]">{title}{waiting > 0 && <span className="ml-2 rounded-full bg-pri px-2 py-0.5 align-middle text-xs font-extrabold text-on-pri">{t('{n} new', { n: waiting })}</span>}</p>}
      <div className={list}>
        {rows.map((r) => {
          const done = r.status === 'declined' || r.status === 'closed' || (r.status === 'started' && !r.together)
          const preview = r.last_body ? `${r.last_from_me ? t('You:') + ' ' : ''}${r.last_body}` : ''
          return (
            <Link key={r.id} to={`${base}/${r.id}`} className={`flex w-full items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 ${done ? 'opacity-60' : ''}`}>
              <Avatar name={r.other_name || '?'} size={46} src={avatarUrl(r.other_avatar)} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className={`truncate ${r.unread ? 'font-extrabold' : 'font-bold'}`}>{r.other_name}</span>
                  <span className="flex-none text-xs text-mut">{shortWhen(r.last_at)}</span>
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span className={`truncate text-sm ${r.unread ? 'font-bold text-ink' : 'text-mut'}`}>{preview}</span>
                  {r.unread > 0 ? (
                    <span className="flex h-[22px] min-w-[22px] flex-none items-center justify-center rounded-full bg-pri px-1.5 text-xs font-extrabold text-on-pri">{r.unread}</span>
                  ) : (
                    <span className={`flex-none rounded-full px-2 py-0.5 text-[11px] font-extrabold ${r.status === 'pending' ? 'bg-warn-soft text-warn-ink' : r.status === 'accepted' || (r.status === 'started' && r.together) ? 'bg-ok-soft text-ok-ink' : 'bg-field text-mut'}`}>{t(label(r))}</span>
                  )}
                </span>
              </span>
            </Link>
          )
        })}
      </div>
    </>
  )
}

