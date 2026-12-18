import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { currentUser, supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { fmtDate } from '../lib/date'
import { type CheckinThread as Thread, notifyCheckin } from '../lib/checkins'
import { btn, btnSecondary, card, errorBox, hint, infoBox, label, textarea } from '../styles'
import { Avatar, BottomSheet, ChatComposer, ChatThread, Loading, Screen, TopBack } from '../ui'

// One check-in with the program's author (134_program_checkins.sql, mock-up shop-checkins.png screens 3, 4 and 6).
// side 'client' = the trainee (/client/checkin/:id), side 'coach' = the author (/coach/checkin/:id).
export default function CheckinThread({ side }: { side: 'coach' | 'client' }) {
  const { id } = useParams()
  const nav = useNavigate()
  const [uid, setUid] = useState('')
  const [th, setTh] = useState<Thread | null | undefined>(undefined)
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [sheet, setSheet] = useState<null | 'close' | 'new'>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const run = async () => {
      const u = await currentUser()
      setUid(u?.id ?? '')
      const { data, error } = await supabase.rpc('checkin_thread', { p_id: id })
      setTh(error ? null : (data as Thread))
    }
    run()
  }, [id, tick])

  // live messages for this check-in only
  useEffect(() => {
    if (!id) return
    const ch = supabase
      .channel(`checkin-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'program_checkin_messages', filter: `checkin_id=eq.${id}` }, (p) => {
        const row = p.new as Thread['msgs'][number]
        setTh((prev) => (prev && !prev.msgs.some((m) => m.id === row.id) ? { ...prev, msgs: [...prev.msgs, row] } : prev))
        // marks it read on the server
        if (row.sender_id !== uid) supabase.rpc('checkin_thread', { p_id: id }).then(() => {})
      })
      .subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [id, uid])

  const back = side === 'coach' ? '/coach/inbox?tab=programs' : '/client/chat'
  if (th === undefined) return <Screen top={<TopBack to={back} />}><Loading /></Screen>
  if (th === null) return <Screen top={<TopBack to={back} />}><p className={`${card} ${hint}`}>{t('This chat is not available.')}</p></Screen>

  const other = side === 'coach' ? th.buyer_name || t('Trainee') : th.author_name
  const first = other.split(' ')[0]
  const sub = `${th.title} · ${t('Check-in {n} / {total}', { n: th.number, total: th.total })}`

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    const body = text.trim().slice(0, 2000)
    if (!body) return
    setText('')
    setMsg('')
    const { data, error } = await supabase.rpc('send_checkin_message', { p_id: id, p_body: body })
    if (error) {
      setText(body)
      setMsg(t(error.message))
      if (error.message === 'This check-in is closed.') setTick((n) => n + 1)
      return
    }
    const mid = data as string
    notifyCheckin(mid)
    setTh((prev) => (prev && !prev.msgs.some((m) => m.id === mid) ? { ...prev, msgs: [...prev.msgs, { id: mid, sender_id: uid, body, created_at: new Date().toISOString() }] } : prev))
  }

  const close = async () => {
    setBusy(true)
    const { error } = await supabase.rpc('close_checkin', { p_id: id })
    setBusy(false)
    setSheet(null)
    if (error) setMsg(t(error.message))
    setTick((n) => n + 1)
  }

  const closedLine = !th.open && th.closed_at
    ? th.closed_by === 'no_answer'
      ? t('No answer in 72 h: this check-in was given back.')
      : th.closed_by === 'auto'
        ? t('Closed by itself 48 h after the last message · {date}', { date: fmtDate(new Date(th.closed_at), { month: 'short', day: 'numeric' }) })
        : side === 'coach'
          ? t('You closed this check-in · {date}', { date: fmtDate(new Date(th.closed_at), { month: 'short', day: 'numeric' }) })
          : t('{name} closed the check-in · {date}', { name: first, date: fmtDate(new Date(th.closed_at), { month: 'short', day: 'numeric' }) })
    : ''

  return (
    <Screen
      top={
        <>
          <TopBack to={back} />
          <div className="mt-2 flex items-center gap-3">
            <Avatar name={other} size={48} />
            <div className="min-w-0 flex-1">
              <p className="big truncate text-[22px]">{other}</p>
              <p className="truncate text-[13px] text-hero-mut">{sub}</p>
            </div>
            {side === 'coach' && th.open && (
              <button type="button" onClick={() => setSheet('close')} className="flex h-11 flex-none items-center rounded-[12px] bg-white/10 px-3.5 text-sm font-bold">{t('Close')}</button>
            )}
          </div>
          {th.open && (
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-ok/20 px-3 py-1 text-[13px] font-bold">
              <span className="h-2 w-2 rounded-full bg-ok" aria-hidden="true" />
              {t('Open · closes 48 h after the last message')}
            </span>
          )}
        </>
      }
    >
      <ChatThread msgs={th.msgs} uid={uid} />
      {closedLine && <p className="text-center text-[13px] font-semibold text-mut">{closedLine}</p>}

      {msg && <p className={errorBox}>{msg}</p>}

      {th.open && <ChatComposer text={text} setText={setText} onSend={send} />}

      {!th.open && side === 'client' && (
        <div className={`${card} flex flex-col gap-2`}>
          <p className="font-extrabold">{t('Check-in closed')}</p>
          <p className={hint}>{t('{left} of {total} left. You can still read this chat, but not write in it.', { left: th.left, total: th.total })}</p>
          {th.can_start && th.left > 0 && <button type="button" className={btn} onClick={() => setSheet('new')}>{t('New check-in')}</button>}
        </div>
      )}
      {!th.open && side === 'coach' && <p className={`${card} ${hint}`}>{t('This check-in is closed. {name} can start a new one if they have any left.', { name: first })}</p>}

      {sheet === 'close' && (
        <BottomSheet title={t('Close the check-in?')} sub={t("{name} can't write in this chat anymore. They will have {n} left.", { name: first, n: th.left })} onClose={() => setSheet(null)}>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={btnSecondary} onClick={() => setSheet(null)}>{t('Cancel')}</button>
            <button type="button" className={btn} disabled={busy} onClick={close}>{t('Close')}</button>
          </div>
        </BottomSheet>
      )}
      {sheet === 'new' && (
        <StartCheckinSheet author={th.author_name} title={th.title} number={th.total - th.left + 1} total={th.total} left={th.left}
          onClose={() => setSheet(null)} onStarted={(nid) => { setSheet(null); nav(`/client/checkin/${nid}`) }} />
      )}
    </Screen>
  )
}

// "Write to {author}": the first message opens a check-in (mock-up screen 2). Used by Chat and by a closed check-in.
export function StartCheckinSheet({ author, title, number, total, left, onClose, onStarted }: {
  author: string; title: string; number: number; total: number; left: number; onClose: () => void; onStarted: (id: string) => void
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const first = author.split(' ')[0]
  const send = async () => {
    const body = text.trim()
    if (!body) return setErr(t('Write your message first.'))
    setBusy(true)
    setErr('')
    const { data, error } = await supabase.rpc('start_checkin', { p_body: body })
    setBusy(false)
    if (error) return setErr(t(error.message))
    const d = data as { id: string; message_id: string }
    notifyCheckin(d.message_id)
    onStarted(d.id)
  }
  return (
    <BottomSheet title={t('Write to {name}', { name: first })} sub={`${title} · ${t('Check-in {n} / {total}', { n: number, total })}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div>
          <label htmlFor="ck-first" className={label}>{t('What do you need help with?')}</label>
          <textarea id="ck-first" className={textarea} rows={5} maxLength={2000} value={text} onChange={(e) => { setText(e.target.value); setErr('') }} />
        </div>
        <p className={infoBox}>{t('This uses 1 check-in. {n} will be left.', { n: Math.max(left - 1, 0) })}</p>
        {err && <p className={errorBox}>{err}</p>}
        <button type="button" className={btn} disabled={busy || !text.trim()} onClick={send}>{t('Send')}</button>
      </div>
    </BottomSheet>
  )
}
