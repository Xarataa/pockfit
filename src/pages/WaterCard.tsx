import { useEffect, useId, useRef, useState } from 'react'
import { useKept } from '../lib/kept'
import { supabase } from '../lib/supabase'
import { errorBox, input, label } from '../styles'
import { Icon } from '../ui'
import { t } from '../lib/i18n'
import { fmtLiters, nextReminder, reminderSize, type WaterSettings, WATER_DEFAULTS } from '../lib/water'

// Water reminders (67_water.sql, switch 'water_reminders'): a bottle that fills as the client logs water,
// "Drank 500 ml" (the reminder size), +250, Undo, and the reminder settings. Water for the picked day.
type WLog = { id: string; ml: number; created_at: string }
const TOP = 64, BOTTOM = 284 // inside of the bottle in drawing units

// the bottle: water level follows ml / goal; `pour` changes on each add to replay the pour
function Bottle({ ml, goal, pour }: { ml: number; goal: number; pour: number }) {
  const clip = useId().replace(/:/g, '')
  const stream = useRef<SVGRectElement>(null)
  const drops = useRef<SVGGElement>(null)
  const y = BOTTOM - (Math.min(ml, goal) / goal) * (BOTTOM - TOP)
  useEffect(() => {
    if (!pour) return
    const els = [stream.current, ...Array.from(drops.current?.children ?? [])]
    for (const el of els) {
      if (!el) continue
      el.classList.remove('go')
      void (el as SVGElement).getBoundingClientRect()
      el.classList.add('go')
    }
  }, [pour])
  return (
    <svg viewBox="0 0 160 300" className="w-[62px] flex-none overflow-visible" aria-hidden="true">
      <defs><clipPath id={clip}><rect x="28" y="64" width="104" height="220" rx="22" /></clipPath></defs>
      <rect ref={stream} className="water-stream" x="70" y="-60" width="20" height={y + 60} rx="10" fill="var(--color-water)" />
      <rect x="62" y="22" width="36" height="16" rx="5" fill="var(--color-field)" stroke="var(--color-line2)" strokeWidth="6" />
      <path d="M54 38 H106 Q112 38 114 46 L118 58 H42 L46 46 Q48 38 54 38 Z" fill="var(--color-field)" stroke="var(--color-line2)" strokeWidth="6" />
      <rect x="22" y="58" width="116" height="232" rx="28" fill="var(--color-field)" stroke="var(--color-line2)" strokeWidth="6" />
      <g clipPath={`url(#${clip})`}>
        <g className="water-level" style={{ transform: `translateY(${y - 4}px)` }}>
          <path className="water-wave-back" d="M-160 6 Q-120 -6 -80 6 T0 6 T80 6 T160 6 T240 6 T320 6 V320 H-160 Z" fill="var(--color-water)" />
          <path className="water-wave" d="M-160 4 Q-120 -8 -80 4 T0 4 T80 4 T160 4 T240 4 T320 4 V320 H-160 Z" fill="var(--color-water-deep)" />
        </g>
      </g>
      <g ref={drops} transform={`translate(0,${y - 2})`}>
        <circle className="water-drop" cx="72" cy="0" r="7" fill="var(--color-water)" style={{ ['--dx' as string]: '-22px' }} />
        <circle className="water-drop" cx="88" cy="0" r="6" fill="var(--color-water)" style={{ ['--dx' as string]: '22px' }} />
      </g>
    </svg>
  )
}

export default function WaterCard({ cid, day, goal, solo, onGoalSaved }: { cid: string; day: string; goal: number | null; solo: boolean; onGoalSaved: () => void }) {
  const [logs, setLogs] = useKept<WLog[]>(`WaterCard.logs.${day}`, [])
  const [settings, setSettings] = useKept<WaterSettings>('WaterCard.settings', WATER_DEFAULTS)
  const [pour, setPour] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({ per_day: '4', from: '09:00', to: '21:00' })
  const [goalDraft, setGoalDraft] = useState('')

  useEffect(() => {
    if (!cid) return
    const run = async () => {
      const [{ data: l }, { data: s }] = await Promise.all([
        supabase.from('water_logs').select('id,ml,created_at').eq('client_row_id', cid).eq('logged_on', day).order('created_at'),
        supabase.from('water_settings').select('per_day,from_time,to_time').eq('client_row_id', cid).maybeSingle(),
      ])
      setLogs((l as WLog[]) ?? [])
      if (s) {
        const r = s as { per_day: number; from_time: string; to_time: string }
        setSettings({ per_day: r.per_day, from: r.from_time.slice(0, 5), to: r.to_time.slice(0, 5) })
      } else {
        // first time: reminders start with the defaults (4 a day, 9:00-21:00); the client can change them
        await supabase.from('water_settings').insert({ client_row_id: cid })
        setSettings(WATER_DEFAULTS)
      }
    }
    run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid, day])

  const total = logs.reduce((s, x) => s + x.ml, 0)

  // instant: the bottle fills at once and the drink saves behind; a failed save takes it back out
  const add = async (ml: number) => {
    setErr('')
    const tmp: WLog = { id: `tmp-${Date.now()}`, ml, created_at: new Date().toISOString() }
    setLogs((p) => [...p, tmp])
    setPour((n) => n + 1)
    const { data, error } = await supabase.from('water_logs').insert({ client_row_id: cid, logged_on: day, ml }).select('id,ml,created_at').single()
    if (error || !data) {
      setLogs((p) => p.filter((x) => x.id !== tmp.id))
      return setErr(t('Could not save. Check net and tap again.'))
    }
    setLogs((p) => p.map((x) => (x.id === tmp.id ? (data as WLog) : x)))
  }

  const undo = async () => {
    const last = logs[logs.length - 1]
    if (!last || last.id.startsWith('tmp-') || busy) return
    setErr('')
    setBusy(true)
    setLogs((p) => p.slice(0, -1))
    const { error } = await supabase.from('water_logs').delete().eq('id', last.id)
    setBusy(false)
    if (error) {
      setLogs((p) => [...p, last])
      setErr(t('Could not undo. Check net and tap again.'))
    }
  }

  const openSettings = () => {
    setDraft({ per_day: String(settings.per_day), from: settings.from, to: settings.to })
    setErr('')
    setEditing(true)
  }
  const saveSettings = async () => {
    const per = parseInt(draft.per_day)
    if (!(per >= 0 && per <= 12)) return setErr(t('Pick 0 to 12 reminders.'))
    if (!(draft.to > draft.from)) return setErr(t('The last reminder must be after the first one.'))
    const { error } = await supabase.from('water_settings').upsert({ client_row_id: cid, per_day: per, from_time: draft.from, to_time: draft.to, updated_at: new Date().toISOString() }, { onConflict: 'client_row_id' })
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    setSettings({ per_day: per, from: draft.from, to: draft.to })
    setEditing(false)
  }

  // a client with no coach sets their own goal (same rules as their calories)
  const saveGoal = async () => {
    const l = Number(goalDraft.replace(',', '.'))
    if (!(l >= 0.25 && l <= 8)) return setErr(t('Type a goal between 0.25 and 8 litres.'))
    const { error } = await supabase.from('nutrition_targets').upsert({ client_row_id: cid, water_ml: Math.round(l * 1000) }, { onConflict: 'client_row_id' })
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    setErr('')
    onGoalSaved()
  }

  if (!goal) {
    // no goal: coached clients wait for their coach; a client with no coach can set one
    if (!solo) return null
    return (
      <div className="flex flex-col gap-2 rounded-[18px] bg-card p-3.5">
        <p className="font-extrabold">{t('Water')}</p>
        <label htmlFor="water-goal" className={label}>{t('Daily water goal (litres)')}</label>
        <div className="flex gap-2">
          <input id="water-goal" className={`${input} flex-1`} inputMode="decimal" placeholder={t('e.g. 2')} value={goalDraft} onChange={(e) => setGoalDraft(e.target.value)} />
          <button type="button" onClick={saveGoal} className="min-w-20 flex-none rounded-[14px] bg-water-deep px-4 font-extrabold text-white">{t('Save')}</button>
        </div>
        {err && <p className={errorBox}>{err}</p>}
      </div>
    )
  }

  const size = reminderSize(goal, settings.per_day)
  const next = nextReminder(settings, total, goal)
  const lastSaved = logs.length > 0 && !logs[logs.length - 1].id.startsWith('tmp-')
  return (
    <div className="flex flex-col gap-2 rounded-[18px] bg-card p-3.5">
      <div className="flex items-center gap-3.5">
        <Bottle ml={total} goal={goal} pour={pour} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-extrabold">{t('Water')}</p>
            <p className="big text-[22px]" aria-live="polite">{fmtLiters(total)} <span className="text-sm font-bold text-mut">/ {fmtLiters(goal)} {t('L')}</span></p>
          </div>
          <p className="text-xs text-mut">
            {total >= goal
              ? <b className="text-ok-ink">{t('Goal reached 💧')}</b>
              : next ? t('Next reminder {time}', { time: next }) : t('No more reminders today')}
          </p>
          <div className="flex gap-1.5">
            <button type="button" onClick={() => add(size)} className="h-11 min-w-0 flex-1 whitespace-nowrap rounded-[12px] bg-water-deep px-3 text-sm font-extrabold text-white active:scale-[0.97]">{t('Drank {ml} ml', { ml: size })}</button>
            <button type="button" onClick={() => add(250)} className="h-11 flex-none whitespace-nowrap rounded-[12px] bg-water-soft px-3 text-sm font-extrabold text-water-ink active:scale-[0.97]">+250</button>
            <button type="button" disabled={!lastSaved || busy} onClick={undo} aria-label={t('Undo last')} className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] bg-field text-mut disabled:opacity-35">
              <Icon name="back" className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
      {editing ? (
        <div className="flex flex-col gap-2 rounded-[14px] bg-field p-3">
          <div>
            <label htmlFor="water-per" className={label}>{t('Reminders a day')}</label>
            <select id="water-per" className={input} value={draft.per_day} onChange={(e) => setDraft({ ...draft, per_day: e.target.value })}>
              {Array.from({ length: 13 }, (_, n) => <option key={n} value={n}>{n === 0 ? t('Off') : n}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="water-from" className={label}>{t('From')}</label>
              <input id="water-from" type="time" className={input} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
            </div>
            <div>
              <label htmlFor="water-to" className={label}>{t('Until')}</label>
              <input id="water-to" type="time" className={input} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
            </div>
          </div>
          <p className="text-xs text-mut">{t('Reminders come as phone notifications when notifications are on in Profile.')}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setEditing(false)} className="h-11 rounded-[14px] border border-line bg-card font-bold">{t('Cancel')}</button>
            <button type="button" onClick={saveSettings} className="h-11 rounded-[14px] bg-water-deep font-extrabold text-white">{t('Save')}</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={openSettings} className="h-9 min-h-0 self-start text-xs font-bold text-water-ink">
          {settings.per_day === 0
            ? t('Reminders off · Change')
            : t('{n} reminders a day, {from}–{to} · Change', { n: settings.per_day, from: settings.from, to: settings.to })}
        </button>
      )}
      {err && <p className={errorBox}>{err}</p>}
    </div>
  )
}
