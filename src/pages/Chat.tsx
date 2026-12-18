import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMyCoach } from '../lib/coach'
import { avatarUrl, currentUser, supabase } from '../lib/supabase'
import { notifyMessage } from '../lib/push'
import { Avatar, ChatComposer, ChatThread, Icon, Loading, Screen, TopTabs } from '../ui'
import { t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import { myMarketChats } from '../lib/marketChat'
import { btn, card, errorBox, hint, input, label } from '../styles'
import { LEGAL } from '../lib/legal'
import { MarketChatList } from './MarketChats'
import { type CheckinCard, myCheckinCard } from '../lib/checkins'
import { StartCheckinSheet } from './CheckinThread'

type Msg = { id: string; client_row_id: string; sender_id: string; body: string; created_at: string; read_at: string | null }
// one chat per coach I had (61 my_chats): the current coach first
type ChatRow = { row_id: string; status: string; coach_name: string | null; avatar_path: string | null; last_at: string | null; unread: number }

export default function Chat() {
  const [cid, setCid] = useKept<string | null>('Chat.cid', null)
  const [msgs, setMsgs] = useKept<Msg[]>('Chat.msgs', [])
  const [text, setText] = useState('')
  const [uid, setUid] = useKept<string | null>('Chat.uid', null)
  const [info, setInfo] = useKept('Chat.info', t('Loading…'))
  const { coach } = useMyCoach()
  const [chats, setChats] = useKept<ChatRow[]>('Chat.chats', [])
  const cur = chats.find((c) => c.row_id === cid) ?? null
  const isCurrent = !!cur && (cur.status === 'active' || cur.status === 'paused')
  const coachName = (isCurrent ? coach?.coach_name : cur?.coach_name) ?? ''
  // chats from Find a coach (Update 3): their own tab next to "My coach" whenever there are any
  // (Giorgi, 2026-11-10: they belong in Chat, not on top of Find a coach). ?tab=find opens that tab.
  const marketOn = useFeature('marketplace')
  const [market, setMarket] = useState<{ n: number; unread: number }>({ n: 0, unread: 0 })
  const [params] = useSearchParams()
  const [tab, setTab] = useKept<'coach' | 'find'>('Chat.tab', 'coach')
  useEffect(() => {
    if (params.get('tab') === 'find') setTab('find')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])
  useEffect(() => {
    if (!marketOn) return
    myMarketChats().then((all) => setMarket({ n: all.length, unread: all.reduce((s, c) => s + c.unread, 0) }))
  }, [marketOn])
  const showTabs = marketOn && market.n > 0
  const tabs = showTabs && (
    <div className="mt-4">
      <TopTabs
        label={t('Chat')}
        value={tab}
        onChange={setTab}
        items={[
          { value: 'coach', label: t('My coach') },
          { value: 'find', label: market.unread > 0 ? t('Find a coach · {n} new', { n: market.unread }) : t('Find a coach'), count: market.n },
        ]}
      />
    </div>
  )

  const openChat = async (rowId: string) => {
    if (rowId !== cid) setMsgs([])
    setCid(rowId)
    const { data: m } = await supabase.from('messages').select('*').eq('client_row_id', rowId).order('created_at', { ascending: true }).limit(200)
    setMsgs(((m as Msg[]) ?? []))
    setInfo('')
    setChats((prev) => prev.map((c) => (c.row_id === rowId ? { ...c, unread: 0 } : c)))
    // mark coach messages as read (database function, see 15_messages_assignments_roles.sql)
    await supabase.rpc('mark_read', { chat: rowId })
  }

  const load = async () => {
    const u = { user: await currentUser() }
    const me = u.user?.id ?? null
    setUid(me)
    if (!me) return setInfo(t('Please log in again.'))
    const { data } = await supabase.rpc('my_chats')
    const list = ((data as ChatRow[]) ?? [])
    setChats(list)
    if (list.length === 0) return setInfo(t('No coach yet. Open invite link first.'))
    // the chat I had open last time (remembered), else the current coach's
    await openChat(list.find((c) => c.row_id === cid)?.row_id ?? list[0].row_id)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // live messages for my chat only (server filters, so nothing else is sent to this phone)
  useEffect(() => {
    if (!cid) return
    const ch = supabase.channel(`client-chat-${cid}`).on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `client_row_id=eq.${cid}` },
      (p) => {
        const row = p.new as Msg
        // skip if send() already added it
        setMsgs((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]))
        // coach message arrived while chat is open: mark it read
        if (uid && row.sender_id !== uid) {
          supabase.rpc('mark_read', { chat: cid }).then(() => {})
        }
      },
    ).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [cid, uid])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cid || !uid) return
    const body = text.trim().slice(0, 2000)
    if (body.length < 1) return
    setText('')
    const { data, error } = await supabase.from('messages').insert({ client_row_id: cid, sender_id: uid, body }).select().single()
    if (error) {
      setText(body)
      return setInfo(t('Send failed. Tap again.'))
    }
    if (data) {
      const row = data as Msg
      notifyMessage(row.id)
      // skip if the live listener already added it
      setMsgs((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]))
    }
  }

  // the Find a coach tab: those chats
  if (showTabs && tab === 'find') {
    return (
      <Screen top={<><h1 className="big mt-2 text-[32px]">{t('Chat')}</h1>{tabs}</>}>
        <MarketChatList base="/client/market" title="" />
        <p className={`px-1 ${hint}`}>{t('Coaches you messaged in Find a coach. They stay here.')}</p>
      </Screen>
    )
  }

  // no chat with a coach yet: where to find a coach
  if (info && msgs.length === 0 && !cid) {
    if (info === t('Loading…')) return <Loading text={info} />
    return (
      <Screen top={<><h1 className="big mt-2 text-[32px]">{t('Chat')}</h1>{tabs}</>}>
        <div className={`${card} flex flex-col gap-2 text-center`}>
          <p className="font-bold">{t('No coach yet.')}</p>
          <p className={hint}>{marketOn ? t('Find a coach on PockFit, or open the invite link your coach sent you.') : t('Open the invite link your coach sent you.')}</p>
          {marketOn && <Link to="/client/find" className="font-bold text-pri-ink">{t('Find a coach')}</Link>}
          <JoinByLink />
        </div>
        <AuthorCard />
        <div className={`${card} flex items-center justify-between gap-3`}>
          <span className="text-sm"><b className="block">{t('Need help?')}</b><span className="text-mut">{t('Write to us')}</span></span>
          <a href={`mailto:${LEGAL.email}`} className="text-sm font-extrabold text-pri-ink">{LEGAL.email}</a>
        </div>
      </Screen>
    )
  }

  return (
    <Screen
      top={
        <div className="flex flex-col gap-3">
      {tabs}
      {chats.length > 1 && (
        // every coach I had keeps their chat; tap one to open it
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {chats.map((c) => (
            <button key={c.row_id} type="button" onClick={() => openChat(c.row_id)} aria-pressed={c.row_id === cid}
              className={`flex flex-none items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-sm font-extrabold ${c.row_id === cid ? 'bg-pri text-on-pri' : 'bg-white/10 text-white'}`}>
              <Avatar name={c.coach_name || t('Coach')} size={28} src={avatarUrl(c.avatar_path)} />
              <span className="max-w-[9rem] truncate">{c.coach_name || t('Coach')}</span>
              {c.unread > 0 && c.row_id !== cid && <span className="rounded-full bg-pri px-1.5 text-xs text-on-pri">{c.unread}</span>}
            </button>
          ))}
        </div>
      )}
      {isCurrent ? (
        <Link to="/client/coach" className="mt-1 flex items-center gap-3 py-1 text-white">
          <Avatar name={coachName || t('Coach')} size={48} src={avatarUrl(coach?.avatar_path)} />
          <div className="min-w-0 flex-1">
            <p className="big truncate text-[20px]">{coachName ? t('Coach {name}', { name: coachName }) : t('Your coach')}</p>
            <p className="truncate text-[13px] text-hero-mut">{coach?.headline || t('Tap to see their profile')}</p>
          </div>
          <Icon name="next" className="h-5 w-5 flex-none text-hero-mut" />
        </Link>
      ) : (
        <div className="mt-1 flex items-center gap-3 py-1 text-white">
          <Avatar name={coachName || t('Coach')} size={48} src={avatarUrl(cur?.avatar_path)} />
          <div className="min-w-0 flex-1">
            <p className="big truncate text-[20px]">{coachName ? t('Coach {name}', { name: coachName }) : t('Your coach')}</p>
            <p className="truncate text-[13px] text-hero-mut">{t('Coaching ended. You can still write.')}</p>
          </div>
        </div>
      )}
        </div>
      }
    >
      {!isCurrent && <AuthorCard />}
      <ChatThread msgs={msgs} uid={uid} />
      {info && <p className="text-sm font-semibold text-pri-ink">{info}</p>}
      <ChatComposer text={text} setText={setText} onSend={send} />
    </Screen>
  )
}

// no coach yet: paste the invite link the coach sent (WhatsApp, Viber…) and join right here (Giorgi, 2026-11-16)
function JoinByLink() {
  const nav = useNavigate()
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const join = (e: React.FormEvent) => {
    e.preventDefault()
    const v = text.trim()
    const token = v.match(/\/join\/([A-Za-z0-9_-]+)/)?.[1] ?? (/^[A-Za-z0-9_-]{8,}$/.test(v) ? v : null)
    if (!token) return setErr(t('This does not look like a coach invite link.'))
    nav(`/join/${token}`)
  }
  return (
    <form onSubmit={join} className="mt-3 flex flex-col gap-2 border-t border-line pt-4 text-left" noValidate>
      <label htmlFor="join-link" className={label}>{t('Got a link from your coach? Paste it here')}</label>
      <input id="join-link" className={input} value={text} onChange={(e) => { setText(e.target.value); setErr('') }} placeholder="www.pockfit.ge/join/…" autoCapitalize="none" autoComplete="off" inputMode="url" />
      {err && <p className={errorBox}>{err}</p>}
      <button type="submit" disabled={!text.trim()} className={btn}>{t('Join')}</button>
    </form>
  )
}

// Program shop (134): check-ins with my program's author, under the coach link (mock-up shop-checkins.png screen 1).
// Shows only while my shop program with check-ins runs (or waits to start).
function AuthorCard() {
  const nav = useNavigate()
  const [c, setC] = useState<CheckinCard | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    myCheckinCard().then(setC)
  }, [])
  if (!c) return null
  const first = c.author_name.split(' ')[0]
  return (
    <div className={`${card} flex flex-col gap-3 border-[1.5px] border-sec/30`}>
      <div className="flex items-center gap-3">
        <Avatar name={c.author_name} size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-extrabold">{t('Program author: {name}', { name: c.author_name })}</p>
          <p className="truncate text-[13px] text-mut">{c.title} · {t('Check-ins left: {left} of {total}', { left: c.left, total: c.total })}</p>
        </div>
        {c.unread > 0 && <span className="flex h-[22px] min-w-[22px] flex-none items-center justify-center rounded-full bg-pri px-1.5 text-xs font-extrabold text-on-pri">{c.unread}</span>}
      </div>
      <div className="flex gap-1.5" role="img" aria-label={t('Check-ins left: {left} of {total}', { left: c.left, total: c.total })}>
        {Array.from({ length: c.total }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full ${i < c.left ? 'bg-ok' : 'bg-line2'}`} />
        ))}
      </div>
      {c.open_id ? (
        <>
          {c.last_body && <p className="truncate text-sm text-mut">{c.last_from_me ? `${t('You:')} ` : ''}{c.last_body}</p>}
          <button type="button" className={btn} onClick={() => nav(`/client/checkin/${c.open_id}`)}>{t('Open the chat')}</button>
        </>
      ) : c.left > 0 ? (
        <button type="button" className={btn} onClick={() => setOpen(true)}>{t('Write to {name}', { name: first })}</button>
      ) : (
        <p className="text-sm text-mut">{t('No check-ins left for this program.')}</p>
      )}
      {!c.open_id && c.latest_id && (
        <button type="button" onClick={() => nav(`/client/checkin/${c.latest_id}`)} className="text-left text-sm font-bold text-pri-ink">{t('Read the last check-in')}</button>
      )}
      <p className="text-xs leading-snug text-mut">{t('One check-in = one conversation. It closes when {name} closes it, or 48 h after the last message. If {name} does not answer in 72 h, you get it back.', { name: first })}</p>
      {open && (
        <StartCheckinSheet author={c.author_name} title={c.title} number={c.used + 1} total={c.total} left={c.left}
          onClose={() => setOpen(false)} onStarted={(id) => nav(`/client/checkin/${id}`)} />
      )}
    </div>
  )
}
