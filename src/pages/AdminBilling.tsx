import { useEffect, useState, type ReactNode } from 'react'
import { gel, LEVELS, priceOf } from '../lib/billing'
import { fmtDate, localDate } from '../lib/date'
import { t } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { btnSecondary, btnSmall, card, errorBox, hint, input, label, pillOff, pillOn } from '../styles'
import { Chip, Icon } from '../ui'

// Admin → Billing (88_admin_billing.sql, docs/BILLING_PLAN.md 5.1 and 5.2): totals, every approved coach with
// their billing state, and for one coach: free time, trial, founding price, personal discount.
// Billing facts only: the admin sees how many clients a coach has, never the clients' data.

type Row = {
  id: string; full_name: string | null; email: string | null; coach_since: string; billing_on: boolean; has_row: boolean
  state: 'free' | 'trial' | 'active' | 'cancelled' | 'past_due' | 'locked'; ends_at: string | null; days_left: number | null
  founding: boolean; plan: 'monthly' | 'yearly' | null; active_clients: number; peak_clients: number; level: number
  paid_level: number | null; next_level: number; discount_pct: number | null; discount_months: number | null; last_code: string | null
  free_forever: boolean; trial_ends: string | null; paid_until: string | null; free_until: string | null
}
type Filter = 'all' | 'paying' | 'trial' | 'problem' | 'free'

const day = (iso: string | null) => (iso ? fmtDate(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
// what the coach pays a month (a yearly plan counts as a twelfth), with the founding price and a personal discount
const monthly = (r: Row) => {
  const level = r.paid_level ?? r.level
  const base = r.plan === 'yearly' ? priceOf(level, 'yearly', r.founding) / 12 : priceOf(level, 'monthly', r.founding)
  return base * (1 - (r.discount_pct ?? 0) / 100)
}
const isProblem = (r: Row) => r.state === 'past_due' || r.state === 'locked' || (r.state === 'trial' && (r.days_left ?? 99) <= 3)

function stateChip(r: Row) {
  if (r.state === 'active') return <Chip tone="ok">{t('Active')}</Chip>
  if (r.state === 'trial') return <Chip tone="sec">{t('Trial · {n} days', { n: r.days_left ?? 0 })}</Chip>
  if (r.state === 'cancelled') return <Chip tone="warn">{t('Cancelled')}</Chip>
  if (r.state === 'past_due') return <Chip tone="danger">{t('Card failed')}</Chip>
  if (r.state === 'locked') return <Chip>{t('Locked')}</Chip>
  return <Chip tone="ok">{r.has_row && !r.free_forever ? t('Free') : t('Free forever')}</Chip>
}

function Tile({ n, l, accent = false }: { n: ReactNode; l: string; accent?: boolean }) {
  return (
    <div className="rounded-[14px] bg-field p-3">
      <p className={`text-[22px] font-extrabold leading-none tabular-nums ${accent ? 'text-pri-ink' : ''}`}>{n}</p>
      <p className="mt-1 text-[12px] font-semibold text-mut">{l}</p>
    </div>
  )
}

export default function AdminBilling() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    supabase.rpc('admin_billing').then(({ data, error }) => {
      if (error) return setErr(error.message)
      setErr('')
      setRows((data as Row[]) ?? [])
    })
  }, [tick])

  const all = rows ?? []
  const open = all.find((r) => r.id === openId)
  if (open) return <OneCoach r={open} onBack={() => setOpenId('')} onChange={() => setTick((n) => n + 1)} />

  const paying = all.filter((r) => r.state === 'active' || r.state === 'past_due')
  const trial = all.filter((r) => r.state === 'trial')
  const free = all.filter((r) => r.state === 'free')
  const problem = all.filter(isProblem)
  const search = q.trim().toLowerCase()
  const shown = (filter === 'paying' ? paying : filter === 'trial' ? trial : filter === 'problem' ? problem : filter === 'free' ? free : all)
    .filter((r) => !search || (r.full_name ?? '').toLowerCase().includes(search) || (r.email ?? '').toLowerCase().includes(search))
  const filters: [Filter, string, number][] = [['all', 'All', all.length], ['paying', 'Paying', paying.length], ['trial', 'Trial', trial.length], ['problem', 'Needs attention', problem.length], ['free', 'Free', free.length]]

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div>
        <p className="font-extrabold">{t('Billing')}</p>
        <p className={hint}>{all.some((r) => r.billing_on) ? t('Who pays what. Billing facts only, never client data.') : t('The Billing switch is off (Updates → Launch): coaches see nothing yet. You can prepare free time, trials and prices here.')}</p>
      </div>
      {err && <p className={errorBox}>{err}</p>}
      <div className="grid grid-cols-3 gap-2">
        <Tile n={paying.length} l={t('paying')} />
        <Tile n={trial.length} l={t('in trial')} />
        <Tile n={trial.filter((r) => (r.days_left ?? 99) <= 7).length} l={t('trial ends this week')} accent />
        <Tile n={free.length} l={t('free')} />
        <Tile n={gel(paying.filter((r) => r.state === 'active').reduce((sum, r) => sum + monthly(r), 0))} l={t('per month')} />
        <Tile n={all.filter((r) => r.state === 'cancelled').length} l={t('cancelled')} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {filters.map(([k, l, n]) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`${filter === k ? pillOn : pillOff} h-9 px-3 text-[12.5px]`}>{t(l)} {n}</button>
        ))}
      </div>
      <input aria-label={t('Search coach by name or email')} className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search coach by name or email')} />
      {!rows && !err && <p className="text-sm text-mut">{t('Loading…')}</p>}
      {rows && shown.length === 0 && <p className="text-sm text-mut">{t('No coaches here.')}</p>}
      {shown.map((r) => (
        <button key={r.id} type="button" onClick={() => setOpenId(r.id)} className="flex items-center gap-3 border-t border-line pt-3 text-left first:border-t-0">
          <span className="min-w-0 flex-1">
            <b className="block truncate">{r.full_name || '—'}</b>
            <span className="block truncate text-[13px] tabular-nums text-mut">
              {r.active_clients === 1 ? t('1 client') : t('{n} clients', { n: r.active_clients })} · L{r.paid_level ?? r.level}
              {r.state === 'active' || r.state === 'past_due' || r.state === 'cancelled' ? ` · ${gel(monthly(r))}${t('/mo')}` : ''}
              {r.founding ? ` · ${t('founding')}` : ''}
              {r.ends_at ? ` · ${day(r.ends_at)}` : ''}
            </span>
          </span>
          {stateChip(r)}
          <Icon name="next" className="h-5 w-5 flex-none text-mut" />
        </button>
      ))}
    </div>
  )
}

function Line({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-sm last:border-b-0">
      <span className="text-mut">{k}</span>
      <span className="text-right font-semibold tabular-nums">{v}</span>
    </div>
  )
}

function OneCoach({ r, onBack, onChange }: { r: Row; onBack: () => void; onChange: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [until, setUntil] = useState('')
  const [pct, setPct] = useState('')
  const [months, setMonths] = useState('')
  const [trialDays, setTrialDays] = useState('14')
  const [exactDays, setExactDays] = useState('')

  const run = async (fn: string, args: Record<string, unknown>, done: string, sure?: string) => {
    if (sure && !window.confirm(sure)) return
    setBusy(true)
    setErr('')
    setMsg('')
    const { error } = await supabase.rpc(fn, { coach: r.id, ...args })
    setBusy(false)
    if (error) return setErr(t(error.message))
    setMsg(done)
    onChange()
  }
  const name = r.full_name || r.email || ''
  const level = r.paid_level ?? r.level
  const small = `${btnSmall} disabled:opacity-60`

  return (
    <>
      <div className={`${card} flex flex-col gap-3`}>
        <button type="button" onClick={onBack} className="flex h-10 items-center gap-1 self-start text-sm font-bold text-pri-ink">
          <Icon name="back" className="h-4 w-4" /> {t('All coaches')}
        </button>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[17px] font-extrabold">{r.full_name || '—'}</p>
            <p className="truncate text-sm text-mut">{r.email ?? ''} · {t('coach since {date}', { date: day(r.coach_since) })}</p>
          </div>
          {stateChip(r)}
        </div>
        {!r.billing_on && <p className={hint}>{t('Billing is switched off for this coach: they see none of this yet.')}</p>}
        <div>
          <Line k={t('Level')} v={`${level} · ${t('{n} clients', { n: LEVELS[level - 1].clients.replace('-', '–') })} · ${gel(priceOf(level, 'monthly', r.founding))}${t('/mo')}`} />
          <Line k={t('Active clients')} v={t('{n} (most this period {max})', { n: r.active_clients, max: r.peak_clients })} />
          {r.next_level !== level && <Line k={t('Next payment level')} v={r.next_level} />}
          {r.trial_ends && <Line k={t('Trial ends')} v={day(r.trial_ends)} />}
          {r.paid_until && <Line k={t('Paid until')} v={day(r.paid_until)} />}
          {r.free_until && <Line k={t('Free until')} v={day(r.free_until)} />}
          {r.free_forever && <Line k={t('Free time')} v={t('Forever')} />}
          {!r.has_row && <Line k={t('Billing record')} v={t('None (free forever, approved before billing)')} />}
          <Line k={t('Founding price')} v={r.founding ? t('Yes · 30% off for life') : t('No')} />
          <Line k={t('Discount')} v={r.discount_pct ? (r.discount_months ? t('{pct}% off for {n} months', { pct: r.discount_pct, n: r.discount_months }) : t('{pct}% off for life', { pct: r.discount_pct })) : '—'} />
          <Line k={t('Code used')} v={r.last_code ?? '—'} />
        </div>
      </div>

      <div className={`${card} flex flex-col gap-3`}>
        <p className="text-[17px] font-extrabold">{t('Give something')}</p>
        {err && <p className={errorBox}>{err}</p>}
        {msg && <p className="rounded-[12px] bg-ok-soft px-3 py-2.5 text-sm font-semibold text-ok-ink">{msg}</p>}

        {!r.has_row ? (
          <>
            <p className={hint}>{t('This coach is free forever. To make them a normal coach with a trial and a plan, start a trial. This cannot be undone here.')}</p>
            <div>
              <label htmlFor="ab-trial" className={label}>{t('Trial length (days)')}</label>
              <div className="grid grid-cols-[6rem_1fr] gap-2">
                <input id="ab-trial" className={`${input} text-center`} inputMode="numeric" value={trialDays} onChange={(e) => setTrialDays(e.target.value.replace(/\D/g, '').slice(0, 3))} />
                <button type="button" disabled={busy || !trialDays} className={`${btnSecondary} h-[50px]`}
                  onClick={() => run('admin_set_trial', { days: parseInt(trialDays, 10) }, t('Trial started.'), t('Start a trial of {n} days for {name}? They stop being free forever.', { n: trialDays, name }))}>
                  {t('Start trial')}
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div>
              <p className={label}>{t('Free time')}</p>
              <p className={`${hint} mb-2`}>{t('Added after the trial, paid or free time that is already running.')}</p>
              <div className="flex flex-wrap gap-2">
                {[[7, '+7 days'], [30, '+1 month'], [90, '+3 months']].map(([d, l]) => (
                  <button key={d} type="button" disabled={busy} className={small} onClick={() => run('admin_give_free', { days: d }, t('Free time added.'))}>{t(l as string)}</button>
                ))}
                <button type="button" disabled={busy || r.free_forever} className={small}
                  onClick={() => run('admin_give_free', { forever: true }, t('Free forever.'), t('Make {name} free forever?', { name }))}>
                  {t('Forever')}
                </button>
              </div>
              <div className="mt-2 flex gap-2">
                <input aria-label={t('Free until a date')} type="date" min={localDate()} className={`${input} min-w-0 flex-1`} value={until} onChange={(e) => setUntil(e.target.value)} />
                <button type="button" disabled={busy || !until} className={`${small} flex-none`} onClick={() => run('admin_give_free', { until }, t('Free time added.'))}>{t('Until this date')}</button>
              </div>
              {(r.free_until || r.free_forever) && (
                <button type="button" disabled={busy} className="mt-2 h-10 text-sm font-bold text-danger"
                  onClick={() => run('admin_remove_free', {}, t('Free time removed.'), t('Remove the free time of {name}?', { name }))}>
                  {t('Remove free time')}
                </button>
              )}
            </div>

            <div>
              <p className={label}>{t('Trial')}</p>
              <div className="flex flex-wrap gap-2">
                {[7, 14, 30].map((d) => (
                  <button key={d} type="button" disabled={busy} className={small} onClick={() => run('admin_set_trial', { days: d }, t('Trial extended.'))}>{t('+{n} days', { n: d })}</button>
                ))}
              </div>
              {/* set the trial exactly (fix a mistake, or end it now with 0) */}
              <p className={`${hint} mb-2 mt-3`}>{t('Or set it exactly: the trial ends this many days from now (0 = ends now).')}</p>
              <div className="grid grid-cols-[6rem_1fr] gap-2">
                <input aria-label={t('Days from now')} className={`${input} text-center`} inputMode="numeric" value={exactDays} placeholder="14" onChange={(e) => setExactDays(e.target.value.replace(/\D/g, '').slice(0, 3))} />
                <button type="button" disabled={busy || exactDays === ''} className={`${btnSecondary} h-[50px]`}
                  onClick={() => run('admin_set_trial', { days: parseInt(exactDays, 10), exact: true }, t('Trial set.'), t('Set the trial of {name} to end in {n} days?', { name, n: exactDays }))}>
                  {t('Set trial')}
                </button>
              </div>
            </div>

            <div>
              <p className={label}>{t('Founding price')}</p>
              <button type="button" disabled={busy} className={`${small} ${r.founding ? 'text-danger' : ''}`}
                onClick={() => run('admin_set_founding', { on_off: !r.founding }, r.founding ? t('Founding price removed.') : t('Founding price given.'))}>
                {r.founding ? t('Remove founding price') : t('Give founding price (30% off for life)')}
              </button>
            </div>

            <div>
              <p className={label}>{t('Personal discount')}</p>
              <div className="grid grid-cols-2 gap-2">
                <input aria-label={t('Discount %')} className={input} inputMode="numeric" value={pct} placeholder={t('Discount %')} onChange={(e) => setPct(e.target.value.replace(/\D/g, '').slice(0, 3))} />
                <input aria-label={t('For how many months')} className={input} inputMode="numeric" value={months} placeholder={t('Months (empty = for life)')} onChange={(e) => setMonths(e.target.value.replace(/\D/g, '').slice(0, 3))} />
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={busy || !pct} className={small}
                  onClick={() => run('admin_set_discount', { pct: parseInt(pct, 10), months: months ? parseInt(months, 10) : null }, t('Discount saved.'))}>
                  {t('Save discount')}
                </button>
                {r.discount_pct && (
                  <button type="button" disabled={busy} className={`${small} text-danger`} onClick={() => run('admin_set_discount', { pct: null, months: null }, t('Discount removed.'))}>{t('Remove discount')}</button>
                )}
              </div>
            </div>
          </>
        )}
        <p className={hint}>{t('Every action is written to the admin log. Refunds are done in the dashboard of the payment company.')}</p>
      </div>
    </>
  )
}
