import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { Navigate, useNavigate } from 'react-router-dom'
import { disablePush } from '../lib/push'
import { currentUser, supabase } from '../lib/supabase'
import { btn, btnSecondary, btnSmall, card, errorBox, input, pillOff, pillOn } from '../styles'
import { Chip, Icon, Loading, PageTitle, PlateLoader } from '../ui'
import { t } from '../lib/i18n'
import { experienceLabel } from '../lib/coachApply'
import AdminExercises from './AdminExercises'
import AdminCodes from './AdminCodes'
import AdminShop from './AdminShop'
import AdminBilling from './AdminBilling'
import AdminWaitlist from './AdminWaitlist'
import AdminFoods from './AdminFoods'
import AdminUpdates from './AdminUpdates'
import AdminReviews from './AdminReviews'
import AdminAppRatings from './AdminAppRatings'
import { FEATURES } from '../lib/features'
import { SOURCE_NAMES } from '../lib/source'
import { fmtDate } from '../lib/date'

// Admin panel (40_admin_access.sql). Only accounts in the admins table get in; the database checks
// is_admin() again for every admin action, so this page check is not the only protection.
export function AdminGuard({ children }: { children: React.ReactNode }) {
  const [state, setState] = useKept<'loading' | 'ok' | 'no'>('Admin.AdminGuard.state', 'loading')
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return setState('no')
      // a bad connection is asked once more before sending the admin to the log-in page (bug 2026-11-13)
      let res = await supabase.rpc('is_admin')
      if (res.error) res = await supabase.rpc('is_admin')
      setState(res.data === true ? 'ok' : 'no')
    })
  }, [])
  if (state === 'loading') return <Loading />
  if (state === 'no') return <Navigate to="/login" replace />
  return <>{children}</>
}

export default function Admin() {
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  // approving in "New coaches" reloads the coaches list
  const [tick, setTick] = useState(0)
  // the open tab is remembered on this device
  const [tab, setTab] = useState<Tab>(() => {
    try {
      const saved = localStorage.getItem('adminTab') as Tab | null
      return saved && TABS.some(([k]) => k === saved) ? saved : 'home'
    } catch {
      return 'home'
    }
  })
  const pickTab = (k: Tab) => {
    setTab(k)
    window.scrollTo(0, 0)
    try {
      localStorage.setItem('adminTab', k)
    } catch { /* private mode */ }
  }

  useEffect(() => {
    currentUser().then((u) => setEmail(u?.email ?? ''))
  }, [])

  const logout = async () => {
    await disablePush()
    await supabase.auth.signOut()
    nav('/login')
  }

  const changed = () => setTick((n) => n + 1)
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 bg-page px-4 py-6">
      <div>
        <PageTitle right={<button type="button" onClick={logout} className={btnSmall}>{t('Log out')}</button>}>{t('Admin panel')}</PageTitle>
        <p className="truncate text-sm text-mut">{t('Signed in as')} {email}</p>
      </div>
      {/* one section at a time; the tabs stay at the top while scrolling */}
      <div className="sticky top-0 z-10 -mx-4 bg-page px-4 py-2">
        <div className="flex gap-1.5 overflow-x-auto">
          {TABS.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => pickTab(k)} className={`${tab === k ? pillOn : pillOff} flex-none px-3`}>{t(l)}</button>
          ))}
        </div>
      </div>
      {tab === 'home' && (
        <>
          <Overview tick={tick} />
          <NewCoaches onChange={changed} />
        </>
      )}
      {tab === 'coaches' && <CoachesList tick={tick} onChange={changed} />}
      {tab === 'clients' && <ClientsSearch onChange={changed} />}
      {tab === 'exercises' && <AdminExercises />}
      {tab === 'foods' && <AdminFoods />}
      {tab === 'reviews' && (
        <>
          <AdminAppRatings />
          <AdminReviews />
        </>
      )}
      {tab === 'shop' && <AdminShop />}
      {tab === 'billing' && <AdminBilling />}
      {tab === 'codes' && <AdminCodes />}
      {tab === 'waitlist' && <AdminWaitlist />}
      {tab === 'updates' && <AdminUpdates />}
      {tab === 'log' && <AdminLog tick={tick} />}
    </div>
  )
}

type Tab = 'home' | 'coaches' | 'clients' | 'reviews' | 'exercises' | 'foods' | 'shop' | 'billing' | 'codes' | 'waitlist' | 'updates' | 'log'
const TABS: [Tab, string][] = [['home', 'Home'], ['coaches', 'Coaches'], ['clients', 'Clients'], ['reviews', 'Reviews'], ['exercises', 'Exercises'], ['foods', 'Foods'], ['shop', 'Programs'], ['billing', 'Billing'], ['codes', 'Codes'], ['waitlist', 'Waitlist'], ['updates', 'Updates'], ['log', 'Log']]

type Coach = {
  id: string; full_name: string; email: string; coach_status: string; created_at: string; clients: number
  experience: string | null; has_certificate: boolean | null; certificate: string | null; social_link: string | null
  last_sign_in_at: string | null; invited: number; programs: number; workouts_7d: number; blocked: boolean; phone?: string | null
}

const when = (iso: string | null) => (iso ? fmtDate(new Date(iso), { month: 'short', day: 'numeric', year: 'numeric' }) : '—')
const statusChip = (s: string) =>
  s === 'approved' ? <Chip tone="ok">{t('Approved')}</Chip> : s === 'rejected' ? <Chip tone="warn">{t('Rejected')}</Chip> : <Chip>{t('Waiting')}</Chip>

// the coach's sign-up answers (experience, certificate, link)
function Answers({ c }: { c: Coach }) {
  return (
    <div className="rounded-[12px] bg-field p-3 text-sm">
      {c.experience ? (
        <>
          <p><span className="text-mut">{t('Experience:')}</span> <b>{experienceLabel(c.experience)}</b></p>
          <p>
            <span className="text-mut">{t('Certificate:')}</span>{' '}
            <b>{c.has_certificate ? c.certificate || t('Yes') : t('No')}</b>
          </p>
          <p className="truncate">
            <span className="text-mut">{t('Link:')}</span>{' '}
            {c.social_link ? <a href={linkHref(c.social_link)} target="_blank" rel="noopener noreferrer" className="font-bold text-pri-ink underline">{c.social_link}</a> : '—'}
          </p>
          <p>
            <span className="text-mut">{t('Phone:')}</span>{' '}
            {c.phone ? <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="font-bold text-pri-ink underline">{c.phone}</a> : '—'}
          </p>
        </>
      ) : (
        <p className="text-mut">{t('No answers (signed up before the questions).')}</p>
      )}
    </div>
  )
}

// a typed link like instagram.com/x opens as https://instagram.com/x
const linkHref = (v: string) => (/^https?:\/\//i.test(v) ? v : `https://${v}`)

// coaches who signed up and wait for approval; rejected ones can be approved later
function NewCoaches({ onChange }: { onChange: () => void }) {
  const [list, setList] = useKept<Coach[]>('Admin.NewCoaches.list', [])
  const [loaded, setLoaded] = useKept('Admin.NewCoaches.loaded', false)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const run = async () => {
      const { data, error } = await supabase.rpc('admin_coaches', { status_filter: null })
      if (error) setErr(error.message)
      setList(((data as Coach[]) ?? []).filter((c) => c.coach_status !== 'approved'))
      setLoaded(true)
    }
    run()
  }, [tick])

  const setStatus = async (c: Coach, status: 'approved' | 'rejected') => {
    setBusy(c.id)
    setErr('')
    const { error } = await supabase.rpc('admin_set_coach_status', { coach: c.id, status })
    setBusy(null)
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    setTick((n) => n + 1)
    onChange()
  }

  const pending = list.filter((c) => c.coach_status === 'pending')
  const rejected = list.filter((c) => c.coach_status === 'rejected')
  const day = (iso: string) => fmtDate(new Date(iso), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

  const row = (c: Coach) => (
    <div key={c.id} className="flex flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-extrabold">{c.full_name || t('(no name)')}</p>
          <p className="truncate text-sm text-mut">{c.email}</p>
          <p className="text-xs text-mut">{t('Signed up {date}', { date: day(c.created_at) })}</p>
        </div>
        {c.coach_status === 'rejected' ? <Chip tone="warn">{t('Rejected')}</Chip> : <Chip>{t('Waiting')}</Chip>}
      </div>
      <Answers c={c} />
      <div className="grid grid-cols-2 gap-2">
        {c.coach_status === 'pending' ? (
          <button type="button" disabled={busy === c.id} onClick={() => setStatus(c, 'rejected')} className={btnSecondary}>{t('Reject')}</button>
        ) : (
          <span />
        )}
        <button type="button" disabled={busy === c.id} onClick={() => setStatus(c, 'approved')} className={`${btn} h-11`}>{t('Approve')}</button>
      </div>
    </div>
  )

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center justify-between">
        <p className="font-extrabold">{t('New coaches')}</p>
        {pending.length > 0 && <Chip tone="sec">{t('{n} waiting', { n: pending.length })}</Chip>}
      </div>
      {err && <p className={errorBox}>{err}</p>}
      {!loaded ? (
        <PlateLoader />
      ) : pending.length === 0 ? (
        <p className="text-sm text-mut">{t('No new coaches waiting.')}</p>
      ) : (
        pending.map(row)
      )}
      {rejected.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-bold text-mut">{t('Rejected ({n})', { n: rejected.length })}</summary>
          <div className="mt-3 flex flex-col gap-3">{rejected.map(row)}</div>
        </details>
      )}
    </div>
  )
}

// every coach: search, filter by status, tap for details (counts only, no clients' private data)
function CoachesList({ tick, onChange }: { tick: number; onChange: () => void }) {
  const [list, setList] = useKept<Coach[]>('Admin.CoachesList.list', [])
  const [loaded, setLoaded] = useKept('Admin.CoachesList.loaded', false)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all')
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    const run = async () => {
      const { data, error } = await supabase.rpc('admin_coaches', { status_filter: null })
      if (error) setErr(error.message)
      setList((data as Coach[]) ?? [])
      setLoaded(true)
    }
    run()
  }, [tick])

  const query = q.trim().toLowerCase()
  const shown = list.filter((c) =>
    (filter === 'all' || c.coach_status === filter) &&
    (!query || c.full_name.toLowerCase().includes(query) || c.email.toLowerCase().includes(query)))
  const count = (f: string) => (f === 'all' ? list.length : list.filter((c) => c.coach_status === f).length)
  const filters: ['all' | 'approved' | 'pending' | 'rejected', string][] = [['all', 'All'], ['approved', 'Approved'], ['pending', 'Waiting'], ['rejected', 'Rejected']]

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <p className="font-extrabold">{t('Coaches')}</p>
      <label className="flex h-11 items-center gap-2 rounded-[14px] border border-line bg-field px-3 text-mut">
        <Icon name="search" className="h-5 w-5 flex-none" />
        <span className="sr-only">{t('Search by name or email')}</span>
        <input className="h-full min-w-0 flex-1 bg-transparent text-ink placeholder:text-mut focus:outline-none" placeholder={t('Search by name or email')} value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-1.5">
        {filters.map(([f, l]) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`${filter === f ? pillOn : pillOff} px-3`}>
            {t(l)} {count(f)}
          </button>
        ))}
      </div>
      {err && <p className={errorBox}>{err}</p>}
      {!loaded ? (
        <PlateLoader />
      ) : shown.length === 0 ? (
        <p className="text-sm text-mut">{t('No coaches here.')}</p>
      ) : (
        <div className="flex flex-col">
          {shown.map((c) => {
            const isOpen = open === c.id
            return (
              <div key={c.id} className="border-t border-line py-2.5 first:border-t-0">
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)} className="flex w-full items-center gap-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold">{c.full_name || t('(no name)')}</span>
                    <span className="block truncate text-sm text-mut">{c.email}</span>
                    <span className="block text-xs text-mut">
                      {t('{n} clients', { n: c.clients })} · {t('Last login {date}', { date: when(c.last_sign_in_at) })}
                    </span>
                  </span>
                  {c.blocked ? <Chip tone="warn">{t('Blocked')}</Chip> : statusChip(c.coach_status)}
                  <Icon name={isOpen ? 'up' : 'down'} className="h-5 w-5 flex-none text-mut" />
                </button>
                {isOpen && (
                  <div className="mt-2.5 flex flex-col gap-2">
                    <div className="grid grid-cols-2 gap-2 text-sm">
                      {[
                        [t('Active clients'), c.clients],
                        [t('Invited, not joined'), c.invited],
                        [t('Programs'), c.programs],
                        [t('Workouts in 7 days'), c.workouts_7d],
                      ].map(([l, v]) => (
                        <div key={String(l)} className="rounded-[12px] bg-field p-2.5">
                          <p className="text-xs text-mut">{l}</p>
                          <p className="text-lg font-extrabold tabular-nums">{v}</p>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-mut">
                      {t('Signed up {date}', { date: when(c.created_at) })} · {t('Last login {date}', { date: when(c.last_sign_in_at) })}
                    </p>
                    <Answers c={c} />
                    <AccountActions id={c.id} email={c.email} blocked={c.blocked} kind="coach" onDone={onChange} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// block / unblock, and delete a test account (43_block_accounts.sql); each asks first
function AccountActions({ id, email, blocked, kind, onDone }: { id: string; email: string; blocked: boolean; kind: 'coach' | 'client'; onDone: () => void }) {
  const [ask, setAsk] = useState<'block' | 'delete' | null>(null)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true)
    setErr('')
    const { error } = await fn()
    setBusy(false)
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    setAsk(null)
    setTyped('')
    onDone()
  }

  if (ask === 'block') {
    return (
      <div className="flex flex-col gap-2 rounded-[12px] bg-field p-3">
        <p className="text-sm font-bold">
          {kind === 'coach'
            ? t('Block {email}? They are logged out and cannot log in. Their clients keep their access and history.', { email })
            : t('Block {email}? They are logged out and cannot log in. Nothing is deleted.', { email })}
        </p>
        {err && <p className={errorBox}>{err}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setAsk(null)} className={btnSecondary}>{t('Cancel')}</button>
          <button type="button" disabled={busy} onClick={() => run(() => supabase.rpc('admin_set_blocked', { target: id, block: true }))} className={`${btn} h-11`}>{t('Block')}</button>
        </div>
      </div>
    )
  }
  if (ask === 'delete') {
    return (
      <div className="flex flex-col gap-2 rounded-[12px] bg-field p-3">
        <p className="text-sm font-bold text-danger">{t('Delete {email} for good? Only for test accounts. This cannot be undone.', { email })}</p>
        <label htmlFor={`del-${id}`} className="text-xs text-mut">{t('Type DELETE to confirm')}</label>
        <input id={`del-${id}`} className={input} autoCapitalize="characters" value={typed} onChange={(e) => setTyped(e.target.value)} />
        {err && <p className={errorBox}>{err}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { setAsk(null); setTyped('') }} className={btnSecondary}>{t('Cancel')}</button>
          <button type="button" disabled={busy || typed.trim() !== 'DELETE'} onClick={() => run(() => supabase.rpc('admin_delete_account', { target: id }))} className="flex h-11 items-center justify-center rounded-[14px] bg-danger font-extrabold text-white disabled:opacity-40">{t('Delete')}</button>
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {err && <p className={errorBox}>{err}</p>}
      <div className="flex flex-wrap gap-2">
        {blocked ? (
          <button type="button" disabled={busy} onClick={() => run(() => supabase.rpc('admin_set_blocked', { target: id, block: false }))} className={btnSmall}>{t('Unblock')}</button>
        ) : (
          <button type="button" onClick={() => setAsk('block')} className={btnSmall}>{t('Block')}</button>
        )}
        <button type="button" onClick={() => setAsk('delete')} className={`${btnSmall} text-danger`}>{t('Delete test account')}</button>
      </div>
    </div>
  )
}

type ClientRow = { id: string; full_name: string; email: string; coach_name: string | null; link_status: string | null; blocked: boolean; last_sign_in_at: string | null; created_at: string }

// all client accounts, newest first (57_admin_clients_list.sql), 30 at a time; 2+ letters search by
// name or email. Tap one to block or delete it (no private data).
function ClientsSearch({ onChange }: { onChange: () => void }) {
  const [q, setQ] = useState('')
  const [list, setList] = useState<ClientRow[]>([])
  const [loaded, setLoaded] = useState(false)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [limit, setLimit] = useState(30)

  useEffect(() => {
    const search = q.trim().length >= 2 ? q.trim() : ''
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.rpc('admin_clients_list', { search })
      setErr(error ? error.message : '')
      setList((data as ClientRow[]) ?? [])
      setLoaded(true)
    }, search ? 300 : 0)
    return () => clearTimeout(timer)
  }, [q, tick])

  const shown = list.slice(0, limit)
  const status = (c: ClientRow) =>
    c.coach_name ? t('Coach {name}', { name: c.coach_name }) : c.link_status === 'invited' ? t('Asked to restart') : t('No coach')
  return (
    <div className={`${card} flex flex-col gap-3`}>
      <p className="font-extrabold">{t('Clients')}</p>
      <label className="flex h-11 items-center gap-2 rounded-[14px] border border-line bg-field px-3 text-mut">
        <Icon name="search" className="h-5 w-5 flex-none" />
        <span className="sr-only">{t('Search clients by name or email')}</span>
        <input className="h-full min-w-0 flex-1 bg-transparent text-ink placeholder:text-mut focus:outline-none" placeholder={t('Search clients by name or email')} value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {err && <p className={errorBox}>{err}</p>}
      {loaded && !err && (
        <p className="text-sm text-mut">{q.trim().length >= 2 ? t('{n} found', { n: list.length }) : t('{n} client accounts, newest first', { n: list.length })}</p>
      )}
      {!loaded ? null : shown.length === 0 ? (
        <p className="text-sm text-mut">{t('No clients found.')}</p>
      ) : (
        <div className="flex flex-col">
          {shown.map((c) => {
            const isOpen = open === c.id
            return (
              <div key={c.id} className="border-t border-line py-2.5 first:border-t-0">
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)} className="flex w-full items-center gap-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold">{c.full_name || t('(no name)')}</span>
                    <span className="block truncate text-sm text-mut">{c.email}</span>
                    <span className="block truncate text-xs text-mut">{status(c)} · {t('Last login {date}', { date: when(c.last_sign_in_at) })}</span>
                  </span>
                  {c.blocked && <Chip tone="warn">{t('Blocked')}</Chip>}
                  <Icon name={isOpen ? 'up' : 'down'} className="h-5 w-5 flex-none text-mut" />
                </button>
                {isOpen && (
                  <div className="mt-2.5">
                    <AccountActions id={c.id} email={c.email} blocked={c.blocked} kind="client" onDone={() => { setTick((n) => n + 1); onChange() }} />
                  </div>
                )}
              </div>
            )
          })}
          {list.length > shown.length && (
            <button type="button" onClick={() => setLimit((n) => n + 30)} className="mt-2 h-10 text-sm font-extrabold text-pri-ink">
              {t('Show more ({n} left)', { n: list.length - shown.length })}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// the numbers at a glance (97_admin_stats_periods.sql); counts only, no private data
type PeriodNums = Record<'active' | 'coaches_active' | 'new_coaches' | 'new_clients' | 'workouts' | 'foods' | 'messages' | 'checkins', number>
type Stats = Record<'coaches_approved' | 'coaches_waiting' | 'coaches_blocked' | 'client_accounts' | 'clients_active' | 'clients_invited', number> & {
  now: PeriodNums
  before: PeriodNums | null
}
type Period = 'today' | '7d' | '30d' | 'year' | 'all'
const PERIODS: [Period, string, string][] = [
  ['today', 'Today', 'vs yesterday at this time'],
  ['7d', '7 days', 'vs the 7 days before'],
  ['30d', '30 days', 'vs the 30 days before'],
  ['year', 'Year', 'vs the year before'],
  ['all', 'All time', ''],
]

function Overview({ tick }: { tick: number }) {
  const [period, setPeriod] = useKept<Period>('Admin.Overview.period', '7d')
  const [all, setAll] = useKept<Partial<Record<Period, Stats>>>('Admin.Overview.stats', {})
  const [err, setErr] = useState('')
  const s = all[period]

  useEffect(() => {
    const run = async () => {
      setErr('')
      const { data, error } = await supabase.rpc('admin_stats', { period })
      if (error) return setErr(error.message)
      setAll((a) => ({ ...a, [period]: data as Stats }))
    }
    run()
  }, [tick, period])

  const tile = (label: string, value: number | undefined, tone = '', before?: number) => {
    const diff = value === undefined || before === undefined ? 0 : value - before
    return (
      <div key={label} className="rounded-[12px] bg-field p-2.5">
        <p className={`text-xl font-extrabold tabular-nums ${tone}`}>{value ?? '—'}</p>
        <p className="text-xs leading-tight text-mut">{label}</p>
        {diff !== 0 && (
          <p className={`mt-1 text-xs font-bold tabular-nums ${diff > 0 ? 'text-ok-ink' : 'text-pri-ink'}`}>
            {diff > 0 ? '▲' : '▼'} {Math.abs(diff)}
          </p>
        )}
      </div>
    )
  }
  const group = (title: string, tiles: React.ReactNode[], note = '') => (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <p className="text-xs font-bold text-mut">{title}</p>
        {note && <p className="text-xs text-mut">{note}</p>}
      </div>
      <div className="grid grid-cols-3 gap-2">{tiles}</div>
    </div>
  )
  const n = s?.now
  const b = s?.before ?? undefined
  const label = PERIODS.find(([k]) => k === period)

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <p className="font-extrabold">{t('Overview')}</p>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5" role="group" aria-label={t('Period')}>
        {PERIODS.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={period === k} onClick={() => setPeriod(k)} className={`${period === k ? pillOn : pillOff} flex-none`}>
            {t(l)}
          </button>
        ))}
      </div>
      {err && <p className={errorBox}>{err}</p>}
      {group(t('Coaches'), [
        tile(t('Approved'), s?.coaches_approved),
        tile(t('Waiting'), s?.coaches_waiting, s && s.coaches_waiting > 0 ? 'text-pri-ink' : ''),
        tile(t('Blocked'), s?.coaches_blocked),
      ])}
      {group(t('Clients'), [
        tile(t('Accounts'), s?.client_accounts),
        tile(t('With a coach'), s?.clients_active),
        tile(t('Invited, not joined'), s?.clients_invited),
      ])}
      {group(t(label?.[1] ?? ''), [
        tile(t('Active people'), n?.active, '', b?.active),
        tile(t('Active coaches'), n?.coaches_active, '', b?.coaches_active),
        tile(t('New coaches'), n?.new_coaches, '', b?.new_coaches),
        tile(t('New clients'), n?.new_clients, '', b?.new_clients),
        tile(t('Workouts done'), n?.workouts, '', b?.workouts),
        tile(t('Foods logged'), n?.foods, '', b?.foods),
        tile(t('Messages'), n?.messages, '', b?.messages),
        tile(t('Check-ins'), n?.checkins, '', b?.checkins),
      ], label?.[2] ? t(label[2]) : '')}
      <p className="text-xs leading-snug text-mut">{t('Active = did something: a workout, food, water, a message, a check-in, a habit, an activity, or logged in.')}</p>
      <Sources period={period} tick={tick} />
    </div>
  )
}

// where the people who joined in the period came from (98_came_from.sql); counts only
type Who = 'everyone' | 'coaches' | 'trainees' | 'waitlist'
const WHO: [Who, string][] = [['everyone', 'Everyone'], ['coaches', 'Coaches'], ['trainees', 'Trainees'], ['waitlist', 'Waitlist']]

function Sources({ period, tick }: { period: Period; tick: number }) {
  const [who, setWho] = useKept<Who>('Admin.Sources.who', 'everyone')
  const [rows, setRows] = useKept<Record<string, { source: string | null; people: number }[]>>('Admin.Sources.rows', {})
  const [err, setErr] = useState('')
  const key = `${period}.${who}`
  const list = rows[key]

  useEffect(() => {
    const run = async () => {
      setErr('')
      const { data, error } = await supabase.rpc('admin_sources', { period, who })
      if (error) return setErr(error.message)
      setRows((r) => ({ ...r, [key]: (data as { source: string | null; people: number }[] | null) ?? [] }))
    }
    run()
  }, [tick, period, who])

  const max = Math.max(1, ...(list ?? []).map((x) => Number(x.people)))
  const name = (src: string | null) => (src === null ? t('Not known') : SOURCE_NAMES[src] ? t(SOURCE_NAMES[src]) : src)

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <p className="font-extrabold">{t('Where people came from')}</p>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5" role="group" aria-label={t('Who')}>
        {WHO.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={who === k} onClick={() => setWho(k)} className={`${who === k ? pillOn : pillOff} flex-none`}>
            {t(l)}
          </button>
        ))}
      </div>
      {err && <p className={errorBox}>{err}</p>}
      {list && list.length === 0 && <p className="text-sm text-mut">{t('Nobody joined in this period.')}</p>}
      {list && list.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {list.map((x) => (
            <li key={x.source ?? '-'} className="flex items-center gap-3">
              <span className={`w-[42%] flex-none truncate text-sm font-semibold ${x.source === null ? 'text-mut' : ''}`}>{name(x.source)}</span>
              <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-field" aria-hidden="true">
                <span className="block h-full rounded-full bg-sec" style={{ width: `${(Number(x.people) / max) * 100}%` }} />
              </span>
              <b className="w-8 text-right text-sm tabular-nums">{x.people}</b>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs leading-snug text-mut">{t('Counts only, never who. Put ?from=tiktok (or instagram, facebook…) at the end of links in your posts and ads to see exactly which ones bring people. "Not known" = joined before this or came with no sign.')}</p>
    </div>
  )
}

// detail = the update a switch change was about (63_feature_switches.sql)
type LogRow = { at: string; action: string; target_email: string | null; target_name: string | null; detail?: string | null }
const ACTION_LABEL: Record<string, string> = {
  approve: 'Approved', reject: 'Rejected', 'set waiting': 'Set to waiting', block: 'Blocked', unblock: 'Unblocked', delete: 'Deleted',
  'feature off': 'Update off', 'feature chosen': 'Update for chosen accounts', 'feature on': 'Update on for everyone',
  'feature add': 'Update given to', 'feature remove': 'Update taken from',
  hide_review: 'Hid a review of', show_review: 'Showed again a review of',
  hide_result: 'Hid a before & after of', show_result: 'Showed again a before & after of', delete_result: 'Deleted a before & after of',
}
const featureName = (key: string) => {
  const f = FEATURES.find((x) => x.key === key)
  return f ? t(f.name) : key
}

// what the admin did and when (46_admin_log.sql), newest first
function AdminLog({ tick }: { tick: number }) {
  const [rows, setRows] = useKept<LogRow[]>('Admin.AdminLog.rows', [])
  const [err, setErr] = useState('')

  useEffect(() => {
    const run = async () => {
      const { data, error } = await supabase.rpc('admin_log_list', { max_rows: 50 })
      if (error) return setErr(error.message)
      setRows((data as LogRow[]) ?? [])
    }
    run()
  }, [tick])

  const time = (iso: string) => fmtDate(new Date(iso), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  return (
    <div className={`${card} flex flex-col gap-2`}>
      <p className="font-extrabold">{t('Admin log')}</p>
      {err && <p className={errorBox}>{err}</p>}
      {rows.length === 0 ? (
        <p className="text-sm text-mut">{t('Nothing yet. Approvals, blocks and deletes show up here.')}</p>
      ) : (
        <div className="flex flex-col">
          {rows.map((l, i) => (
            <div key={i} className="flex items-start justify-between gap-3 border-t border-line py-2 first:border-t-0">
              <div className="min-w-0">
                <p className="text-sm">
                  <b className={l.action === 'delete' || l.action === 'block' ? 'text-danger' : l.action === 'approve' || l.action === 'unblock' ? 'text-ok-ink' : ''}>
                    {t(ACTION_LABEL[l.action] ?? l.action)}
                  </b>{' '}
                  {l.target_name || ''}
                </p>
                {l.detail && <p className="truncate text-xs font-bold">{featureName(l.detail)}</p>}
                {(l.target_email || !l.detail) && <p className="truncate text-xs text-mut">{l.target_email ?? '—'}</p>}
              </div>
              <span className="flex-none text-xs text-mut tabular-nums">{time(l.at)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
