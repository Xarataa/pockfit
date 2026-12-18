import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { fmtDate, localDate, parseLocalDate } from '../lib/date'
import { avatarUrl, currentUser, supabase } from '../lib/supabase'
import { notifyMessage } from '../lib/push'
import { btn, btnDark, btnSecondary, card, formBox, input, label, pillOff, pillOn } from '../styles'
import { Avatar, Bar, Chip, Icon, RoundButton, Screen, TopTitle } from '../ui'
import { loc, t } from '../lib/i18n'
import { useClientAvatars } from '../lib/coach'

type Sess = { id: string; title: string; starts_at: string; duration_min: number; status: string; client_row_id: string | null; cname?: string }
type Pack = { id: string; client_row_id: string; total: number; used: number; missed: number; cname?: string }
type COpt = { id: string; display_name: string; status?: string }

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
// "for how long" choices when repeating a session: weeks
const SPANS: [number, string][] = [[1, 'This week'], [2, '2 weeks'], [4, 'A month'], [8, '2 months'], [12, '3 months']]
type Repeat = { clientId: string; title: string; time: string; day: string; days: number[]; weeks: number }

// Mon = 0 … Sun = 6
const weekdayOf = (ymd: string) => (parseLocalDate(ymd).getDay() + 6) % 7

// the dates a repeat would book: chosen weekdays, from the booked week on, after the booked day
function repeatDates(r: Repeat) {
  const monday = parseLocalDate(r.day)
  monday.setDate(monday.getDate() - weekdayOf(r.day))
  const out: string[] = []
  for (let w = 0; w < r.weeks; w++) {
    for (const wd of [...r.days].sort()) {
      const d = new Date(monday)
      d.setDate(monday.getDate() + w * 7 + wd)
      const ymd = localDate(d)
      if (ymd > r.day) out.push(ymd)
    }
  }
  return out
}

function startOfWeekMonday(d: Date) {
  const x = new Date(d)
  const day = (x.getDay() + 6) % 7
  x.setDate(x.getDate() - day)
  x.setHours(0, 0, 0, 0)
  return x
}

export default function Calendar() {
  const clientPhotos = useClientAvatars()
  const [weekStart, setWeekStart] = useKept('Calendar.weekStart', startOfWeekMonday(new Date()))
  const [selDay, setSelDay] = useKept('Calendar.selDay', localDate())
  const [sessions, setSessions] = useKept<Sess[]>('Calendar.sessions', [])
  const [packs, setPacks] = useKept<Pack[]>('Calendar.packs', [])
  const [clients, setClients] = useKept<COpt[]>('Calendar.clients', [])
  const [title, setTitle] = useState(t('Strength A'))
  const [clientId, setClientId] = useState('')
  const [time, setTime] = useState('10:00')
  const [msg, setMsg] = useState('')
  // ?add=1 (Home → Quick actions) opens the form right away
  const [showAdd, setShowAdd] = useState(() => new URLSearchParams(window.location.search).has('add'))
  const [editPack, setEditPack] = useState<string | null>(null)
  const [packDraft, setPackDraft] = useState({ total: '', used: '', missed: '' })
  // after booking a session: offer the same time on other days and weeks
  const [repeat, setRepeat] = useState<Repeat | null>(null)
  const [repeatBusy, setRepeatBusy] = useState(false)
  // tap a session to fix it: other client, day, time or title, or delete it
  const [editId, setEditId] = useState<string | null>(null)
  const [draft, setDraft] = useState({ clientId: '', day: '', time: '', title: '', status: '' })
  const [confirmDel, setConfirmDel] = useState(false)
  // repeats are separate rows: the later ones with the same client and time (any weekday) can go in one tap
  const [laterIds, setLaterIds] = useState<string[]>([])
  // a full pack: the coach says if the client paid for a new one (starts again at 0) or not (coaching ends)
  const [askEnd, setAskEnd] = useState<string | null>(null)
  const [payBusy, setPayBusy] = useState(false)

  const load = async () => {
    const u = { user: await currentUser() }
    const uid = u.user?.id
    if (!uid) return
    const ws = new Date(weekStart)
    const we = new Date(ws)
    we.setDate(we.getDate() + 7)
    // all at the same time (~0.4 s per request from Georgia; it used to be 3 one after another)
    const [{ data: c }, { data: s }, { data: p }] = await Promise.all([
      supabase.from('clients').select('id,display_name,status').eq('coach_id', uid).order('display_name'),
      supabase.from('sessions').select('*').eq('coach_id', uid).gte('starts_at', ws.toISOString()).lt('starts_at', we.toISOString()).order('starts_at'),
      supabase.from('session_packs').select('*').eq('coach_id', uid),
    ])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cl = ((c as any[]) ?? []) as COpt[]
    setClients(cl)
    const cmap: Record<string, string> = {}
    cl.forEach((x) => (cmap[x.id] = x.display_name))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sl = (((s as any[]) ?? []) as Sess[]).map((x) => ({ ...x, cname: x.client_row_id ? cmap[x.client_row_id] ?? '' : '' }))
    setSessions(sl)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    setPacks((((p as any[]) ?? []) as Pack[]).map((x) => ({ ...x, cname: cmap[x.client_row_id] ?? '' })))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart])

  const days: Date[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart)
    d.setDate(d.getDate() + i)
    return d
  })

  const daySessions = sessions.filter((s) => localDate(new Date(s.starts_at)) === selDay).sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at))

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const u = { user: await currentUser() }
    const uid = u.user?.id
    if (!uid) return
    const starts_at = new Date(`${selDay}T${time}:00`)
    const { error } = await supabase.from('sessions').insert({
      coach_id: uid,
      client_row_id: clientId || null,
      title: clientId ? title : t('Open slot'),
      starts_at: starts_at.toISOString(),
      duration_min: 60,
      status: clientId ? 'confirmed' : 'open',
    })
    if (error) return setMsg(error.message)
    setMsg(clientId ? t('Session booked.') : t('Open slot added.'))
    setShowAdd(false)
    // suggest the same time 2 and 4 days later in the week (Mon → Wed, Fri), plus the booked day itself
    const wd = weekdayOf(selDay)
    setRepeat({ clientId, title: clientId ? title : t('Open slot'), time, day: selDay, days: [wd, (wd + 2) % 7, (wd + 4) % 7], weeks: 4 })
    load()
  }

  const openEdit = (s: Sess) => {
    if (editId === s.id) return setEditId(null)
    const d = new Date(s.starts_at)
    const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    setDraft({ clientId: s.client_row_id ?? '', day: localDate(d), time, title: s.client_row_id ? s.title : t('Strength A'), status: s.status })
    setConfirmDel(false)
    setShowAdd(false)
    setEditId(s.id)
  }

  const saveEdit = async () => {
    if (!editId || !draft.day || !draft.time) return
    const { error } = await supabase.from('sessions').update({
      client_row_id: draft.clientId || null,
      title: draft.clientId ? draft.title.trim().slice(0, 80) || t('Strength A') : t('Open slot'),
      starts_at: new Date(`${draft.day}T${draft.time}:00`).toISOString(),
      // an open slot that gets a client becomes booked; done / cancelled stay as they were
      status: !draft.clientId ? 'open' : draft.status === 'open' ? 'confirmed' : draft.status,
    }).eq('id', editId)
    if (error) return setMsg(error.message)
    setMsg(t('Session updated.'))
    setEditId(null)
    // moved to another day: show that day (and its week)
    setSelDay(draft.day)
    const ws = startOfWeekMonday(parseLocalDate(draft.day))
    if (+ws !== +weekStart) setWeekStart(ws)
    else load()
  }

  const askDelete = async (s: Sess) => {
    setConfirmDel(true)
    setLaterIds([])
    const uid = (await currentUser())?.id
    if (!uid) return
    let q = supabase.from('sessions').select('id,starts_at').eq('coach_id', uid).gt('starts_at', s.starts_at)
    q = s.client_row_id ? q.eq('client_row_id', s.client_row_id) : q.is('client_row_id', null)
    const { data } = await q
    const same = hhmm(s.starts_at)
    setLaterIds((data ?? []).filter((x) => hhmm(x.starts_at) === same).map((x) => x.id))
  }

  const removeSession = async (withLater: boolean) => {
    if (!editId) return
    const ids = withLater ? [editId, ...laterIds] : [editId]
    const { error } = await supabase.from('sessions').delete().in('id', ids)
    if (error) return setMsg(error.message)
    setMsg(ids.length > 1 ? t('{n} sessions deleted.', { n: ids.length }) : t('Session deleted.'))
    setEditId(null)
    load()
  }

  // book the repeats; times this client (or open slot) already has are skipped
  const addRepeats = async () => {
    if (!repeat) return
    const uid = (await currentUser())?.id
    if (!uid) return
    const dates = repeatDates(repeat)
    if (dates.length === 0) return setRepeat(null)
    setRepeatBusy(true)
    const starts = dates.map((d) => new Date(`${d}T${repeat.time}:00`).toISOString())
    let q = supabase.from('sessions').select('starts_at').eq('coach_id', uid).in('starts_at', starts)
    q = repeat.clientId ? q.eq('client_row_id', repeat.clientId) : q.is('client_row_id', null)
    const { data: have } = await q
    const taken = new Set(((have as { starts_at: string }[]) ?? []).map((x) => new Date(x.starts_at).toISOString()))
    const rows = starts.filter((s) => !taken.has(s)).map((starts_at) => ({
      coach_id: uid,
      client_row_id: repeat.clientId || null,
      title: repeat.title,
      starts_at,
      duration_min: 60,
      status: repeat.clientId ? 'confirmed' : 'open',
    }))
    const { error } = rows.length ? await supabase.from('sessions').insert(rows) : { error: null }
    setRepeatBusy(false)
    if (error) return setMsg(t('Could not add the sessions. Check net and tap again.'))
    setMsg(t('{n} more sessions added.', { n: rows.length }))
    setRepeat(null)
    load()
  }

  const savePack = async (client_row_id: string, total: number, used: number, missed: number) => {
    const u = { user: await currentUser() }
    const uid = u.user?.id
    if (!uid) return
    // used never goes over the total (59)
    const { error } = await supabase.from('session_packs').upsert({ coach_id: uid, client_row_id, total, used: Math.min(used, total), missed }, { onConflict: 'client_row_id' })
    setMsg(error ? error.message : t('Pack saved.'))
    load()
  }

  const markPaid = async (client_row_id: string) => {
    setPayBusy(true)
    const { error } = await supabase.from('session_packs').update({ used: 0, missed: 0 }).eq('client_row_id', client_row_id)
    setPayBusy(false)
    setMsg(error ? t('Could not save. Check net and tap again.') : t('New pack started.'))
    load()
  }

  const markNotPaid = async (client_row_id: string) => {
    setPayBusy(true)
    const { error } = await supabase.from('clients').update({ status: 'ended' }).eq('id', client_row_id)
    // the pack starts at 0 again, ready if coaching restarts later
    if (!error) await supabase.from('session_packs').update({ used: 0, missed: 0 }).eq('client_row_id', client_row_id)
    setPayBusy(false)
    setAskEnd(null)
    setMsg(error ? t('Could not save. Check net and tap again.') : t('Coaching ended. You can restart it from the client page.'))
    load()
  }

  const renewal = async (p: Pack) => {
    const u = { user: await currentUser() }
    const uid = u.user?.id
    if (!uid) return
    const { data, error } = await supabase.from('messages').insert({ client_row_id: p.client_row_id, sender_id: uid, body: t('Hi {name}, you used {used} of {total} sessions. Want to renew your pack?', { name: p.cname ?? '', used: p.used, total: p.total }).slice(0, 2000) }).select('id').single()
    if (data) notifyMessage((data as { id: string }).id)
    setMsg(error ? t('Reminder not sent. Check net and tap again.') : t('Renewal message sent in chat.'))
  }

  const monthName = fmtDate(weekStart, { month: 'long', year: 'numeric' })

  const shiftWeek = (n: number) => {
    const w = new Date(weekStart)
    w.setDate(w.getDate() + n * 7)
    setWeekStart(w)
  }
  const busyDays = new Set(sessions.map((s) => localDate(new Date(s.starts_at))))
  const hhmm = (iso: string) => new Date(iso).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false })
  const selLabel = fmtDate(new Date(`${selDay}T12:00:00`), { weekday: 'long', month: 'short', day: 'numeric' })

  return (
    <Screen
      top={
        <>
          <TopTitle sub={monthName} right={<RoundButton label={t('Add session')} onClick={() => setShowAdd(!showAdd)} icon={showAdd ? 'x' : 'plus'} />}>{t('Calendar')}</TopTitle>
          <div className="mt-5 flex items-center gap-1">
            <button type="button" aria-label={t('Previous week')} onClick={() => shiftWeek(-1)} className="flex h-16 w-7 flex-none items-center justify-center text-hero-mut">
              <Icon name="back" className="h-4 w-4" />
            </button>
            <div className="grid flex-1 grid-cols-7 gap-1">
              {days.map((d, i) => {
                const key = localDate(d)
                const active = key === selDay
                // today stands out a little even when another day is picked
                const isToday = key === localDate(new Date())
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    aria-label={fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric' })}
                    onClick={() => setSelDay(key)}
                    className={`flex h-[68px] flex-col items-center justify-center gap-1 rounded-[12px] ${active ? 'bg-pri text-on-pri' : isToday ? 'bg-white/20 text-pri' : 'bg-white/10 text-white'}`}
                  >
                    <span className={`text-xs ${active ? 'font-semibold' : isToday ? 'font-bold text-white' : 'text-hero-mut'}`}>{t(WEEKDAYS[i])}</span>
                    <span className="big text-[18px]">{d.getDate()}</span>
                    <span className={`h-[5px] w-[5px] rounded-full ${busyDays.has(key) ? (active ? 'bg-on-pri' : 'bg-pri') : ''}`} />
                  </button>
                )
              })}
            </div>
            <button type="button" aria-label={t('Next week')} onClick={() => shiftWeek(1)} className="flex h-16 w-7 flex-none items-center justify-center text-hero-mut">
              <Icon name="next" className="h-4 w-4" />
            </button>
          </div>
        </>
      }
    >
      {showAdd && (
        <form onSubmit={add} className={formBox}>
          <p className="font-extrabold">{t('New session')} · {selLabel}</p>
          <div>
            <label htmlFor="cal-client" className={label}>{t('Client')}</label>
            <select id="cal-client" className={input} value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">{t('Open slot (no client)')}</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.display_name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="cal-time" className={label}>{t('Time')}</label>
              <input id="cal-time" type="time" className={input} value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            <div>
              <label htmlFor="cal-title" className={label}>{t('Title')}</label>
              <input id="cal-title" className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('e.g. Strength A')} />
            </div>
          </div>
          <button className={btn}>{t('Save session')}</button>
        </form>
      )}

      {repeat && <RepeatCard repeat={repeat} setRepeat={setRepeat} busy={repeatBusy} onAdd={addRepeats} />}

      <p className="text-sm font-bold text-mut">{selLabel}</p>
      <div className="flex flex-col gap-2.5">
        {daySessions.map((s) => (
          <div key={s.id} className="flex flex-col gap-2">
          <div className="flex gap-3">
            <span className="big w-12 flex-none pt-4 text-[17px] text-mut">{hhmm(s.starts_at)}</span>
            {s.client_row_id ? (
              <button type="button" aria-expanded={editId === s.id} aria-label={t('Edit session')} onClick={() => openEdit(s)} className="flex min-w-0 flex-1 items-center gap-3 rounded-[18px] bg-card px-3.5 py-3 text-left shadow-[inset_3px_0_0_var(--color-pri)]">
                <Avatar name={s.cname || '?'} size={40} src={avatarUrl(s.client_row_id ? clientPhotos[s.client_row_id] : null)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold">{s.cname}</span>
                  <span className="block truncate text-sm text-mut">{s.title} · {s.duration_min} {t('min')}</span>
                </span>
                <Chip tone={s.status === 'confirmed' ? 'ok' : 'neutral'}>{s.status === 'confirmed' ? t('Confirmed') : s.status}</Chip>
              </button>
            ) : (
              <button type="button" aria-expanded={editId === s.id} aria-label={t('Edit session')} onClick={() => openEdit(s)} className="flex h-16 flex-1 items-center justify-center rounded-[18px] border-[1.5px] border-dashed border-line2 text-sm font-bold text-mut">
                {t('Open slot')} · {s.duration_min} {t('min')}
              </button>
            )}
          </div>
          {editId === s.id && (
            <div className={formBox}>
              <p className="font-extrabold">{t('Edit session')}</p>
              <div>
                <label htmlFor="ed-client" className={label}>{t('Client')}</label>
                <select id="ed-client" className={input} value={draft.clientId} onChange={(e) => setDraft({ ...draft, clientId: e.target.value })}>
                  <option value="">{t('Open slot (no client)')}</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.display_name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="ed-day" className={label}>{t('Date')}</label>
                  <input id="ed-day" type="date" className={input} value={draft.day} onChange={(e) => setDraft({ ...draft, day: e.target.value })} />
                </div>
                <div>
                  <label htmlFor="ed-time" className={label}>{t('Time')}</label>
                  <input id="ed-time" type="time" className={input} value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} />
                </div>
              </div>
              {draft.clientId && (
                <div>
                  <label htmlFor="ed-title" className={label}>{t('Title')}</label>
                  <input id="ed-title" className={input} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder={t('e.g. Strength A')} />
                </div>
              )}
              <button type="button" onClick={saveEdit} className={btn}>{t('Save changes')}</button>
              {confirmDel ? (
                <div className="flex flex-col gap-2">
                  <button type="button" onClick={() => removeSession(false)} className={`${btnSecondary} text-danger`}>{t('Delete only this one')}</button>
                  {laterIds.length > 0 && (
                    <>
                      <button type="button" onClick={() => removeSession(true)} className={`${btnSecondary} text-danger`}>
                        {t('Delete this and {n} later ones', { n: laterIds.length })}
                      </button>
                      <p className="text-center text-xs text-mut">{t('Later ones: same client, same time, on the days after this one.')}</p>
                    </>
                  )}
                  <button type="button" onClick={() => setConfirmDel(false)} className={btnSecondary}>{t('Cancel')}</button>
                </div>
              ) : (
                <button type="button" onClick={() => askDelete(s)} className={`${btnSecondary} text-danger`}>{t('Delete session')}</button>
              )}
            </div>
          )}
          </div>
        ))}
        {daySessions.length === 0 && !showAdd && (
          // empty day: the button is right here, not only the + at the top (Giorgi, 2026-11-16)
          <div className={`${card} flex flex-col items-center gap-2 text-center`}>
            <p className="font-extrabold">{t('No sessions this day')}</p>
            <button type="button" onClick={() => { setShowAdd(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className={`${btn} mt-1`}>
              + {t('Add session')}
            </button>
          </div>
        )}
      </div>

      {clients.length > 0 && (
        <div className={card}>
          <p className="big text-[19px]">{t('Session packs')}</p>
          {clients.filter((c) => c.status !== 'ended').map((c) => {
            const pack = packs.find((p) => p.client_row_id === c.id)
            const total = pack?.total ?? 10
            const used = pack?.used ?? 0
            const missed = pack?.missed ?? 0
            const left = total - used
            const full = !!pack && total > 0 && used >= total
            return (
              <div key={c.id} className="mt-3 border-t border-line pt-3 first:border-t-0">
                <div className="flex items-center justify-between gap-3">
                  <button type="button" aria-expanded={editPack === c.id} onClick={() => {
                    setPackDraft({ total: String(total), used: String(used), missed: String(missed) })
                    setEditPack(editPack === c.id ? null : c.id)
                  }} className="min-w-0 flex-1 text-left">
                    <span className="block truncate font-extrabold">{c.display_name}</span>
                    <span className="block text-sm text-mut">{t('{used} of {total} used · counts finished workouts · tap to edit', { used, total })}</span>
                    {missed > 0 && <span className="block text-sm font-bold text-danger">{t('{n} missed', { n: missed })}</span>}
                  </button>
                  {left <= 2 ? (
                    <button type="button" onClick={() => renewal({ id: pack?.id ?? '', client_row_id: c.id, total, used, missed, cname: c.display_name })} className={`${btnDark} h-10`}>{t('Send reminder')}</button>
                  ) : (
                    <Chip tone="ok">{t('Plenty left')}</Chip>
                  )}
                </div>
                <div className="mt-2.5"><Bar pct={(used / (total || 1)) * 100} tone="pri" /></div>
                {full && (askEnd === c.id ? (
                  <div className="mt-3 flex flex-col gap-2 rounded-[14px] bg-field p-3">
                    <p className="text-sm font-bold">{t('End coaching with {name}?', { name: c.display_name })}</p>
                    <p className="text-sm text-mut">{t('They keep their history and calories, and train with the starter exercises. You can restart coaching later.')}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setAskEnd(null)} className={btnSecondary}>{t('Back')}</button>
                      <button type="button" disabled={payBusy} onClick={() => markNotPaid(c.id)} className={`${btn} h-11`}>{t('End coaching')}</button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-col gap-2 rounded-[14px] bg-field p-3">
                    <p className="text-sm font-bold">{t('Pack used up. Did {name} pay for a new one?', { name: c.display_name })}</p>
                    <p className="text-sm text-mut">{t('Until you answer, their program is paused.')}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" disabled={payBusy} onClick={() => setAskEnd(c.id)} className={btnSecondary}>{t('Not paid')}</button>
                      <button type="button" disabled={payBusy} onClick={() => markPaid(c.id)} className={`${btn} h-11`}>{t('Paid')}</button>
                    </div>
                  </div>
                ))}
                {editPack === c.id && (
                  // two number boxes side by side, Save under them (Save used to squeeze the boxes too small to read)
                  <div className="mt-3 flex flex-col gap-2">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label htmlFor={`t-${c.id}`} className={label}>{t('Total')}</label>
                        <input id={`t-${c.id}`} className={input} inputMode="numeric" value={packDraft.total} onChange={(e) => setPackDraft({ ...packDraft, total: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
                      </div>
                      <div>
                        <label htmlFor={`u-${c.id}`} className={label}>{t('Used')}</label>
                        <input id={`u-${c.id}`} className={input} inputMode="numeric" value={packDraft.used} onChange={(e) => setPackDraft({ ...packDraft, used: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
                      </div>
                      <div>
                        <label htmlFor={`m-${c.id}`} className={label}>{t('Missed')}</label>
                        <input id={`m-${c.id}`} className={input} inputMode="numeric" value={packDraft.missed} onChange={(e) => setPackDraft({ ...packDraft, missed: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        savePack(c.id, parseInt(packDraft.total) || 10, parseInt(packDraft.used) || 0, parseInt(packDraft.missed) || 0)
                        setEditPack(null)
                      }}
                      className={btn}
                    >
                      {t('Save')}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
      {msg && <p className="text-center text-sm font-semibold text-mut">{msg}</p>}
    </Screen>
  )
}

// "Book more sessions?": same time on chosen weekdays, for a chosen number of weeks
function RepeatCard({ repeat, setRepeat, busy, onAdd }: { repeat: Repeat; setRepeat: (r: Repeat | null) => void; busy: boolean; onAdd: () => void }) {
  const dates = repeatDates(repeat)
  const short = (ymd: string) => fmtDate(parseLocalDate(ymd), { month: 'short', day: 'numeric' })
  const flip = (wd: number) => setRepeat({ ...repeat, days: repeat.days.includes(wd) ? repeat.days.filter((x) => x !== wd) : [...repeat.days, wd] })
  return (
    <div className={formBox}>
      <p className="big text-[22px]">{t('Book more sessions?')}</p>
      <div>
        <p className={label}>{t('Same time ({time}) on', { time: repeat.time })}</p>
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map((d, i) => (
            <button key={d} type="button" aria-pressed={repeat.days.includes(i)} onClick={() => flip(i)} className={`${repeat.days.includes(i) ? pillOn : pillOff} px-3`}>{t(d)}</button>
          ))}
        </div>
      </div>
      <div>
        <p className={label}>{t('For how long')}</p>
        <div className="flex flex-wrap gap-1.5">
          {SPANS.map(([w, l]) => (
            <button key={w} type="button" aria-pressed={repeat.weeks === w} onClick={() => setRepeat({ ...repeat, weeks: w })} className={`${repeat.weeks === w ? pillOn : pillOff} px-3`}>{t(l)}</button>
          ))}
        </div>
      </div>
      <p className="text-sm text-mut">
        {dates.length ? t('Adds {n} sessions ({from} – {to}).', { n: dates.length, from: short(dates[0]), to: short(dates[dates.length - 1]) }) : t('No more days in this choice.')}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setRepeat(null)} className={btnSecondary}>{t('No thanks')}</button>
        <button type="button" disabled={busy || dates.length === 0} onClick={onAdd} className={`${btn} h-11`}>
          {busy ? t('Saving…') : t('Add {n}', { n: dates.length })}
        </button>
      </div>
    </div>
  )
}
