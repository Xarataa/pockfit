import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { currentUser } from '../lib/supabase'
import { t } from '../lib/i18n'
import { fmtDate, localDate, parseLocalDate } from '../lib/date'
import { STEP_GOAL, connectHealth, healthConnected, healthPossible, stepGoal, stepsDays } from '../lib/health'
import { card, errorBox, link } from '../styles'
import { Icon, Screen, Segmented, TopBack, TopTitle } from '../ui'

// Steps from Apple Health (Giorgi, 2026-12-05; mock-ups steps-both.png + progsteps-both.png), like the iPhone
// Fitness app: today's ring, the average, the best day and the past days as bars. iPhone store app only
// (lib/health.ts); read straight from Apple Health on the phone, nothing is saved on our server.
//   StepsCard = the card on Progress and the Home widget (opens the screen)
//   StepsPage = Progress → Steps (/client/progress/steps)

type Day = { day: string; steps: number }
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
// about 0.75 m a step
const km = (steps: number) => (Math.round(steps * 0.0075) / 10).toLocaleString('en-US')

export function StepRing({ value, goal, size, stroke, children }: { value: number; goal: number; size: number; stroke: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.min(1, goal ? value / goal : 0)
  return (
    <div className="relative flex-none" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-field" />
        {pct > 0 && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" className="stroke-pri" strokeDasharray={`${c * pct} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

// the days before today (today is not over yet, so it would pull the average down)
const past = (days: Day[]) => days.filter((d) => d.day !== localDate())
const average = (days: Day[]) => {
  const p = past(days)
  return p.length ? p.reduce((a, d) => a + d.steps, 0) / p.length : 0
}

function useSteps(days: number) {
  const [connected, setConnected] = useState(healthConnected())
  const [data, setData] = useState<Day[] | null>(null)
  const [goal, setGoal] = useState(STEP_GOAL)
  const [err, setErr] = useState('')
  const load = useCallback(async () => {
    if (!healthConnected()) return
    try {
      const uid = (await currentUser())?.id
      const [d, g] = await Promise.all([stepsDays(days), uid ? stepGoal(uid) : Promise.resolve(STEP_GOAL)])
      setData(d)
      setGoal(g)
      setErr('')
    } catch {
      setErr(t('Could not read Apple Health. Try again later.'))
    }
  }, [days])
  useEffect(() => {
    load()
  }, [load])
  const connect = async () => {
    setErr('')
    const ok = await connectHealth().catch(() => false)
    if (!ok) return setErr(t('Apple Health is not available on this phone.'))
    setConnected(true)
    load()
  }
  return { connected, data, goal, err, connect }
}

function ConnectCard({ onConnect, err }: { onConnect: () => void; err: string }) {
  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] bg-pri-soft text-[22px]">👣</span>
        <p className="min-w-0 flex-1 text-sm leading-snug">
          <b className="block text-[16px]">{t('Steps')}</b>
          <span className="text-mut">{t('See your steps, your average and past days from Apple Health. PockFit only reads steps.')}</span>
        </p>
      </div>
      <button type="button" onClick={onConnect} className="flex h-11 items-center justify-center rounded-[12px] bg-ink text-sm font-bold text-white">{t('Connect Apple Health')}</button>
      {err && <p className={errorBox}>{err}</p>}
    </div>
  )
}

// Progress card and Home widget: ring, today's steps, the 7-day average
export function StepsCard() {
  const { connected, data, goal, err, connect } = useSteps(7)
  if (!healthPossible()) return null
  if (!connected) return <ConnectCard onConnect={connect} err={err} />
  const today = data?.[data.length - 1]?.steps ?? 0
  return (
    <Link to="/client/progress/steps" className={`${card} flex items-center gap-4 active:scale-[0.99]`}>
      <StepRing value={today} goal={goal} size={84} stroke={10}><span aria-hidden="true" className="text-[20px]">👣</span></StepRing>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="big text-[19px]">{t('Steps')}</span>
          <Icon name="next" className="h-5 w-5 text-mut" />
        </span>
        <span className="big block text-[24px] leading-tight tabular-nums">{data ? fmt(today) : '…'}</span>
        <span className="block text-sm leading-snug text-mut">
          {data ? t('of {goal} · avg {avg} a day', { goal: fmt(goal), avg: fmt(average(data)) }) : t('Loading…')}
        </span>
        {err && <span className="block text-sm font-semibold text-danger">{err}</span>}
      </span>
    </Link>
  )
}

type Range = 'week' | 'month' | 'half'
const DAYS: Record<Range, number> = { week: 7, month: 30, half: 182 }

// bars: one per day (week, month) or one per week as a daily average (6 months)
function bars(range: Range, days: Day[]): { key: string; label: string; value: number; today: boolean; title: string }[] {
  const today = localDate()
  if (range !== 'half') {
    return days.map((d, i) => {
      const date = parseLocalDate(d.day)
      const label = range === 'week' ? (d.day === today ? t('Today') : fmtDate(date, { weekday: 'short' })) : i % 5 === 4 || d.day === today ? String(date.getDate()) : ''
      return { key: d.day, label, value: d.steps, today: d.day === today, title: fmtDate(date, { weekday: 'short', month: 'short', day: 'numeric' }) }
    })
  }
  const out = []
  for (let i = days.length; i > 0; i -= 7) {
    const wk = days.slice(Math.max(0, i - 7), i)
    const first = parseLocalDate(wk[0].day)
    out.unshift({
      key: wk[0].day,
      label: first.getDate() <= 7 ? fmtDate(first, { month: 'short' }) : '',
      value: wk.reduce((a, d) => a + d.steps, 0) / wk.length,
      today: wk.some((d) => d.day === today),
      title: t('Week of {date}', { date: fmtDate(first, { month: 'short', day: 'numeric' }) }),
    })
  }
  return out
}

function StepBars({ range, days, goal }: { range: Range; days: Day[]; goal: number }) {
  const list = bars(range, days)
  const [pick, setPick] = useState<string | null>(null)
  const max = Math.max(goal, ...list.map((b) => b.value)) * 1.08
  const avg = average(days)
  const H = 150
  const picked = list.find((b) => b.key === pick) ?? null
  return (
    <div>
      <p className="mb-3 min-h-5 text-sm text-mut" aria-live="polite">
        {picked ? <><b className="text-ink">{picked.title}</b> · {range === 'half' ? t('{n} a day', { n: fmt(picked.value) }) : t('{n} steps', { n: fmt(picked.value) })}</> : t('Tap a bar to see that day.')}
      </p>
      <div className="relative flex items-end" style={{ height: H, gap: range === 'week' ? 8 : 2 }}>
        <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-line2" style={{ bottom: (goal / max) * H }}>
          <span className="absolute -top-5 right-0 bg-card pl-1 text-[11px] font-bold text-mut">{t('Goal {n}', { n: fmt(goal) })}</span>
        </div>
        {avg > 0 && (
          <div className="pointer-events-none absolute inset-x-0 z-[1] border-t-2 border-ink/60" style={{ bottom: (avg / max) * H }}>
            <span className="absolute -top-5 left-0 rounded bg-card px-1 text-[11px] font-bold text-ink">{t('Avg {n}', { n: fmt(avg) })}</span>
          </div>
        )}
        {list.map((b) => (
          <button
            key={b.key}
            type="button"
            aria-label={`${b.title}: ${fmt(b.value)}`}
            onClick={() => setPick(pick === b.key ? null : b.key)}
            className="flex h-full min-h-0 min-w-0 flex-1 flex-col justify-end"
          >
            <span
              className={`block w-full rounded-t-[4px] ${b.today ? 'bg-pri' : 'bg-sec'} ${pick && pick !== b.key ? 'opacity-40' : ''}`}
              style={{ height: Math.max(b.value > 0 ? 3 : 0, (b.value / max) * H) }}
            />
          </button>
        ))}
      </div>
      <div className="mt-1.5 flex" style={{ gap: range === 'week' ? 8 : 2 }}>
        {list.map((b) => (
          <span key={b.key} className={`min-w-0 flex-1 overflow-visible whitespace-nowrap text-center text-[11px] font-bold ${b.today ? 'text-ink' : 'text-mut'}`}>{b.label}</span>
        ))}
      </div>
    </div>
  )
}

export default function StepsPage() {
  const [range, setRange] = useState<Range>('week')
  const { connected, data, goal, err, connect } = useSteps(DAYS.half)
  const top = <><TopBack to="/client/progress" /><TopTitle>{t('Steps')}</TopTitle></>
  if (!healthPossible()) {
    return <Screen top={top}><p className={`${card} text-sm text-mut`}>{t('Steps come from Apple Health, so they are only in the PockFit iPhone app.')}</p></Screen>
  }
  if (!connected) return <Screen top={top}><ConnectCard onConnect={connect} err={err} /></Screen>
  if (!data) return <Screen top={top}>{err ? <p className={errorBox}>{err}</p> : <p className="text-sm text-mut">{t('Loading…')}</p>}</Screen>

  const today = data[data.length - 1]?.steps ?? 0
  const shown = data.slice(-DAYS[range])
  const best = past(shown).reduce<Day | null>((b, d) => (!b || d.steps > b.steps ? d : b), null)
  const goalDays = shown.filter((d) => d.steps >= goal).length
  const left = Math.max(0, goal - today)
  return (
    <Screen top={top}>
      <div className={`${card} flex flex-col items-center gap-2`}>
        <StepRing value={today} goal={goal} size={176} stroke={16}>
          <span className="big text-[34px] leading-none tabular-nums">{fmt(today)}</span>
          <span className="mt-1 text-sm text-mut">{t('of {n} today', { n: fmt(goal) })}</span>
        </StepRing>
        <p className="text-sm font-semibold text-mut">
          {left > 0 ? t('{n} to go · about {km} km today', { n: fmt(left), km: km(today) }) : t('Goal reached 🎉 · about {km} km today', { km: km(today) })}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[
          [t('Average'), fmt(average(shown)), t('a day')],
          [t('Best'), best ? fmt(best.steps) : '—', best ? fmtDate(parseLocalDate(best.day), { month: 'short', day: 'numeric' }) : ''],
          [t('Goal days'), `${goalDays} / ${shown.length}`, range === 'week' ? t('7 days') : range === 'month' ? t('30 days') : t('6 months')],
        ].map(([l, v, sub]) => (
          <div key={l} className="sk-card rounded-[14px] bg-card p-3 text-center">
            <p className="text-xs font-bold text-mut">{l}</p>
            <p className="big mt-0.5 text-[19px] tabular-nums">{v}</p>
            <p className="truncate text-xs text-mut">{sub}</p>
          </div>
        ))}
      </div>
      <div className={`${card} flex flex-col gap-4`}>
        <Segmented<Range> options={[{ value: 'week', label: t('Week') }, { value: 'month', label: t('Month') }, { value: 'half', label: t('6 months') }]} value={range} onChange={setRange} />
        <StepBars key={range} range={range} days={shown} goal={goal} />
        <p className="text-[13px] text-mut">
          {t('Steps come from Apple Health. The goal is your Steps habit goal, or 10,000.')}{' '}
          <Link to="/client" className={link}>{t('Habits')}</Link>
        </p>
      </div>
      {err && <p className={errorBox}>{err}</p>}
    </Screen>
  )
}
