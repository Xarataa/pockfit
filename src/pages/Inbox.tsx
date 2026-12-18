import { useEffect, useRef, useState } from 'react'
import { useKept } from '../lib/kept'
import { Link, useSearchParams } from 'react-router-dom'
import { shortWhen } from '../lib/date'
import { avatarUrl, currentUser, supabase } from '../lib/supabase'
import { notifyMessage } from '../lib/push'
import { card, list } from '../styles'
import { Avatar, ChatComposer, ChatThread, Icon, Screen, TopTabs, TopTitle } from '../ui'
import { useFeature } from '../lib/features'
import { myMarketChats } from '../lib/marketChat'
import { MarketChatList } from './MarketChats'
import { t } from '../lib/i18n'
import { useClientAvatars } from '../lib/coach'
import { type AuthorCheckin, authorCheckins } from '../lib/checkins'

type ClientRow = { id: string; display_name: string; status: string }
type Msg = { id: string; client_row_id: string; sender_id: string; body: string; created_at: string; read_at: string | null }

export default function Inbox() {
  const [clients, setClients] = useKept<ClientRow[]>('Inbox.clients', [])
  // ?c=<client> opens that chat (from a notification or the client page's Message button)
  const [params] = useSearchParams()
  const [sel, setSel] = useState<string | null>(params.get('c'))
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [lastMap, setLastMap] = useKept<Record<string, Msg>>('Inbox.lastMap', {})
  const [unreadMap, setUnreadMap] = useKept<Record<string, number>>('Inbox.unreadMap', {})
  const [text, setText] = useState('')
  const [uid, setUid] = useKept<string | null>('Inbox.uid', null)
  const [info, setInfo] = useState('')
  const clientPhotos = useClientAvatars()
  // three tabs (Giorgi, 2026-11-10): current clients, people from Find a coach who aren't clients yet, ended clients
  const [tab, setTab] = useKept<'clients' | 'find' | 'ended' | 'programs'>('Inbox.tab', params.get('tab') === 'programs' ? 'programs' : 'clients')
  // program shop (134): check-ins from trainees of programs I wrote; the tab shows only for authors
  const [ck, setCk] = useKept<{ author: boolean; rows: AuthorCheckin[] }>('Inbox.checkins', { author: false, rows: [] })
  useEffect(() => {
    authorCheckins().then(setCk)
  }, [setCk])
  useEffect(() => {
    if (params.get('tab') === 'programs') setTab('programs')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])
  const marketOn = useFeature('marketplace')
  const [market, setMarket] = useState({ chats: 0 })
  useEffect(() => {
    if (!marketOn) return
    myMarketChats().then((all) => {
      // chats that became clients live in the Clients tab; the rest are leads
      const leads = all.filter((c) => c.i_am_coach && !(c.status === 'started' && c.together))
      setMarket({ chats: leads.length })
    })
  }, [marketOn])
  // automations card shows the real settings (defaults match automation_settings)
  const [auto, setAuto] = useKept('Inbox.auto', { welcome: true, nudge: true, days: 5 })
  // the live-message listener is set up once, so it reads these through refs
  const selRef = useRef<string | null>(null)
  const uidRef = useRef<string | null>(null)
  const clientIds = useRef(new Set<string>())
  selRef.current = sel

  // read marks go through mark_read() in the database (see 15_messages_assignments_roles.sql)
  const markRead = async (clientId: string) => {
    setUnreadMap((p) => ({ ...p, [clientId]: 0 }))
    await supabase.rpc('mark_read', { chat: clientId })
  }

  // whole list in 4 queries at the same time, however many clients
  const loadList = async () => {
    const u = { user: await currentUser() }
    const me = u.user?.id ?? null
    setUid(me)
    uidRef.current = me
    if (!me) return
    // all at the same time (each request takes ~0.4 s from Georgia; it used to be 4 one after another).
    // Messages come with their chat's coach, so they don't need the client list first.
    const [{ data: st }, { data: c }, { data: recent }, { data: unreadRows }] = await Promise.all([
      supabase.from('automation_settings').select('welcome_on,reminder_on,inactive_days').eq('coach_id', me).maybeSingle(),
      supabase.from('clients').select('id,display_name,status').eq('coach_id', me).order('created_at', { ascending: false }),
      // last message per chat: newest messages first, keep the first one seen per chat
      supabase.from('messages').select('*, clients!inner(coach_id)').eq('clients.coach_id', me).order('created_at', { ascending: false }).limit(500),
      // unread per chat: only messages to me that nobody opened
      supabase.from('messages').select('client_row_id, clients!inner(coach_id)').eq('clients.coach_id', me).neq('sender_id', me).is('read_at', null),
    ])
    const s = st as { welcome_on: boolean; reminder_on: boolean; inactive_days: number } | null
    if (s) setAuto({ welcome: s.welcome_on, nudge: s.reminder_on, days: s.inactive_days })
    const list = ((c as ClientRow[]) ?? [])
    setClients(list)
    clientIds.current = new Set(list.map((x) => x.id))
    if (list.length === 0) return
    const last: Record<string, Msg> = {}
    for (const m of ((recent as Msg[]) ?? [])) if (!last[m.client_row_id]) last[m.client_row_id] = m
    const unread: Record<string, number> = {}
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const r of ((unreadRows as any[]) ?? [])) unread[r.client_row_id] = (unread[r.client_row_id] ?? 0) + 1
    setLastMap(last)
    setUnreadMap(unread)
  }

  const loadThread = async (clientId: string) => {
    const { data: m } = await supabase.from('messages').select('*').eq('client_row_id', clientId).order('created_at', { ascending: true }).limit(200)
    setMsgs(((m as Msg[]) ?? []))
    await markRead(clientId)
  }

  useEffect(() => {
    loadList()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // live messages for my clients' chats only (server filters; it accepts up to 100 ids)
  const idsKey = clients.map((c) => c.id).join(',')
  useEffect(() => {
    if (!idsKey) return
    const ids = idsKey.split(',')
    const filter = ids.length <= 100 ? `client_row_id=in.(${idsKey})` : undefined
    // new message: update only that chat, no full reload
    const ch = supabase.channel(`coach-inbox-${uidRef.current}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter }, (p) => {
      const row = p.new as Msg
      if (!clientIds.current.has(row.client_row_id)) return
      const me = uidRef.current
      setLastMap((prev) => ({ ...prev, [row.client_row_id]: row }))
      if (row.client_row_id === selRef.current) {
        // open chat: show it (skip if send() already added it) and mark read
        setMsgs((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]))
        if (me && row.sender_id !== me) markRead(row.client_row_id)
      } else if (row.sender_id !== me) {
        setUnreadMap((prev) => ({ ...prev, [row.client_row_id]: (prev[row.client_row_id] ?? 0) + 1 }))
      }
    }).subscribe()
    return () => { supabase.removeChannel(ch) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey])

  useEffect(() => {
    if (sel) loadThread(sel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sel || !uid) return
    const body = text.trim().slice(0, 2000)
    if (!body) return
    setText('')
    const { data, error } = await supabase.from('messages').insert({ client_row_id: sel, sender_id: uid, body }).select().single()
    if (error) {
      setText(body)
      return setInfo(t('Send failed. Tap again.'))
    }
    if (data) {
      const row = data as Msg
      notifyMessage(row.id)
      // skip if the live listener already added it
      setMsgs((p) => (p.some((m) => m.id === row.id) ? p : [...p, row]))
      setLastMap((p) => ({ ...p, [row.client_row_id]: row }))
    }
  }

  const selClient = clients.find((c) => c.id === sel)

  // one conversation, full screen
  if (sel && selClient) {
    return (
      <Screen
        top={
          <div className="flex items-center gap-3">
            <button type="button" aria-label={t('Back to inbox')} onClick={() => { setSel(null); setMsgs([]) }} className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] bg-white/10 text-white">
              <Icon name="back" className="h-5 w-5" />
            </button>
            <Avatar name={selClient.display_name} size={40} src={avatarUrl(clientPhotos[selClient.id])} />
            <h1 className="big truncate text-[19px]">{selClient.display_name}</h1>
          </div>
        }
      >
        <ChatThread msgs={msgs} uid={uid} />
        {info && <p className="text-sm font-semibold text-pri-ink">{info}</p>}
        <ChatComposer text={text} setText={setText} onSend={send} />
      </Screen>
    )
  }

  const ordered = clients.slice().sort((a, b) => (lastMap[b.id]?.created_at ?? '').localeCompare(lastMap[a.id]?.created_at ?? ''))
  const current = ordered.filter((c) => c.status !== 'ended')
  const ended = ordered.filter((c) => c.status === 'ended')
  const shownTab = (tab === 'find' && !marketOn) || (tab === 'programs' && !ck.author) ? 'clients' : tab
  const ckUnread = ck.rows.reduce((n, r) => n + (r.unread > 0 ? 1 : 0), 0)
  const shown = shownTab === 'ended' ? ended : current
  const tabItems: { value: 'clients' | 'find' | 'ended' | 'programs'; count?: number; label: string; accent?: boolean }[] = [
    { value: 'clients', count: current.length, label: t('Clients') },
    ...(marketOn ? [{ value: 'find' as const, count: market.chats, label: t('Find a coach') }] : []),
    ...(ck.author ? [{ value: 'programs' as const, count: ckUnread || undefined, label: t('Programs'), accent: ckUnread > 0 }] : []),
    { value: 'ended', count: ended.length, label: t('Ended') },
  ]

  return (
    <Screen
      top={
        <>
          <TopTitle>{t('Inbox')}</TopTitle>
          <div className="mt-4 flex items-center gap-3 rounded-[16px] bg-white/8 p-3.5">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px] bg-pri/20 text-pri"><Icon name="bolt" className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold">{t('Automations')}</p>
              <p className="text-[13px] text-hero-mut">
                {auto.welcome ? t('Welcome message on') : t('Welcome message off')} · {auto.nudge ? t('Nudge after {n} quiet days', { n: auto.days }) : t('Nudge off')}
              </p>
            </div>
            <Link to="/coach/automations" className="flex h-10 flex-none items-center rounded-[10px] bg-pri px-3.5 text-sm font-bold text-on-pri">{t('Manage')}</Link>
          </div>
          <div className="mt-5">
            <TopTabs label={t('Inbox')} value={shownTab} onChange={setTab} items={tabItems} />
          </div>
        </>
      }
    >
      {shownTab === 'programs' ? (
        <>
          {ck.rows.length === 0 ? (
            <div className={`${card} text-center text-sm text-mut`}>{t('No check-ins yet. Trainees of your programs write here.')}</div>
          ) : (
            <div className={list}>
              {ck.rows.map((r) => (
                <Link key={r.id} to={`/coach/checkin/${r.id}`} className={`flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0 ${r.open ? '' : 'opacity-70'}`}>
                  <Avatar name={r.buyer_name || '?'} size={46} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className={`truncate ${r.unread ? 'font-extrabold' : 'font-bold'}`}>{r.buyer_name || t('Trainee')}</span>
                      <span className="flex-none text-xs text-mut">{shortWhen(r.last_at)}</span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className={`truncate text-sm ${r.unread ? 'font-bold text-ink' : 'text-mut'}`}>{r.last_from_me ? `${t('You:')} ` : ''}{r.last_body}</span>
                      {r.unread > 0 && <span className="flex h-[22px] min-w-[22px] flex-none items-center justify-center rounded-full bg-pri px-1.5 text-xs font-extrabold text-on-pri">{r.unread}</span>}
                    </span>
                    <span className={`mt-1 block truncate text-xs font-bold ${r.open ? 'text-sec-ink' : 'text-mut'}`}>
                      {r.title} · {r.number} / {r.total} · {r.open ? t('Open') : r.given_back ? t('Given back') : t('Closed')}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          )}
          <p className="px-1 text-[13px] leading-snug text-mut">{t('Trainees of your shop programs. You see only their first name: not their workouts or food.')}</p>
        </>
      ) : shownTab === 'find' ? (
        <>
          <MarketChatList base="/coach/market" title="" hideTogether />
          <p className="px-1 text-[13px] leading-snug text-mut">{t('People who messaged you from Find a coach and are not your clients yet. When you start working together, they show under Clients.')}</p>
        </>
      ) : shown.length === 0 ? (
        <div className={`${card} text-center text-sm text-mut`}>{shownTab === 'ended' ? t('No chats with ended clients.') : t('No clients yet. Add one on the Clients tab.')}</div>
      ) : (
        <div className={list}>
          {shown.map((c) => {
            const last = lastMap[c.id]
            const unread = unreadMap[c.id] ?? 0
            const preview = last ? `${last.sender_id === uid ? t('You:') + ' ' : ''}${last.body}` : t('No messages yet')
            return (
              <button key={c.id} type="button" onClick={() => setSel(c.id)} className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0">
                <Avatar name={c.display_name} size={46} src={avatarUrl(clientPhotos[c.id])} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className={`truncate ${unread ? 'font-extrabold' : 'font-bold'}`}>{c.display_name}</span>
                    {last && <span className="flex-none text-xs text-mut">{shortWhen(last.created_at)}</span>}
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={`truncate text-sm ${unread ? 'font-bold text-ink' : 'text-mut'}`}>{preview}</span>
                    {unread > 0 && (
                      <span className="flex h-[22px] min-w-[22px] flex-none items-center justify-center rounded-full bg-pri px-1.5 text-xs font-extrabold text-on-pri">{unread}</span>
                    )}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}
      {shownTab === 'ended' && shown.length > 0 && <p className="px-1 text-[13px] leading-snug text-mut">{t('Chats with clients you ended. You can still read and write.')}</p>}
    </Screen>
  )
}
