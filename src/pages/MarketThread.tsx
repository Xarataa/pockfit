import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { avatarUrl, currentUser, supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { type MarketChat, myMarketChats, notifyMarket } from '../lib/marketChat'
import { btn, btnSecondary, btnSmall, card, errorBox, hint, infoBox, textarea } from '../styles'
import { Avatar, BottomSheet, ChatComposer, ChatThread, Icon, Loading, Screen, TopBack } from '../ui'

// One chat from Find a coach (Update 3 part 3, 74_market_requests.sql), for the client and the coach.
//  pending:  the client waits; the coach sees the note with Accept / Decline
//  accepted: they chat (the client also sees the coach's phone if the coach added one)
//  declined / closed: read only
// "Start working together" comes in part 4.

type Msg = { id: string; sender_id: string; body: string; created_at: string }

// the polite note a decline sends (saved in English by the server, shown in the app's language)
const DECLINE_NOTE = "Thanks for your message! I can't take new clients right now. Good luck with your training!"

export default function MarketThread({ side }: { side: 'coach' | 'client' }) {
  const { id } = useParams()
  const [uid, setUid] = useState('')
  const [chat, setChat] = useState<MarketChat | null | undefined>(undefined)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  // the ••• menu at the top: close the chat, report the coach (client), block the client (coach)
  const [sheet, setSheet] = useState<null | 'menu' | 'close' | 'report' | 'block'>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const run = async () => {
      const u = await currentUser()
      setUid(u?.id ?? '')
      const [all, { data }] = await Promise.all([
        myMarketChats(),
        supabase.from('market_messages').select('id, sender_id, body, created_at').eq('request_id', id ?? '').order('created_at'),
      ])
      setChat(all.find((c) => c.id === id) ?? null)
      setMsgs((data as Msg[] | null) ?? [])
      // awaited: a query that is never awaited is never sent
      await supabase.rpc('read_market_chat', { req: id })
    }
    run()
  }, [id, tick])

  // live messages for this chat only
  useEffect(() => {
    if (!id) return
    const ch = supabase
      .channel(`market-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'market_messages', filter: `request_id=eq.${id}` }, (p) => {
        const row = p.new as Msg
        setMsgs((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]))
        if (row.sender_id !== uid) supabase.rpc('read_market_chat', { req: id }).then(() => {})
      })
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [id, uid])

  const back = side === 'coach' ? '/coach/inbox' : '/client/chat?tab=find'
  if (chat === undefined) return <Screen top={<TopBack to={back} />}><Loading /></Screen>
  if (chat === null) return <Screen top={<TopBack to={back} />}><p className={`${card} ${hint}`}>{t('This chat is not available.')}</p></Screen>

  const first = (chat.other_name || '').split(' ')[0] || (side === 'coach' ? t('Client') : t('Coach'))

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    const body = text.trim().slice(0, 2000)
    if (!body) return
    setText('')
    const { data, error } = await supabase.from('market_messages').insert({ request_id: id, sender_id: uid, body }).select('id, sender_id, body, created_at').single()
    if (error) {
      setText(body)
      return setMsg(t('Send failed. Tap again.'))
    }
    const row = data as Msg
    notifyMarket(row.id)
    setMsgs((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]))
  }

  const answer = async (accept: boolean) => {
    setBusy(true)
    setMsg('')
    const { error } = await supabase.rpc('answer_market_request', { req: id, accept })
    setBusy(false)
    if (error) return setMsg(t(error.message))
    setTick((n) => n + 1)
  }

  const close = async () => {
    setBusy(true)
    const { error } = await supabase.rpc('close_market_chat', { req: id })
    setBusy(false)
    setSheet(null)
    if (error) return setMsg(t(error.message))
    setTick((n) => n + 1)
  }

  const open = chat.status === 'pending' || chat.status === 'accepted'
  const statusLine = {
    pending: side === 'coach' ? t('New message request from Find a coach') : t('Request sent · waiting for {name}', { name: first }),
    accepted: side === 'coach' ? t('From Find a coach · not your client yet') : t('{name} accepted · not working together yet', { name: first }),
    declined: t('Declined'),
    closed: t('Chat closed'),
    started: chat.together ? t('Working together ✓') : t('Coaching ended'),
  }[chat.status]

  // part 4 (75): start working together (one asks, the other accepts)
  const run = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true)
    setMsg('')
    const { error } = await supabase.rpc(fn, args)
    setBusy(false)
    if (error) return setMsg(t(error.message))
    setTick((n) => n + 1)
  }

  return (
    <Screen
      top={
        <>
          <TopBack to={back} />
          <div className="mt-2 flex items-center gap-3">
            <Avatar name={chat.other_name || '?'} size={48} src={avatarUrl(chat.other_avatar)} />
            <div className="min-w-0 flex-1">
              <p className="big truncate text-[22px]">{chat.other_name}</p>
              <p className="truncate text-[13px] text-hero-mut">{statusLine}</p>
            </div>
            {side === 'client' && (
              <Link to={`/client/find/${chat.other_id}`} aria-label={t('See their page')} className="flex h-11 w-11 flex-none items-center justify-center rounded-[14px] bg-white/10"><Icon name="next" /></Link>
            )}
            {(open || side === 'client') && (
              <button type="button" aria-label={t('More')} onClick={() => setSheet('menu')} className="flex h-11 w-11 flex-none items-center justify-center rounded-[14px] bg-white/10"><Icon name="dots" /></button>
            )}
          </div>
        </>
      }
    >
      <ChatThread msgs={msgs.map((m) => (m.body === DECLINE_NOTE ? { ...m, body: t(DECLINE_NOTE) } : m))} uid={uid} />

      {chat.status === 'started' && chat.together && (
        <div className="flex flex-col gap-2 rounded-[14px] bg-ok-soft px-4 py-3 text-ok-ink">
          <b>{side === 'coach' ? t('{name} is now your client ✓', { name: first }) : t('{name} is now your coach ✓', { name: first })}</b>
          <span className="text-sm">{side === 'coach' ? t('Assign a program from their page. Reviews open after 2 weeks together.') : t('Your coach will send your program. Your chat with them is in the Chat tab.')}</span>
          {side === 'coach' && chat.client_row_id && <Link to={`/coach/clients/${chat.client_row_id}`} className="font-bold underline">{t('Open {name}', { name: first })}</Link>}
          {side === 'client' && <Link to="/client" className="font-bold underline">{t('Go to Today')}</Link>}
        </div>
      )}

      {chat.status === 'accepted' && chat.start_by_me === null && (
        <div className={`${card} flex flex-col gap-2`}>
          <p className="big text-[18px]">{t('Ready to start?')}</p>
          <p className={hint}>{side === 'coach' ? t('{name} becomes your client, like after an invite link. Agree the price and schedule first.', { name: first }) : t('{name} becomes your coach in the app: programs, food targets and chat in one place. Payment is agreed between you.', { name: first })}</p>
          <button type="button" className={btn} disabled={busy} onClick={() => run('propose_market_start', { req: id })}>{t('Start working together')}</button>
        </div>
      )}
      {chat.status === 'accepted' && chat.start_by_me === true && (
        <div className={`${infoBox} flex flex-wrap items-center justify-between gap-2`}>
          <span>{t('Waiting for {name} to accept. You can keep chatting meanwhile.', { name: first })}</span>
          <button type="button" className={btnSmall} disabled={busy} onClick={() => run('cancel_market_start', { req: id })}>{t('Take it back')}</button>
        </div>
      )}
      {chat.status === 'accepted' && chat.start_by_me === false && (
        <div className={`${card} flex flex-col gap-2`}>
          <p className="big text-[18px]">{t('{name} wants to start working together', { name: first })}</p>
          <p className={hint}>{side === 'coach' ? t('{name} becomes your client, like after an invite link. Agree the price and schedule first.', { name: first }) : t('{name} becomes your coach in the app: programs, food targets and chat in one place. Payment is agreed between you.', { name: first })}</p>
          <div className="flex gap-2">
            <button type="button" className={`${btnSecondary} flex-1`} disabled={busy} onClick={() => run('cancel_market_start', { req: id })}>{t('Not now')}</button>
            <button type="button" className={`${btn} flex-1`} disabled={busy} onClick={() => run('accept_market_start', { req: id })}>{t('Accept')}</button>
          </div>
        </div>
      )}

      {side === 'client' && (chat.status === 'accepted' || chat.status === 'started') && chat.phone && (
        <div className={`${card} flex items-center gap-3`}>
          <Icon name="message" className="h-5 w-5 text-sec" />
          <span className="min-w-0 flex-1 text-sm">{t('{name}\'s phone', { name: first })}: <b className="select-all">{chat.phone}</b></span>
        </div>
      )}

      {chat.status === 'pending' && side === 'coach' && (
        <div className={`${card} flex flex-col gap-2`}>
          <p className="font-bold">{t('Accept to open the chat. Decline sends a polite note.')}</p>
          <div className="flex gap-2">
            <button type="button" className={`${btnSecondary} flex-1`} disabled={busy} onClick={() => answer(false)}>{t('Decline')}</button>
            <button type="button" className={`${btn} flex-1`} disabled={busy} onClick={() => answer(true)}>{t('Accept')}</button>
          </div>
        </div>
      )}
      {chat.status === 'pending' && side === 'client' && (
        <p className={infoBox}>{t('{name} will see your message. You can message other coaches meanwhile.', { name: first })}</p>
      )}
      {chat.status === 'declined' && side === 'client' && (
        <p className={`${card} ${hint}`}>{t('{name} can\'t take new clients right now.', { name: first })} <Link to="/client/find" className="font-bold text-pri-ink">{t('Find another coach')}</Link></p>
      )}
      {chat.status === 'closed' && <p className={`${card} ${hint}`}>{t('This chat is closed.')}</p>}

      {msg && <p className={errorBox}>{msg}</p>}

      {chat.status === 'accepted' && <ChatComposer text={text} setText={setText} onSend={send} />}

      {sheet === 'menu' && (
        <BottomSheet title={chat.other_name || ''} onClose={() => setSheet(null)}>
          <div className="flex flex-col">
            {open && <button type="button" onClick={() => setSheet('close')} className="border-b border-line py-3.5 text-left font-bold">{t('Close chat')}</button>}
            {/* report and block on both sides (117, Apple rule 1.2) */}
            <button type="button" onClick={() => setSheet('report')} className="border-b border-line py-3.5 text-left font-bold text-danger last:border-b-0">{t('Report {name}', { name: first })}</button>
            {open && <button type="button" onClick={() => setSheet('block')} className="py-3.5 text-left font-bold text-danger">{t('Block {name}', { name: first })}</button>}
          </div>
        </BottomSheet>
      )}
      {sheet === 'close' && (
        <BottomSheet title={t('Close this chat?')} sub={t('You can still read it. Nobody can write in it anymore.')} onClose={() => setSheet(null)}>
          <div className="flex gap-2">
            <button type="button" className={`${btnSecondary} flex-1`} onClick={() => setSheet(null)}>{t('No')}</button>
            <button type="button" className={`${btn} flex-1`} disabled={busy} onClick={close}>{t('Yes, close')}</button>
          </div>
        </BottomSheet>
      )}
      {sheet === 'report' && (
        <BottomSheet title={t('Report {name}', { name: first })} onClose={() => setSheet(null)}>
          <Report side={side} req={chat.id} coachId={chat.other_id} first={first} />
        </BottomSheet>
      )}
      {sheet === 'block' && (
        <BottomSheet title={t('Block {name}', { name: first })} sub={t("The chat closes and they can't message you again.")} onClose={() => setSheet(null)}>
          <Block side={side} req={chat.id} onDone={() => { setSheet(null); setTick((n) => n + 1) }} onCancel={() => setSheet(null)} />
        </BottomSheet>
      )}
    </Screen>
  )
}

// report the other person (goes to the admin as a private note), inside the ••• sheet:
// the client reports the coach, the coach reports the client (117)
function Report({ side, req, coachId, first }: { side: string; req: string; coachId: string; first: string }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [sent, setSent] = useState(false)
  if (sent) return <p className="rounded-[14px] bg-ok-soft px-4 py-3 text-sm font-semibold text-ok-ink">{t('Thanks. The PockFit team will look at it.')}</p>
  const send = async () => {
    setBusy(true)
    setMsg('')
    const { error } = side === 'coach'
      ? await supabase.rpc('report_market_client', { req, reason })
      : await supabase.rpc('report_market_coach', { coach: coachId, reason })
    setBusy(false)
    if (error) return setMsg(t(error.message))
    setSent(true)
  }
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor="rep" className="font-bold">{t('What happened?')}</label>
      <textarea id="rep" className={textarea} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      <p className={hint}>{t('Only the PockFit team reads this. {name} never sees it.', { name: first })}</p>
      {msg && <p className={errorBox}>{msg}</p>}
      <button type="button" className={btn} disabled={busy || !reason.trim()} onClick={send}>{t('Send report')}</button>
    </div>
  )
}

// block the other person (the chat closes, they can't be matched again), inside the ••• sheet:
// the coach blocks the client, the client blocks the coach (117)
function Block({ side, req, onDone, onCancel }: { side: string; req: string; onDone: () => void; onCancel: () => void }) {
  const [busy, setBusy] = useState(false)
  const block = async () => {
    setBusy(true)
    await supabase.rpc(side === 'coach' ? 'block_market_client' : 'block_market_coach', { req })
    setBusy(false)
    onDone()
  }
  return (
    <div className="flex gap-2">
      <button type="button" className={`${btnSecondary} flex-1`} onClick={onCancel}>{t('No')}</button>
      <button type="button" className={`${btn} flex-1 bg-danger text-white`} disabled={busy} onClick={block}>{t('Yes, block')}</button>
    </div>
  )
}
