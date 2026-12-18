import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { fmtDate, localDate, parseLocalDate } from '../lib/date'
import { t } from '../lib/i18n'
import { currentUser, supabase } from '../lib/supabase'
import { btn, btnSecondary, card, errorBox, hint, input, label, pillOff, pillOn, textarea } from '../styles'
import { Icon, Segmented, Switch } from '../ui'

// #7 Custom nudges (Automations page): scheduled messages for one client or everyone, on weekdays at a
// time or once on a date. The server sends them (SQL 34 + api/nudges.js) into the chat + a notification.
type Nudge = { id: string; client_row_id: string | null; body: string; days: number[] | null; once_on: string | null; send_time: string; active: boolean }
type ClientOpt = { id: string; display_name: string; status: string }

const BODY_MAX = 500
// weekday names in the app language; 1 = Monday … 7 = Sunday (1 Jan 2024 was a Monday)
const dayName = (d: number) => fmtDate(new Date(2024, 0, d), { weekday: 'short' })

export default function Nudges() {
  const [list, setList] = useKept<Nudge[]>('Nudges.Nudges.list', [])
  const [clients, setClients] = useKept<ClientOpt[]>('Nudges.Nudges.clients', [])
  const [loaded, setLoaded] = useKept('Nudges.Nudges.loaded', false)
  const [adding, setAdding] = useState(false)
  const [err, setErr] = useState('')

  const load = async () => {
    const uid = (await currentUser())?.id
    if (!uid) return
    const [{ data: n }, { data: c }] = await Promise.all([
      supabase.from('nudges').select('id,client_row_id,body,days,once_on,send_time,active').eq('coach_id', uid).order('created_at', { ascending: false }),
      supabase.from('clients').select('id,display_name,status').eq('coach_id', uid).neq('status', 'ended').order('display_name'),
    ])
    setList((n as Nudge[]) ?? [])
    setClients((c as ClientOpt[]) ?? [])
    setLoaded(true)
  }

  useEffect(() => {
    const run = async () => {
      await load()
    }
    run()
  }, [])

  const toggle = async (n: Nudge, on: boolean) => {
    setList((p) => p.map((x) => (x.id === n.id ? { ...x, active: on } : x)))
    const { error } = await supabase.from('nudges').update({ active: on }).eq('id', n.id)
    if (error) {
      setErr(t('Could not save:') + ' ' + error.message)
      load()
    }
  }

  const remove = async (n: Nudge) => {
    setList((p) => p.filter((x) => x.id !== n.id))
    const { error } = await supabase.from('nudges').delete().eq('id', n.id)
    if (error) {
      setErr(t('Could not delete:') + ' ' + error.message)
      load()
    }
  }

  const who = (n: Nudge) => (n.client_row_id ? clients.find((c) => c.id === n.client_row_id)?.display_name ?? t('Client') : t('All active clients'))
  const when = (n: Nudge) => {
    const time = n.send_time.slice(0, 5)
    if (n.once_on) return t('Once, {date} at {time}', { date: fmtDate(parseLocalDate(n.once_on), { month: 'short', day: 'numeric' }), time })
    const days = n.days ?? []
    const dayText = days.length === 7 ? t('Every day') : days.slice().sort((a, b) => a - b).map(dayName).join(', ')
    return t('{days} at {time}', { days: dayText, time })
  }

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-3">
        <p className="big text-[19px]">{t('Custom nudges')}</p>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className="flex h-10 items-center gap-1 rounded-[12px] bg-field px-3 text-sm font-extrabold">
            <Icon name="plus" className="h-4 w-4" />
            {t('New')}
          </button>
        )}
      </div>
      <p className={hint}>{t('Reminders you plan ahead, like "Eat at 18:00". They arrive in the chat and as a phone notification. Paused clients get nothing.')}</p>
      {err && <p className={errorBox}>{err}</p>}

      {adding && <NudgeForm clients={clients} onDone={(saved) => { setAdding(false); if (saved) load() }} />}

      {loaded && list.length === 0 && !adding && <p className="text-sm text-mut">{t('No nudges yet.')}</p>}
      {list.map((n) => (
        <div key={n.id} className={`flex items-start gap-3 rounded-[14px] border border-line p-3 ${n.active ? '' : 'opacity-60'}`}>
          <div className="min-w-0 flex-1">
            <p className="whitespace-pre-wrap break-words text-[15px] font-semibold">{n.body}</p>
            <p className="mt-1 text-sm text-mut">{who(n)} · {when(n)}</p>
            <button type="button" onClick={() => remove(n)} className="mt-1 h-9 min-h-0 text-sm font-bold text-danger">{t('Delete')}</button>
          </div>
          <Switch on={n.active} onChange={(v) => toggle(n, v)} label={t('Nudge on')} />
        </div>
      ))}
    </div>
  )
}

function NudgeForm({ clients, onDone }: { clients: ClientOpt[]; onDone: (saved: boolean) => void }) {
  const [body, setBody] = useState('')
  const [target, setTarget] = useState('all')
  const [mode, setMode] = useState<'repeat' | 'once'>('repeat')
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7])
  const [date, setDate] = useState(localDate())
  const [time, setTime] = useState('18:00')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const flip = (d: number) => setDays((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d]))

  const save = async () => {
    const text = body.trim().slice(0, BODY_MAX)
    if (!text) return setErr(t('Type the message.'))
    if (!/^\d{2}:\d{2}/.test(time)) return setErr(t('Pick a time.'))
    if (mode === 'repeat' && days.length === 0) return setErr(t('Pick at least one day.'))
    if (mode === 'once' && (!date || date < localDate())) return setErr(t('Pick today or a later date.'))
    setBusy(true)
    setErr('')
    const { error } = await supabase.from('nudges').insert({
      client_row_id: target === 'all' ? null : target,
      body: text,
      days: mode === 'repeat' ? days.slice().sort((a, b) => a - b) : null,
      once_on: mode === 'once' ? date : null,
      send_time: time.slice(0, 5),
    })
    setBusy(false)
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    onDone(true)
  }

  return (
    <div className="flex flex-col gap-3 rounded-[14px] bg-card p-3">
      <div>
        <label htmlFor="nudge-body" className={label}>{t('Message')}</label>
        <textarea id="nudge-body" className={textarea} rows={3} maxLength={BODY_MAX} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('e.g. Time for dinner: protein + vegetables 💪')} />
      </div>
      <div>
        <label htmlFor="nudge-who" className={label}>{t('Who')}</label>
        <select id="nudge-who" className={input} value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="all">{t('All active clients')}</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>{c.display_name}{c.status === 'invited' ? ` (${t('Invited')})` : c.status === 'paused' ? ` (${t('Paused')})` : ''}</option>
          ))}
        </select>
      </div>
      <Segmented options={[{ value: 'repeat', label: t('Repeat') }, { value: 'once', label: t('Once') }]} value={mode} onChange={setMode} />
      {mode === 'repeat' ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Days')}>
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => flip(d)} className={`${days.includes(d) ? pillOn : pillOff} px-3`}>
              {dayName(d)}
            </button>
          ))}
        </div>
      ) : (
        <div>
          <label htmlFor="nudge-date" className={label}>{t('Date')}</label>
          <input id="nudge-date" type="date" className={input} min={localDate()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      )}
      <div>
        <label htmlFor="nudge-time" className={label}>{t('Time (Georgia)')}</label>
        <input id="nudge-time" type="time" className={input} value={time} onChange={(e) => setTime(e.target.value)} />
        <p className={`mt-1 ${hint}`}>{t('Sent within about a minute after this time.')}</p>
      </div>
      {err && <p className={errorBox}>{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onDone(false)} className={btnSecondary}>{t('Cancel')}</button>
        <button type="button" disabled={busy} onClick={save} className={btn}>{busy ? t('Saving…') : t('Save nudge')}</button>
      </div>
    </div>
  )
}
