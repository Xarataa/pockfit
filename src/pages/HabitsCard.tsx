import { connectHealth, healthConnected, healthPossible, isStepsHabit, syncSteps } from '../lib/health'
import { useCallback, useEffect, useState } from 'react'
import { supabase, currentUser } from '../lib/supabase'
import { t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import { fmtDate, localDate, parseLocalDate } from '../lib/date'
import { type Habit, type HabitKind, type HabitLog, HABIT_EXAMPLES, fmtNum, loadHabits, logOf, parseValue, streakOf, weekOf } from '../lib/habits'
import { BottomSheet, CheckCircle, Chip, Icon, Segmented } from '../ui'
import { btn, btnSecondary, btnSmall, errorBox, hint, input, label, pillOff, secTitle } from '../styles'

// Habits (80_habits.sql, Update 4 part 1, switch 'habits'; mockup https://claude.ai/artifact/QVJ2PFzXReFayXsKNPicqP)
//   HabitsToday  = the trainee's card on Today: fill in today's habits; with no coach also add / edit / remove
//   ClientHabits = the coach's card on the client page: this week per habit + add / edit / remove

const goalText = (h: Pick<Habit, 'kind' | 'goal'>) =>
  h.kind === 'tick' ? t('Every day') : h.kind === 'hours' ? t('{n} h a day', { n: fmtNum(h.goal) }) : t('{n} a day', { n: fmtNum(h.goal) })

// a value that fits a small day box: 8500 → "8.5k", 7.5 → "7.5"
const short = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : fmtNum(n))

function Flame({ n }: { n: number }) {
  return n > 0 ? <Chip tone="warn">🔥 {n === 1 ? t('1 day') : t('{n} days', { n })}</Chip> : <Chip>{t('No streak yet')}</Chip>
}

// add or edit a habit (coach for a client, or a trainee with no coach for themselves)
function HabitForm({ owner, habit, forName, onClose, onSaved }: { owner: string; habit: Habit | null; forName?: string; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(habit ? habit.name : '')
  const [kind, setKind] = useState<HabitKind>(habit ? habit.kind : 'tick')
  const [goal, setGoal] = useState(habit && habit.kind !== 'tick' ? String(habit.goal) : '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const pick = (e: (typeof HABIT_EXAMPLES)[number]) => {
    setName(t(e.name))
    setKind(e.kind)
    setGoal(e.kind === 'tick' ? '' : String(e.goal))
  }
  const save = async () => {
    const n = name.trim()
    if (!n) return setErr(t('Give the habit a name.'))
    let g = 1
    if (kind !== 'tick') {
      const v = parseValue(kind, goal)
      if (v == null || v <= 0) return setErr(kind === 'hours' ? t('The goal must be 0.5 to 24 hours.') : t('Type the daily goal as a number.'))
      g = v
    }
    setBusy(true)
    setErr('')
    const row = { name: n.slice(0, 60), kind, goal: g }
    const { error } = habit
      ? await supabase.from('habits').update(row).eq('id', habit.id)
      : await supabase.from('habits').insert({ ...row, owner_id: owner })
    setBusy(false)
    if (error) return setErr(t('Could not save:') + ' ' + t(error.message))
    onSaved()
  }
  const title = habit ? t('Edit habit') : forName ? t('New habit for {name}', { name: forName }) : t('New habit')
  return (
    <BottomSheet title={title} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {!habit && (
          <div>
            <p className={label}>{t('Examples')}</p>
            <div className="flex flex-wrap gap-2">
              {HABIT_EXAMPLES.map((e) => (
                <button key={e.name} type="button" onClick={() => pick(e)} className={pillOff}>{t(e.name)}</button>
              ))}
            </div>
          </div>
        )}
        <div>
          <label htmlFor="habit-name" className={label}>{t('Name')}</label>
          <input id="habit-name" className={input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Stretch 10 min')} />
        </div>
        <div>
          <p className={label}>{forName ? t('How {name} fills it in', { name: forName }) : t('How you fill it in')}</p>
          <Segmented<HabitKind>
            options={[{ value: 'tick', label: t('Tick') }, { value: 'number', label: t('Number') }, { value: 'hours', label: t('Hours') }]}
            value={kind}
            onChange={(k) => {
              setKind(k)
              if (k === 'hours' && !goal) setGoal('8')
            }}
          />
          <p className={`${hint} mt-2`}>
            {kind === 'tick' ? t('One tap a day: done or not.') : kind === 'number' ? t('A number every day, e.g. 8,500 steps.') : t('Hours every day, e.g. 7.5 hours of sleep.')}
          </p>
        </div>
        {kind !== 'tick' && (
          <div>
            <label htmlFor="habit-goal" className={label}>{kind === 'hours' ? t('Daily goal, hours') : t('Daily goal')}</label>
            <input id="habit-goal" className={`${input} tabular-nums`} inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 8))} placeholder={kind === 'hours' ? t('e.g. 8') : t('e.g. 10000')} />
          </div>
        )}
        {err && <p className={errorBox}>{err}</p>}
        <button type="button" disabled={busy} onClick={save} className={btn}>{busy ? t('Saving…') : habit ? t('Save') : t('Add habit')}</button>
      </div>
    </BottomSheet>
  )
}

// ••• under a habit: Edit / Remove (Remove asks first; the history stays)
function HabitMenu({ habit, onEdit, onRemoved }: { habit: Habit; onEdit: () => void; onRemoved: () => void }) {
  const [open, setOpen] = useState(false)
  const [ask, setAsk] = useState(false)
  const [err, setErr] = useState('')
  const remove = async () => {
    const { error } = await supabase.from('habits').update({ removed_at: new Date().toISOString() }).eq('id', habit.id)
    if (error) return setErr(t('Could not save:') + ' ' + t(error.message))
    onRemoved()
  }
  return (
    <>
      <button type="button" aria-label={t('More for {name}', { name: habit.name })} aria-expanded={open} onClick={() => { setOpen(!open); setAsk(false) }} className="flex h-11 w-11 flex-none items-center justify-center rounded-full text-mut">
        <Icon name={open ? 'x' : 'dots'} className="h-5 w-5" />
      </button>
      {open && (
        <div className="col-span-full flex flex-col gap-2 rounded-[14px] bg-field p-3">
          {ask ? (
            <>
              <p className="text-sm">{t('Remove "{name}"? What was filled in stays in the history.', { name: habit.name })}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setAsk(false)} className={btnSecondary}>{t('Cancel')}</button>
                <button type="button" onClick={remove} className="flex h-11 items-center justify-center rounded-[12px] bg-pri-soft font-bold text-danger">{t('Remove')}</button>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => { setOpen(false); onEdit() }} className={btnSecondary}><Icon name="pen" className="h-4 w-4" />{t('Edit')}</button>
              <button type="button" onClick={() => setAsk(true)} className={`${btnSecondary} text-danger`}><Icon name="trash" className="h-4 w-4" />{t('Remove')}</button>
            </div>
          )}
          {err && <p className={errorBox}>{err}</p>}
        </div>
      )}
    </>
  )
}

// one habit on Today: tick = tap the row; number / hours = Add → type → Save
function TodayRow({ h, logs, canEdit, onChange, onEdit, onRemoved }: {
  h: Habit; logs: HabitLog[]; canEdit: boolean; onChange: (l: HabitLog | null) => Promise<string>; onEdit: () => void; onRemoved: () => void
}) {
  const today = localDate()
  const log = logOf(logs, h.id, today)
  const done = !!log?.met
  const streak = streakOf(logs, h.id, today)
  const [typing, setTyping] = useState(false)
  const [val, setVal] = useState('')
  const [err, setErr] = useState('')
  const menu = canEdit ? <HabitMenu habit={h} onEdit={onEdit} onRemoved={onRemoved} /> : null

  if (h.kind === 'tick') {
    const tap = async () => {
      setErr('')
      const e = await onChange(done ? null : { habit_id: h.id, day: today, value: 1, met: true })
      if (e) setErr(e)
    }
    return (
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-1 border-b border-line py-2.5 last:border-b-0">
        <button type="button" aria-pressed={done} onClick={tap} className="flex min-w-0 items-center gap-3 py-1 text-left">
          <CheckCircle done={done} size={34} />
          <span className="min-w-0 flex-1">
            <b className="block truncate">{h.name}</b>
            <span className="text-sm text-mut">{done ? t('Done today') : t('Tap when done')}</span>
          </span>
          <Flame n={streak} />
        </button>
        {menu ?? <span />}
        {err && <p className={`${errorBox} col-span-full mt-2`}>{err}</p>}
      </div>
    )
  }

  const unit = h.kind === 'hours' ? ' h' : ''
  const now = log ? `${fmtNum(log.value)} / ${fmtNum(h.goal)}${unit}` : t('Goal {n}', { n: fmtNum(h.goal) + unit })
  const pct = log ? Math.min(100, Math.round((log.value / h.goal) * 100)) : 0
  const save = async () => {
    const v = parseValue(h.kind, val)
    if (v == null) return setErr(h.kind === 'hours' ? t('Type the hours, 0 to 24.') : t('Type a number.'))
    setErr('')
    const e = await onChange({ habit_id: h.id, day: today, value: v, met: v >= h.goal })
    if (e) return setErr(e)
    setTyping(false)
  }
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-1 border-b border-line py-2.5 last:border-b-0">
      <div className="flex min-w-0 items-center gap-3 py-1">
        <CheckCircle done={done} size={34} part={pct / 100} />
        <span className="min-w-0 flex-1">
          <b className="block truncate">{h.name}</b>
          <span className="text-sm tabular-nums text-mut">{now}</span>
        </span>
        {!typing && (
          <button type="button" onClick={() => { setVal(log ? String(log.value) : ''); setTyping(true) }} className={`${btnSmall} flex-none`}>
            {log ? t('Change') : t('Add')}
          </button>
        )}
      </div>
      {menu ?? <span />}
      <div className="col-span-full ml-[46px] flex items-center gap-2">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-field"><span className={`block h-full rounded-full ${done ? 'bg-ok' : 'bg-sec'}`} style={{ width: `${pct}%` }} /></span>
        <Flame n={streak} />
      </div>
      {typing && (
        <div className="col-span-full mt-2 flex gap-2">
          <label htmlFor={`hv-${h.id}`} className="sr-only">{h.name}</label>
          <input
            id={`hv-${h.id}`}
            autoFocus
            className={`${input} min-w-0 flex-1 tabular-nums`}
            inputMode="decimal"
            value={val}
            onChange={(e) => setVal(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 8))}
            onKeyDown={(e) => e.key === 'Enter' && save()}
            placeholder={h.kind === 'hours' ? t('e.g. 7.5') : t('e.g. 8500')}
          />
          <button type="button" onClick={() => setTyping(false)} className={`${btnSecondary} h-[50px] w-auto flex-none`}>{t('Cancel')}</button>
          <button type="button" onClick={save} className={`${btn} w-auto flex-none`}>{t('Save')}</button>
        </div>
      )}
      {err && <p className={`${errorBox} col-span-full mt-2`}>{err}</p>}
    </div>
  )
}

// trainee, on Today. solo = no coach: they make their own habits
// iPhone app: fill the Steps habit from Apple Health (lib/health.ts)
function HealthRow({ connected, onConnect }: { connected: boolean; onConnect: () => Promise<string> }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (connected) {
    return <p className="flex items-center gap-2 px-1 text-[13px] font-semibold text-ok-ink"><span aria-hidden="true">❤️</span>{t('Steps come from Apple Health.')}</p>
  }
  return (
    <div className="flex flex-col gap-2 rounded-[16px] bg-card p-3.5">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] bg-pri-soft text-[22px]">👣</span>
        <p className="min-w-0 flex-1 text-sm leading-snug"><b className="block">{t('Steps from Apple Health')}</b><span className="text-mut">{t('Your Steps habit fills in by itself. PockFit only reads steps.')}</span></p>
        <button type="button" disabled={busy} onClick={async () => { setBusy(true); setErr(await onConnect()); setBusy(false) }} className="flex h-11 min-h-0 flex-none items-center rounded-[12px] bg-ink px-3.5 text-sm font-bold text-white">
          {busy ? '…' : t('Connect')}
        </button>
      </div>
      {err && <p className={errorBox}>{err}</p>}
    </div>
  )
}

export function HabitsToday({ solo }: { solo: boolean }) {
  const on = useFeature('habits')
  const [me, setMe] = useState('')
  const [habits, setHabits] = useState<Habit[]>([])
  const [logs, setLogs] = useState<HabitLog[]>([])
  const [form, setForm] = useState<Habit | 'new' | null>(null)
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async () => {
    const uid = (await currentUser())?.id
    if (!uid) return
    setMe(uid)
    const r = await loadHabits(uid)
    setHabits(r.habits)
    setLogs(r.logs)
    setLoaded(true)
    // steps from Apple Health (iPhone app), then show the new numbers
    const steps = r.habits.find(isStepsHabit)
    if (steps && healthConnected()) {
      const changed = await syncSteps(steps, r.logs.filter((l) => l.habit_id === steps.id)).catch(() => false)
      if (changed) setLogs((await loadHabits(uid)).logs)
    }
  }, [])
  useEffect(() => {
    if (on) load()
  }, [on, load])

  // instant: change the screen first, put it back if saving fails
  const change = (h: Habit) => async (l: HabitLog | null): Promise<string> => {
    const today = localDate()
    const before = logs
    setLogs((p) => [...p.filter((x) => !(x.habit_id === h.id && x.day === today)), ...(l ? [l] : [])])
    const { error } = l
      ? await supabase.from('habit_logs').upsert({ habit_id: h.id, day: today, value: l.value })
      : await supabase.from('habit_logs').delete().eq('habit_id', h.id).eq('day', today)
    if (error) {
      setLogs(before)
      return t('Could not save:') + ' ' + t(error.message)
    }
    return ''
  }

  if (!on || !loaded) return null
  if (!habits.length && !solo) return null
  const done = habits.filter((h) => logOf(logs, h.id, localDate())?.met).length
  return (
    <>
      <div className="flex items-center justify-between px-1 pt-1">
        <h2 className={secTitle}>{t('Habits')}</h2>
        {solo ? (
          <button type="button" onClick={() => setForm('new')} className="flex h-10 min-h-0 items-center gap-1 rounded-[10px] bg-pri px-3 text-sm font-bold text-on-pri">
            <Icon name="plus" className="h-4 w-4" />{t('Add habit')}
          </button>
        ) : (
          <span className="text-sm font-bold tabular-nums text-mut">{t('{done} of {total} today', { done, total: habits.length })}</span>
        )}
      </div>
      {habits.length ? (
        <div className="sk-card rounded-[16px] bg-card px-4 py-1">
          {habits.map((h) => (
            <TodayRow key={h.id} h={h} logs={logs} canEdit={solo} onChange={change(h)} onEdit={() => setForm(h)} onRemoved={load} />
          ))}
        </div>
      ) : (
        <p className="rounded-[16px] bg-card p-4 text-sm text-mut">{t('Add habits you want to keep every day, like steps, sleep or stretching. You will see your streaks here.')}</p>
      )}
      {healthPossible() && (habits.some(isStepsHabit) || solo) && (
        <HealthRow connected={healthConnected()} onConnect={async () => {
          if (!habits.some(isStepsHabit) && me) {
            const { error } = await supabase.from('habits').insert({ owner_id: me, name: 'Steps', kind: 'number', goal: 10000 })
            if (error) return t('Could not save:') + ' ' + t(error.message)
          }
          const ok = await connectHealth().catch(() => false)
          await load()
          return ok ? '' : t('Apple Health is not available on this phone.')
        }} />
      )}
      <p className={`${hint} px-1`}>
        {solo
          ? habits.length ? t('{done} of {total} done today. ••• on a habit to edit or remove it.', { done, total: habits.length }) : ''
          : t('Your coach set these habits. Fill them in any time today.')}
      </p>
      {form && me && (
        <HabitForm owner={me} habit={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />
      )}
    </>
  )
}

// coach, on the client page (only while the client is active or paused with this coach)
export function ClientHabits({ ownerId, name }: { ownerId: string; name: string }) {
  const on = useFeature('habits')
  const [habits, setHabits] = useState<Habit[]>([])
  const [logs, setLogs] = useState<HabitLog[]>([])
  const [form, setForm] = useState<Habit | 'new' | null>(null)
  const [err, setErr] = useState('')
  const first = name.split(' ')[0] || t('your client')

  const load = useCallback(async () => {
    const r = await loadHabits(ownerId)
    setHabits(r.habits)
    setLogs(r.logs)
    setErr(r.error)
  }, [ownerId])
  useEffect(() => {
    if (on) load()
  }, [on, load])

  if (!on) return null
  const today = localDate()
  return (
    <div className="sk-card flex flex-col gap-1 rounded-[16px] bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="big text-[19px]">{t('Habits')}</p>
        <button type="button" onClick={() => setForm('new')} className="flex h-10 min-h-0 items-center gap-1 rounded-[10px] bg-pri px-3 text-sm font-bold text-on-pri">
          <Icon name="plus" className="h-4 w-4" />{t('Add habit')}
        </button>
      </div>
      {!habits.length && <p className={`${hint} mt-1`}>{t('Give {name} daily habits like steps, sleep or stretching. {name} fills them in on Today, and you see the week here.', { name: first })}</p>}
      {habits.map((h) => {
        const week = weekOf(logs, h, today)
        const got = week.filter((d) => d.state === 'met').length
        return (
          <div key={h.id} className="grid grid-cols-[1fr_auto] items-center gap-x-1 border-b border-line py-3 last:border-b-0">
            <div className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 flex-1">
                <b className="block truncate">{h.name}</b>
                <span className="text-sm tabular-nums text-mut">{goalText(h)} · {t('{n} of 7 days', { n: got })}</span>
              </span>
              <Flame n={streakOf(logs, h.id, today)} />
            </div>
            <HabitMenu habit={h} onEdit={() => setForm(h)} onRemoved={load} />
            <div className="col-span-full mt-2 grid grid-cols-7 gap-1.5">
              {week.map((d) => {
                const l = logOf(logs, h.id, d.day)
                const wd = fmtDate(parseLocalDate(d.day), { weekday: 'narrow' })
                const tip = l && h.kind !== 'tick' ? `${fmtNum(l.value)}${h.kind === 'hours' ? ' h' : ''}` : ''
                return (
                  <span key={d.day} className="flex flex-col items-center gap-1" title={tip}>
                    <span
                      className={`flex h-8 w-full items-center justify-center rounded-[9px] text-[13px] font-extrabold ${
                        d.state === 'met' ? 'bg-ok text-white' : d.state === 'missed' ? 'bg-pri-soft text-pri-ink' : d.state === 'open' ? `border-[1.5px] border-dashed border-line2 text-mut ${d.day === today ? '' : 'opacity-60'}` : 'bg-field'
                      }`}
                    >
                      {d.state === 'met' ? '✓' : d.state === 'missed' ? (l && h.kind !== 'tick' ? <span className="text-[10px] tabular-nums">{short(l.value)}</span> : '–') : ''}
                    </span>
                    <span className={`text-[11px] font-bold ${d.day === today ? 'text-ink' : 'text-mut'}`}>{wd}</span>
                  </span>
                )
              })}
            </div>
          </div>
        )
      })}
      {habits.length > 0 && <p className={`${hint} mt-1`}>{t('Green = goal reached · red = not reached · dashed = not filled in yet.')}</p>}
      {err && <p className={errorBox}>{err}</p>}
      {form && (
        <HabitForm owner={ownerId} habit={form === 'new' ? null : form} forName={first} onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />
      )}
    </div>
  )
}
