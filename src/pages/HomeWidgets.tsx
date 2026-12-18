import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useKept } from '../lib/kept'
import { avatarUrl, currentUser, supabase } from '../lib/supabase'
import { fmtDate, localDate } from '../lib/date'
import { isCurrent, type Asg } from '../lib/program'
import { type MRow } from '../lib/measure'
import { exText, loc, t } from '../lib/i18n'
import { card, link } from '../styles'
import { Avatar, Bar, BottomSheet, Icon, IntakeSummary, type Macros } from '../ui'
import WaterCard from './WaterCard'
import BodyShape from './BodyShape'
import LastWorkout from './LastWorkout'
import ShopCover from './ShopCover'
import { Plate } from './AppRating'
import type { ShopRow } from './ProgramShop'
import { gel } from '../lib/shop'
import { IN_STORE_APP } from '../lib/native'
import { type PlatesSummary, streaks } from '../lib/plates'
import type { MarketCoachRow } from './FindCoach'
import SkinThumb from './SkinThumb'

// The widgets of the Home screen (pages/Home.tsx). Each one loads its own data and remembers it while the
// app is open (useKept), and links to the screen it comes from.

// a small heading row inside a widget, with an optional link on the right
export function WHead({ title, to, more }: { title: string; to?: string; more?: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="big min-w-0 text-[18px]">{title}</p>
      {to && <Link to={to} className={`${link} flex min-h-11 flex-none items-center whitespace-nowrap text-sm`}>{more ?? t('Open')} ›</Link>}
    </div>
  )
}

// ---------- coach widgets ----------

type Sess = { id: string; title: string; starts_at: string; status: string; client_row_id: string | null }

export function SessionsWidget() {
  const [rows, setRows] = useKept<(Sess & { cname: string })[] | null>('Home.sessions', null)
  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const from = new Date(`${localDate()}T00:00:00`)
      const to = new Date(from)
      to.setDate(to.getDate() + 1)
      const [{ data: s }, { data: c }] = await Promise.all([
        supabase.from('sessions').select('id,title,starts_at,status,client_row_id').eq('coach_id', uid).gte('starts_at', from.toISOString()).lt('starts_at', to.toISOString()).order('starts_at'),
        supabase.from('clients').select('id,display_name').eq('coach_id', uid),
      ])
      const names: Record<string, string> = {}
      for (const x of (c as { id: string; display_name: string }[]) ?? []) names[x.id] = x.display_name
      setRows(((s as Sess[]) ?? []).filter((x) => x.status !== 'cancelled').map((x) => ({ ...x, cname: x.client_row_id ? names[x.client_row_id] ?? '' : '' })))
    })()
  }, [setRows])
  return (
    <div className={card}>
      <WHead title={t("Today's sessions")} to="/coach/calendar" more={t('Calendar')} />
      {rows === null ? <p className="text-sm text-mut">{t('Loading…')}</p> : rows.length === 0 ? (
        <p className="text-sm text-mut">{t('No sessions today.')}</p>
      ) : (
        <div className="mt-1 divide-y divide-line">
          {rows.slice(0, 4).map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <b className="flex-none">{new Date(s.starts_at).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false })}</b>
              <span className="truncate text-right">{s.cname || t('Open slot')}{s.cname && s.title ? ` · ${s.title}` : ''}</span>
            </div>
          ))}
          {rows.length > 4 && <p className="pt-2.5 text-sm text-mut">{t('+{n} more', { n: rows.length - 4 })}</p>}
        </div>
      )}
    </div>
  )
}

export function ChatsWidget() {
  const [rows, setRows] = useKept<{ id: string; name: string; n: number }[] | null>('Home.chats', null)
  useEffect(() => {
    ;(async () => {
      const me = (await currentUser())?.id
      if (!me) return
      const [{ data: c }, { data: m }] = await Promise.all([
        supabase.from('clients').select('id,display_name').eq('coach_id', me),
        // same as the Inbox: messages to me that nobody opened
        supabase.from('messages').select('client_row_id, clients!inner(coach_id)').eq('clients.coach_id', me).neq('sender_id', me).is('read_at', null),
      ])
      const names: Record<string, string> = {}
      for (const x of (c as { id: string; display_name: string }[]) ?? []) names[x.id] = x.display_name
      const count: Record<string, number> = {}
      for (const x of (m as { client_row_id: string }[]) ?? []) count[x.client_row_id] = (count[x.client_row_id] ?? 0) + 1
      setRows(Object.entries(count).map(([id, n]) => ({ id, name: names[id] ?? '', n })).sort((a, b) => b.n - a.n))
    })()
  }, [setRows])
  const total = (rows ?? []).reduce((s, r) => s + r.n, 0)
  return (
    <div className={card}>
      <WHead title={t('New messages')} to="/coach/inbox" more={t('Chat')} />
      {rows === null ? <p className="text-sm text-mut">{t('Loading…')}</p> : total === 0 ? (
        <p className="text-sm text-mut">{t('All read.')}</p>
      ) : (
        <div className="mt-1 divide-y divide-line">
          {rows.slice(0, 3).map((r) => (
            <Link key={r.id} to={`/coach/inbox?c=${r.id}`} className="flex min-h-11 items-center gap-3 py-2 text-sm">
              <Avatar name={r.name || '?'} size={32} />
              <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
              <span className="rounded-full bg-pri px-2 py-0.5 text-xs font-extrabold text-on-pri">{r.n}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

export function InactiveWidget() {
  const [rows, setRows] = useKept<{ id: string; name: string; days: number }[] | null>('Home.inactive', null)
  const [limit, setLimit] = useKept('Home.inactiveDays', 5)
  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const since = new Date()
      since.setDate(since.getDate() - 60)
      // same rule as the Clients screen: days since the last finished workout (or since joining)
      const [{ data: c }, { data: st }, { data: logs }] = await Promise.all([
        supabase.from('clients').select('id,display_name,status,created_at').eq('coach_id', uid).eq('status', 'active'),
        supabase.from('automation_settings').select('inactive_days').eq('coach_id', uid).maybeSingle(),
        supabase.from('workout_logs').select('performed_on, assignments!inner(client_row_id, clients!inner(coach_id))').eq('assignments.clients.coach_id', uid).eq('completed', true).eq('missed', false).gte('performed_on', localDate(since)),
      ])
      const days = (st as { inactive_days: number } | null)?.inactive_days ?? 5
      setLimit(days)
      const last: Record<string, string> = {}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const l of (logs as any[]) ?? []) {
        const r = l.assignments?.client_row_id as string
        if (r && (!last[r] || l.performed_on > last[r])) last[r] = l.performed_on
      }
      const today = localDate()
      const list = ((c as { id: string; display_name: string; created_at: string }[]) ?? [])
        .map((x) => ({ id: x.id, name: x.display_name, days: Math.max(0, daysBetween(last[x.id] ?? localDate(new Date(x.created_at)), today)) }))
        .filter((x) => x.days >= days)
        .sort((a, b) => b.days - a.days)
      setRows(list)
    })()
  }, [setRows, setLimit])
  return (
    <div className={card}>
      <WHead title={t('Not training')} to="/coach" more={t('Clients')} />
      {rows === null ? <p className="text-sm text-mut">{t('Loading…')}</p> : rows.length === 0 ? (
        <p className="text-sm text-mut">{t('Everyone trained in the last {n} days.', { n: limit })}</p>
      ) : (
        <div className="mt-1 divide-y divide-line">
          {rows.slice(0, 3).map((r) => (
            <Link key={r.id} to={`/coach/clients/${r.id}`} className="flex min-h-11 items-center gap-3 py-2 text-sm">
              <Avatar name={r.name || '?'} size={32} />
              <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
              <span className="flex-none font-bold text-pri-ink">{t('{n} days', { n: r.days })}</span>
            </Link>
          ))}
          {rows.length > 3 && <p className="pt-2.5 text-sm text-mut">{t('+{n} more', { n: rows.length - 3 })}</p>}
        </div>
      )}
    </div>
  )
}

export function StarredWidget() {
  const [rows, setRows] = useKept<{ id: string; display_name: string }[] | null>('Home.starred', null)
  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const { data } = await supabase.from('clients').select('id,display_name').eq('coach_id', uid).eq('pinned', true).neq('status', 'ended')
        .order('sort_order', { ascending: true, nullsFirst: true })
      setRows((data as { id: string; display_name: string }[]) ?? [])
    })()
  }, [setRows])
  return (
    <div className={card}>
      <WHead title={t('Starred clients')} to="/coach" more={t('Clients')} />
      {rows === null ? <p className="text-sm text-mut">{t('Loading…')}</p> : rows.length === 0 ? (
        <p className="text-sm text-mut">{t('Tap ☆ next to a client on the Clients screen to star them.')}</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {rows.slice(0, 8).map((r) => (
            <Link key={r.id} to={`/coach/clients/${r.id}`} className="flex min-h-11 items-center gap-2 rounded-full bg-field py-1 pl-1 pr-3.5 text-sm font-semibold">
              <Avatar name={r.display_name || '?'} size={32} />
              <span className="max-w-32 truncate">{r.display_name}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- trainee widgets ----------

export function WorkoutWidget({ cid }: { cid: string }) {
  const [info, setInfo] = useKept<{ day: string; prog: string; done: boolean } | null | 'none'>('Home.workout', null)
  useEffect(() => {
    ;(async () => {
      const today = localDate()
      const [{ data: asgRows }, { data: todayId }] = await Promise.all([
        supabase.from('assignments').select('id,program_id,start_date,ended_on').eq('client_row_id', cid).order('start_date', { ascending: false }).order('id', { ascending: false }),
        supabase.rpc('client_today_day', { row_id: cid }),
      ])
      const asg = ((asgRows as Asg[]) ?? []).find((a) => isCurrent(a, today))
      if (!asg || !todayId) return setInfo('none')
      const [{ data: d }, { data: logs }] = await Promise.all([
        supabase.from('program_days').select('name, programs(name)').eq('id', todayId as string).maybeSingle(),
        supabase.from('workout_logs').select('id').eq('assignment_id', asg.id).eq('day_id', todayId as string).eq('performed_on', today).eq('completed', true).limit(1),
      ])
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const row = d as any
      setInfo({ day: row?.name ?? '', prog: row?.programs?.name ?? '', done: ((logs as unknown[]) ?? []).length > 0 })
    })()
  }, [cid, setInfo])
  return (
    <div className={card}>
      <WHead title={t("Today's workout")} />
      {info === null ? <p className="text-sm text-mut">{t('Loading…')}</p> : info === 'none' ? (
        <p className="text-sm text-mut">{t('No program yet. Ask your coach to assign one.')}</p>
      ) : (
        <>
          <p className="truncate text-sm text-mut">{[info.day, info.prog].filter(Boolean).join(' · ')}</p>
          {info.done ? (
            <p className="mt-3 rounded-[12px] bg-ok-soft px-3.5 py-3 text-sm font-extrabold text-ok-ink">{t('Done today. Good work.')}</p>
          ) : (
            <Link to="/client" className="mt-3 flex h-[50px] items-center justify-center rounded-[12px] bg-pri text-[15px] font-bold text-on-pri">{t('Start')}</Link>
          )}
        </>
      )}
    </div>
  )
}

export function CaloriesWidget({ cid }: { cid: string }) {
  const [v, setV] = useKept<{ eaten: number; goal: number } | null>(`Home.calories.${cid}`, null)
  useEffect(() => {
    Promise.all([
      supabase.from('nutrition_targets').select('kcal').eq('client_row_id', cid).maybeSingle(),
      supabase.from('food_logs').select('kcal').eq('client_row_id', cid).eq('logged_on', localDate()),
    ]).then(([{ data: tr }, { data: l }]) => {
      const eaten = ((l as { kcal: number }[]) ?? []).reduce((s, x) => s + (x.kcal || 0), 0)
      setV({ eaten: Math.round(eaten), goal: (tr as { kcal: number } | null)?.kcal ?? 2100 })
    })
  }, [cid, setV])
  const left = v ? v.goal - v.eaten : 0
  return (
    <div className={card}>
      <WHead title={t('Calories today')} to="/client/nutrition" more={t('Nutrition')} />
      {!v ? <p className="text-sm text-mut">{t('Loading…')}</p> : (
        <>
          <div className="mt-1 flex items-end justify-between gap-3">
            <p><span className="big text-[28px]">{v.eaten}</span> <span className="text-sm text-mut">/ {v.goal} {t('kcal')}</span></p>
            <p className={`text-sm font-bold ${left >= 0 ? 'text-ok-ink' : 'text-pri-ink'}`}>{left >= 0 ? t('{n} left', { n: left }) : t('{n} over', { n: -left })}</p>
          </div>
          <div className="mt-2"><Bar pct={v.goal ? (v.eaten / v.goal) * 100 : 0} tone={left >= 0 ? 'ok' : 'pri'} /></div>
        </>
      )}
    </div>
  )
}

export function CoachChatWidget({ cid }: { cid: string }) {
  const [n, setN] = useKept<number | null>('Home.coachChat', null)
  useEffect(() => {
    ;(async () => {
      const me = (await currentUser())?.id
      if (!me) return
      const { count } = await supabase.from('messages').select('id', { count: 'exact', head: true }).eq('client_row_id', cid).neq('sender_id', me).is('read_at', null)
      setN(count ?? 0)
    })()
  }, [cid, setN])
  return (
    <Link to="/client/chat" className={`${card} flex items-center gap-3`}>
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-sec-soft text-sec-ink"><Icon name="message" className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="big block text-[18px]">{t('Chat with your coach')}</span>
        <span className="block text-sm text-mut">{n === null ? t('Loading…') : n > 0 ? t('{n} new messages', { n }) : t('No new messages')}</span>
      </span>
      {!!n && <span className="rounded-full bg-pri px-2 py-0.5 text-xs font-extrabold text-on-pri">{n}</span>}
      <Icon name="next" className="h-5 w-5 text-mut" />
    </Link>
  )
}

export function WaterWidget({ cid, solo }: { cid: string; solo: boolean }) {
  const [goal, setGoal] = useState<number | null>(null)
  const [ready, setReady] = useState(false)
  const load = useCallback(() => {
    supabase.from('nutrition_targets').select('water_ml').eq('client_row_id', cid).maybeSingle().then(({ data }) => {
      setGoal((data as { water_ml: number | null } | null)?.water_ml ?? null)
      setReady(true)
    })
  }, [cid])
  useEffect(load, [load])
  if (!ready) return null
  return <WaterCard cid={cid} day={localDate()} goal={goal} solo={solo} onGoalSaved={load} />
}

// ---------- more widgets (Giorgi, 2026-11-23: "add them all") ----------

// Monday 00:00 of this week (Georgia time on the phone)
const mondayYmd = () => {
  const d = new Date()
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return localDate(d)
}
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false })
// "in 40 min", "today 18:00", "Tue 18:00"
const whenText = (iso: string) => {
  const mins = Math.round((Date.parse(iso) - Date.now()) / 60_000)
  if (mins < 60) return t('in {n} min', { n: Math.max(0, mins) })
  if (localDate(new Date(iso)) === localDate()) return t('today {time}', { time: timeOf(iso) })
  return `${fmtDate(new Date(iso), { weekday: 'short', day: 'numeric', month: 'short' })} · ${timeOf(iso)}`
}
const muted = (text: string) => <p className="text-sm text-mut">{text}</p>
// a big button inside a widget
const bigLink = 'mt-3 flex h-[50px] items-center justify-center gap-2 rounded-[12px] bg-pri text-[15px] font-bold text-on-pri'

// coach: 4 shortcuts that open the right form straight away
export function QuickActionsWidget() {
  const items: { to: string; icon: string; label: string }[] = [
    { to: '/coach?add=1', icon: 'users', label: t('Client') },
    { to: '/coach/calendar?add=1', icon: 'calendar', label: t('Session') },
    { to: '/coach/programs?new=1', icon: 'clipboard', label: t('Program') },
    { to: '/coach/exercises?new=1', icon: 'dumbbell', label: t('Exercise') },
  ]
  return (
    <div className={card}>
      <WHead title={t('Quick actions')} />
      <div className="mt-2 grid grid-cols-2 gap-2">
        {items.map((x) => (
          <Link key={x.to} to={x.to} className="flex min-h-[52px] items-center gap-2.5 rounded-[14px] bg-field px-3 text-[15px] font-bold">
            <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-pri text-on-pri"><Icon name="plus" className="h-4 w-4" strokeWidth={3} /></span>
            <span className="min-w-0 truncate">{x.label}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}

// coach: the full "New exercise" form (name, muscle, place, how-to, video) is one tap away
// solo trainee: PockFit's ready programs (program shop, 119)
// trainee without a coach: a few shop programs as small cards (mock-up shop-full.png screen 1). The iPhone app
// shows only free ones and no prices (Apple rule), like the shop list.
export function ProgramsWidget() {
  const [rows, setRows] = useKept<ShopRow[] | null>('Home.shopRows', null)
  useEffect(() => {
    supabase.rpc('program_shop_list').then(({ data }) => setRows(((data as ShopRow[] | null) ?? []).filter((r) => !IN_STORE_APP || !r.price_tetri).slice(0, 6)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className={card}>
      <WHead title={t('Programs')} to="/client/programs" more={t('All')} />
      {muted(t('Ready programs from PockFit, for training on your own.'))}
      {rows && rows.length > 0 ? (
        <div className="-mx-4 mt-3 flex gap-2.5 overflow-x-auto px-4 pb-1">
          {rows.map((r) => (
            <Link key={r.id} to={`/client/programs/${r.id}`} className="w-[150px] flex-none overflow-hidden rounded-[14px] border border-line active:scale-[0.98]">
              <ShopCover cover={r.cover} text={r.cover_text || r.title} photo={r.cover_photo} className="h-[84px] rounded-none p-2.5" />
              <div className="p-2">
                <p className="truncate text-xs font-bold">{t('{n} weeks', { n: r.weeks })} · {t('{n} a week', { n: r.days_per_week })}</p>
                <p className="flex items-center gap-1 text-xs text-mut">
                  {r.rating && <><Plate on size={12} /><b className="text-pri-ink">{r.rating.avg}</b>{!IN_STORE_APP && ' · '}</>}
                  {!IN_STORE_APP && (r.price_tetri ? <b className="text-ink">{gel(r.price_tetri)}</b> : <b className="text-ok-ink">{t('Free')}</b>)}
                </p>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <Link to="/client/programs" className={bigLink}>{t('See programs')}</Link>
      )}
    </div>
  )
}

export function NewExerciseWidget() {
  return (
    <div className={card}>
      <WHead title={t('New exercise')} to="/coach/exercises" more={t('Library')} />
      {muted(t('Name, muscle group, where it is done, how to do it and a video.'))}
      <Link to="/coach/exercises?new=1" className={bigLink}><Icon name="plus" className="h-5 w-5" strokeWidth={3} />{t('New exercise')}</Link>
    </div>
  )
}

// coach: the next session from the calendar
export function NextSessionWidget() {
  const [s, setS] = useKept<{ at: string; name: string; title: string } | null | 'none'>('Home.nextSession', null)
  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const { data } = await supabase.from('sessions').select('starts_at,title,status,clients(display_name)').eq('coach_id', uid)
        .gte('starts_at', new Date(Date.now() - 30 * 60_000).toISOString()).neq('status', 'cancelled').order('starts_at').limit(1)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r = ((data as any[]) ?? [])[0]
      setS(r ? { at: r.starts_at, name: r.clients?.display_name ?? '', title: r.title ?? '' } : 'none')
    })()
  }, [setS])
  return (
    <Link to="/coach/calendar" className={`${card} flex items-center gap-3`}>
      <span className="flex h-12 w-12 flex-none items-center justify-center rounded-[14px] bg-sec-soft text-sec-ink"><Icon name="calendar" className="h-6 w-6" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-mut">{t('Next session')}</span>
        {s === null ? <span className="block text-sm text-mut">{t('Loading…')}</span> : s === 'none' ? (
          <span className="block font-bold">{t('Nothing booked.')}</span>
        ) : (
          <>
            <span className="big block truncate text-[19px]">{s.name || t('Open slot')}</span>
            <span className="block truncate text-sm font-bold text-sec-ink">{whenText(s.at)}{s.name && s.title ? ` · ${s.title}` : ''}</span>
          </>
        )}
      </span>
      <Icon name="next" className="h-5 w-5 text-mut" />
    </Link>
  )
}

// coach: who finished a workout today
export function DoneTodayWidget() {
  const [rows, setRows] = useKept<{ id: string; cid: string; name: string; day: string; at: string }[] | null>('Home.doneToday', null)
  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const { data } = await supabase.from('workout_logs')
        .select('id,started_at,program_days(name),assignments!inner(client_row_id,clients!inner(coach_id,display_name))')
        .eq('assignments.clients.coach_id', uid).eq('completed', true).eq('missed', false).eq('performed_on', localDate())
        .order('started_at', { ascending: false })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setRows(((data as any[]) ?? []).map((l) => ({ id: l.id, cid: l.assignments?.client_row_id, name: l.assignments?.clients?.display_name ?? '', day: l.program_days?.name ?? '', at: l.started_at })))
    })()
  }, [setRows])
  return (
    <div className={card}>
      <WHead title={`${t('Done today')} 💪`} />
      {rows === null ? muted(t('Loading…')) : rows.length === 0 ? muted(t('No finished workouts yet today.')) : (
        <div className="mt-1 divide-y divide-line">
          {rows.slice(0, 4).map((r) => (
            <Link key={r.id} to={`/coach/clients/${r.cid}`} className="flex min-h-11 items-center gap-3 py-2 text-sm">
              <Avatar name={r.name || '?'} size={32} />
              <span className="min-w-0 flex-1 truncate"><b>{r.name}</b>{r.day ? ` · ${r.day}` : ''}</span>
              <span className="flex-none text-mut">{r.at ? timeOf(r.at) : ''}</span>
            </Link>
          ))}
          {rows.length > 4 && <p className="pt-2.5 text-sm text-mut">{t('+{n} more', { n: rows.length - 4 })}</p>}
        </div>
      )}
    </div>
  )
}

type ExName = { id: string; name: string; name_ka: string | null; name_ru?: string | null }

// coach: clients who lifted more this week than in the 4 weeks before
export function RecordsWidget() {
  const [rows, setRows] = useKept<{ key: string; cid: string; name: string; ex: string; kg: number }[] | null>('Home.records', null)
  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const since = new Date()
      since.setDate(since.getDate() - 35)
      const { data } = await supabase.from('set_logs')
        .select('weight_kg,swapped_exercise_id,program_exercises(exercise_id),workout_logs!inner(performed_on,assignments!inner(client_row_id,clients!inner(coach_id,display_name)))')
        .eq('workout_logs.assignments.clients.coach_id', uid).eq('done', true).not('weight_kg', 'is', null).gte('workout_logs.performed_on', localDate(since))
        .limit(1000)
      const mon = mondayYmd()
      const best: Record<string, { cid: string; name: string; ex: string; week: number; before: number }> = {}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const s of (data as any[]) ?? []) {
        const ex = s.swapped_exercise_id ?? s.program_exercises?.exercise_id
        const cid = s.workout_logs?.assignments?.client_row_id
        if (!ex || !cid) continue
        const b = (best[`${cid}|${ex}`] ??= { cid, name: s.workout_logs.assignments.clients?.display_name ?? '', ex, week: 0, before: 0 })
        const kg = Number(s.weight_kg)
        if (s.workout_logs.performed_on >= mon) b.week = Math.max(b.week, kg)
        else b.before = Math.max(b.before, kg)
      }
      const recs = Object.entries(best).filter(([, b]) => b.before > 0 && b.week > b.before).sort((a, b) => b[1].week - a[1].week)
      const ids = [...new Set(recs.map(([, b]) => b.ex))]
      const names: Record<string, string> = {}
      if (ids.length > 0) {
        const { data: ex } = await supabase.from('exercises').select('id,name,name_ka,name_ru').in('id', ids)
        for (const e of (ex as ExName[]) ?? []) names[e.id] = exText(e).name
      }
      setRows(recs.map(([key, b]) => ({ key, cid: b.cid, name: b.name, ex: names[b.ex] ?? t('Exercise'), kg: b.week })))
    })()
  }, [setRows])
  return (
    <div className={card}>
      <WHead title={`${t('New records')} 🏆`} />
      {rows === null ? muted(t('Loading…')) : rows.length === 0 ? muted(t('No new records this week yet.')) : (
        <div className="mt-1 divide-y divide-line">
          {rows.slice(0, 4).map((r) => (
            <Link key={r.key} to={`/coach/clients/${r.cid}`} className="flex min-h-11 items-center gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate"><b>{r.name}</b> · {r.ex}</span>
              <span className="flex-none rounded-full bg-ok-soft px-2.5 py-1 text-xs font-extrabold text-ok-ink">{r.kg} {t('kg')}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

// a big number with a word under it
const stat = (n: number | string, label: string, tone = '') => (
  <div className="rounded-[14px] bg-field px-2 py-3 text-center">
    <p className={`big text-[26px] leading-none ${tone}`}>{n}</p>
    <p className="mt-1.5 text-[12px] font-semibold leading-tight text-mut">{label}</p>
  </div>
)

// coach: this week in 3 numbers
export function CoachWeekWidget() {
  const [v, setV] = useKept<{ workouts: number; sessions: number; messages: number } | null>('Home.coachWeek', null)
  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const mon = mondayYmd()
      const monIso = new Date(`${mon}T00:00:00`).toISOString()
      const [w, s, m] = await Promise.all([
        supabase.from('workout_logs').select('id,assignments!inner(clients!inner(coach_id))', { count: 'exact', head: true }).eq('assignments.clients.coach_id', uid).eq('completed', true).eq('missed', false).gte('performed_on', mon),
        supabase.from('sessions').select('id', { count: 'exact', head: true }).eq('coach_id', uid).neq('status', 'cancelled').not('client_row_id', 'is', null).gte('starts_at', monIso).lte('starts_at', new Date().toISOString()),
        supabase.from('messages').select('id,clients!inner(coach_id)', { count: 'exact', head: true }).eq('clients.coach_id', uid).neq('sender_id', uid).gte('created_at', monIso),
      ])
      setV({ workouts: w.count ?? 0, sessions: s.count ?? 0, messages: m.count ?? 0 })
    })()
  }, [setV])
  return (
    <div className={card}>
      <WHead title={t('This week')} />
      {!v ? muted(t('Loading…')) : (
        <div className="mt-2 grid grid-cols-3 gap-2">
          {stat(v.workouts, t('workouts done'), 'text-pri-ink')}
          {stat(v.sessions, t('sessions held'), 'text-sec-ink')}
          {stat(v.messages, t('messages'))}
        </div>
      )}
    </div>
  )
}

// coach: session packs with 2 or fewer sessions left
export function PacksWidget() {
  const [rows, setRows] = useKept<{ cid: string; name: string; left: number }[] | null>('Home.packs', null)
  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const { data } = await supabase.from('session_packs').select('client_row_id,total,used,clients!inner(display_name,status)').eq('coach_id', uid).gt('total', 0)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setRows(((data as any[]) ?? []).filter((p) => p.clients?.status !== 'ended').map((p) => ({ cid: p.client_row_id, name: p.clients?.display_name ?? '', left: Math.max(0, p.total - p.used) }))
        .filter((p) => p.left <= 2).sort((a, b) => a.left - b.left))
    })()
  }, [setRows])
  return (
    <div className={card}>
      <WHead title={t('Packs running out')} to="/coach/calendar" more={t('Calendar')} />
      {rows === null ? muted(t('Loading…')) : rows.length === 0 ? muted(t('Every pack has 3 or more sessions left.')) : (
        <div className="mt-1 divide-y divide-line">
          {rows.slice(0, 4).map((r) => (
            <Link key={r.cid} to={`/coach/clients/${r.cid}`} className="flex min-h-11 items-center gap-3 py-2 text-sm">
              <Avatar name={r.name || '?'} size={32} />
              <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
              <span className={`flex-none font-bold ${r.left === 0 ? 'text-pri-ink' : 'text-warn-ink'}`}>{r.left === 0 ? t('used up') : t('{n} left', { n: r.left })}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

// coach: clients invited who never opened the link
export function InvitesWidget() {
  const [rows, setRows] = useKept<{ id: string; name: string; days: number }[] | null>('Home.invites', null)
  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const { data } = await supabase.from('clients').select('id,display_name,created_at').eq('coach_id', uid).eq('status', 'invited').is('client_id', null).order('created_at')
      const today = localDate()
      setRows(((data as { id: string; display_name: string; created_at: string }[]) ?? []).map((c) => ({ id: c.id, name: c.display_name, days: Math.max(0, daysBetween(localDate(new Date(c.created_at)), today)) })))
    })()
  }, [setRows])
  return (
    <div className={card}>
      <WHead title={t('Invites waiting')} to="/coach" more={t('Clients')} />
      {rows === null ? muted(t('Loading…')) : rows.length === 0 ? muted(t('Everyone you invited has joined.')) : (
        <div className="mt-1 divide-y divide-line">
          {rows.slice(0, 4).map((r) => (
            <Link key={r.id} to={`/coach/clients/${r.id}`} className="flex min-h-11 items-center gap-3 py-2 text-sm">
              <Avatar name={r.name || '?'} size={32} />
              <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
              <span className="flex-none text-mut">{r.days === 0 ? t('today') : t('{n} days', { n: r.days })}</span>
            </Link>
          ))}
          {rows.length > 4 && <p className="pt-2.5 text-sm text-mut">{t('+{n} more', { n: rows.length - 4 })}</p>}
        </div>
      )}
    </div>
  )
}

// coach: which active clients logged food today
export function FoodTodayWidget() {
  const [v, setV] = useKept<{ total: number; logged: number; missing: { id: string; name: string }[] } | null>('Home.foodToday', null)
  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const [{ data: c }, { data: f }] = await Promise.all([
        supabase.from('clients').select('id,display_name').eq('coach_id', uid).eq('status', 'active'),
        supabase.from('food_logs').select('client_row_id,clients!inner(coach_id)').eq('clients.coach_id', uid).eq('logged_on', localDate()).limit(1000),
      ])
      const did = new Set(((f as { client_row_id: string }[]) ?? []).map((x) => x.client_row_id))
      const all = (c as { id: string; display_name: string }[]) ?? []
      setV({ total: all.length, logged: all.filter((x) => did.has(x.id)).length, missing: all.filter((x) => !did.has(x.id)).map((x) => ({ id: x.id, name: x.display_name })) })
    })()
  }, [setV])
  return (
    <div className={card}>
      <WHead title={t('Food logged today')} />
      {!v ? muted(t('Loading…')) : v.total === 0 ? muted(t('No active clients yet.')) : (
        <>
          <p className="mt-1"><span className="big text-[28px]">{v.logged}</span> <span className="text-sm text-mut">/ {v.total} {t('clients')}</span></p>
          <div className="mt-2"><Bar pct={(v.logged / v.total) * 100} tone="ok" /></div>
          {v.missing.length > 0 && (
            <p className="mt-2.5 truncate text-sm text-mut">{t('Not yet:')} {v.missing.slice(0, 3).map((m) => m.name).join(', ')}{v.missing.length > 3 ? ` +${v.missing.length - 3}` : ''}</p>
          )}
        </>
      )}
    </div>
  )
}

// trainee: Mon-Sun with a tick on the days I trained (program workouts; on my own: my exercise notes)
export function WeekWidget({ cid, solo }: { cid: string; solo: boolean }) {
  const [days, setDays] = useKept<string[] | null>(`Home.week.${cid}`, null)
  useEffect(() => {
    ;(async () => {
      const mon = mondayYmd()
      const uid = (await currentUser())?.id
      const [{ data: logs }, { data: notes }] = await Promise.all([
        supabase.from('workout_logs').select('performed_on,assignments!inner(client_row_id)').eq('assignments.client_row_id', cid).eq('completed', true).eq('missed', false).gte('performed_on', mon),
        solo && uid ? supabase.from('exercise_notes').select('logged_on').eq('owner_id', uid).gte('logged_on', mon) : Promise.resolve({ data: [] }),
      ])
      setDays([
        ...((logs as { performed_on: string }[]) ?? []).map((l) => l.performed_on),
        ...((notes as { logged_on: string }[]) ?? []).map((n) => n.logged_on),
      ])
    })()
  }, [cid, solo, setDays])
  const mon = mondayYmd()
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${mon}T12:00:00`)
    d.setDate(d.getDate() + i)
    return localDate(d)
  })
  const done = new Set(days ?? [])
  const n = week.filter((d) => done.has(d)).length
  const today = localDate()
  return (
    <div className={card}>
      <WHead title={t('This week')} to="/client/progress" more={t('Progress')} />
      <div className="mt-2 grid grid-cols-7 gap-1.5">
        {week.map((d) => (
          <div key={d} className="flex flex-col items-center gap-1.5">
            <span className={`text-[11px] font-bold ${d === today ? 'text-ink' : 'text-mut'}`}>{fmtDate(new Date(`${d}T12:00:00`), { weekday: 'narrow' })}</span>
            <span className={`flex h-9 w-9 items-center justify-center rounded-full ${done.has(d) ? 'bg-ok text-white' : d === today ? 'border-2 border-pri' : 'bg-field'}`}>
              {done.has(d) && <Icon name="check" className="h-4 w-4" strokeWidth={3} />}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm font-bold">{days === null ? t('Loading…') : n === 0 ? t('No workouts yet this week. Today is a good day.') : n === 1 ? t('1 workout this week 🔥') : t('{n} workouts this week 🔥', { n })}</p>
    </div>
  )
}

// trainee: last weight, change since the first one, a small line
export function WeightWidget({ cid }: { cid: string }) {
  const [pts, setPts] = useKept<number[] | null>(`Home.weight.${cid}`, null)
  useEffect(() => {
    supabase.from('measurements').select('weight_kg,measured_on,created_at').eq('client_row_id', cid).not('weight_kg', 'is', null)
      .order('measured_on', { ascending: true }).order('created_at', { ascending: true }).limit(200)
      .then(({ data }) => setPts(((data as { weight_kg: number }[]) ?? []).map((r) => Number(r.weight_kg))))
  }, [cid, setPts])
  const last = pts && pts.length ? pts[pts.length - 1] : null
  const diff = pts && pts.length > 1 ? Math.round((pts[pts.length - 1] - pts[0]) * 10) / 10 : null
  const line = (() => {
    if (!pts || pts.length < 2) return ''
    const p = pts.slice(-12)
    const lo = Math.min(...p), hi = Math.max(...p), span = hi - lo || 1
    return p.map((v, i) => `${(i / (p.length - 1)) * 100},${36 - ((v - lo) / span) * 32}`).join(' ')
  })()
  return (
    <Link to="/client/progress" className={card}>
      <WHead title={t('Weight')} />
      {pts === null ? muted(t('Loading…')) : last == null ? muted(t('No weight yet. Add your first check-in in Progress.')) : (
        <div className="mt-1 flex items-end justify-between gap-4">
          <div>
            <p><span className="big text-[30px]">{last}</span> <span className="text-sm text-mut">{t('kg')}</span></p>
            {diff != null && <p className={`text-sm font-bold ${diff <= 0 ? 'text-ok-ink' : 'text-sec-ink'}`}>{diff > 0 ? '+' : ''}{diff} {t('kg')} {t('since the start')}</p>}
          </div>
          {line && (
            <svg viewBox="-2 -2 104 42" className="h-12 w-32 flex-none" aria-hidden="true">
              <polyline points={line} fill="none" stroke="var(--color-pri)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
          )}
        </div>
      )}
    </Link>
  )
}

// trainee: "Personal best" (Giorgi, 2026-11-23): up to 3 records the trainee types themselves, e.g.
// "Bench press · 140 kg × 2". Saved in profiles.best_lifts (116_best_lifts.sql).
type Lift = { name: string; kg: number; reps: number }
type Draft = { name: string; kg: string; reps: string }
const EMPTY: Draft = { name: '', kg: '', reps: '' }

export function BestWidget() {
  const [lifts, setLifts] = useKept<Lift[] | null>('Home.bestLifts', null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Draft[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const { data } = await supabase.from('profiles').select('best_lifts').eq('id', uid).maybeSingle()
      const v = (data as { best_lifts: Lift[] | null } | null)?.best_lifts
      setLifts(Array.isArray(v) ? v : [])
    })()
  }, [setLifts])

  const open = () => {
    const rows = (lifts ?? []).map((l) => ({ name: l.name, kg: String(l.kg), reps: String(l.reps) }))
    while (rows.length < 3) rows.push({ ...EMPTY })
    setDraft(rows)
    setErr('')
    setEditing(true)
  }
  const edit = (i: number, k: keyof Draft, v: string) => setDraft((d) => d.map((r, j) => (j === i ? { ...r, [k]: v } : r)))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    const next: Lift[] = []
    for (const r of draft) {
      if (!r.name.trim() && !r.kg.trim() && !r.reps.trim()) continue // an empty row is fine
      const kg = Number(r.kg.replace(',', '.'))
      const reps = parseInt(r.reps)
      if (!r.name.trim()) return setErr(t('Type the exercise name.'))
      if (!(kg > 0 && kg <= 1000)) return setErr(t('Type the weight in kg (1-1000).'))
      if (!(reps > 0 && reps <= 100)) return setErr(t('Type the reps (1-100).'))
      next.push({ name: r.name.trim().slice(0, 40), kg: Math.round(kg * 10) / 10, reps })
    }
    setBusy(true)
    const uid = (await currentUser())?.id
    const { error } = uid ? await supabase.from('profiles').update({ best_lifts: next }).eq('id', uid) : { error: true }
    setBusy(false)
    if (error) return setErr(t('Could not save. Check net and try again.'))
    setLifts(next)
    setEditing(false)
  }

  const field = 'h-12 w-full min-w-0 rounded-[12px] border-[1.5px] border-line bg-card px-3 font-medium text-ink placeholder:text-mut/80 focus:outline-none'
  return (
    <div className={card}>
      <div className="flex items-center justify-between gap-2">
        <p className="big min-w-0 text-[18px]">{t('Personal best')} 🏆</p>
        {lifts && lifts.length > 0 && (
          <button type="button" onClick={open} className={`${link} flex min-h-11 flex-none items-center whitespace-nowrap text-sm`}>{t('Change')}</button>
        )}
      </div>
      {lifts === null ? muted(t('Loading…')) : lifts.length === 0 ? (
        <>
          {muted(t('Write your best lifts, up to 3. For example: bench press, 140 kg, 2 reps.'))}
          <button type="button" onClick={open} className={`${bigLink} w-full`}><Icon name="plus" className="h-5 w-5" strokeWidth={3} />{t('Add my records')}</button>
        </>
      ) : (
        <div className="mt-1 divide-y divide-line">
          {lifts.map((l, i) => (
            <div key={i} className="flex items-center gap-3 py-2.5">
              <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{l.name}</span>
              <span className="big flex-none rounded-full bg-warn-soft px-3 py-1.5 text-[16px] text-warn-ink">{l.kg} {t('kg')} × {l.reps}</span>
            </div>
          ))}
        </div>
      )}
      {editing && (
        <BottomSheet title={t('Personal best')} sub={t('Up to 3 records. Leave a row empty if you need fewer.')} onClose={() => setEditing(false)}>
          <form onSubmit={save} className="flex flex-col gap-3">
            {draft.map((r, i) => (
              <div key={i} className="flex flex-col gap-2 rounded-[16px] bg-field p-3">
                <label htmlFor={`pb-name-${i}`} className="text-[12px] font-extrabold uppercase tracking-wide text-mut">{t('Record {n}', { n: i + 1 })}</label>
                <input id={`pb-name-${i}`} className={field} maxLength={40} placeholder={t('Exercise, e.g. Bench press')} value={r.name} onChange={(e) => edit(i, 'name', e.target.value)} />
                <div className="grid grid-cols-2 gap-2">
                  <label className="relative block">
                    <span className="sr-only">{t('Record {n}', { n: i + 1 })} · {t('kg')}</span>
                    <input className={`${field} pr-10`} inputMode="decimal" placeholder="0" value={r.kg} onChange={(e) => edit(i, 'kg', e.target.value)} />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-mut">{t('kg')}</span>
                  </label>
                  <label className="relative block">
                    <span className="sr-only">{t('Record {n}', { n: i + 1 })} · {t('reps')}</span>
                    <input className={`${field} pr-14`} inputMode="numeric" placeholder="0" value={r.reps} onChange={(e) => edit(i, 'reps', e.target.value)} />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-mut">{t('reps')}</span>
                  </label>
                </div>
              </div>
            ))}
            {err && <p className="rounded-[14px] bg-pri-soft px-4 py-3 text-sm font-semibold text-pri-ink">{err}</p>}
            <button disabled={busy} className="flex h-[50px] w-full items-center justify-center rounded-[12px] bg-pri text-[15px] font-bold text-on-pri disabled:bg-field disabled:text-mut">{busy ? t('Saving…') : t('Save')}</button>
          </form>
        </BottomSheet>
      )}
    </div>
  )
}

// trainee: today's calories, protein, carbs and fat (the same summary as Nutrition)
export function MacrosWidget({ cid }: { cid: string }) {
  const [v, setV] = useKept<{ eaten: Macros; target: Macros } | null>(`Home.macros.${cid}`, null)
  useEffect(() => {
    Promise.all([
      supabase.from('nutrition_targets').select('kcal,protein_g,carbs_g,fat_g').eq('client_row_id', cid).maybeSingle(),
      supabase.from('food_logs').select('kcal,protein_g,carbs_g,fat_g').eq('client_row_id', cid).eq('logged_on', localDate()),
    ]).then(([{ data: tr }, { data: l }]) => {
      const rows = (l as Macros[]) ?? []
      const sum = (k: keyof Macros) => Math.round(rows.reduce((s, x) => s + (Number(x[k]) || 0), 0))
      setV({ eaten: { kcal: sum('kcal'), protein_g: sum('protein_g'), carbs_g: sum('carbs_g'), fat_g: sum('fat_g') }, target: (tr as Macros | null) ?? { kcal: 2100, protein_g: 150, carbs_g: 210, fat_g: 65 } })
    })
  }, [cid, setV])
  return (
    <div className={card}>
      <WHead title={t('Macros today')} to="/client/nutrition" more={t('Nutrition')} />
      {!v ? muted(t('Loading…')) : <div className="mt-1"><IntakeSummary eaten={v.eaten} target={v.target} /></div>}
    </div>
  )
}

// trainee: one tap to the food sheet
export function AddFoodWidget() {
  return (
    <div className={card}>
      <WHead title={t('Add food')} />
      {muted(t('Search, scan a barcode or pick what you ate before.'))}
      <Link to="/client/nutrition?add=1" className={bigLink}><Icon name="plus" className="h-5 w-5" strokeWidth={3} />{t('Add food')}</Link>
    </div>
  )
}

// trainee on my own: one tap to my exercise list on Today
export function LogExerciseWidget() {
  return (
    <div className={card}>
      <WHead title={t('Log an exercise')} />
      {muted(t("Write today's sets, reps and kg. Last time is filled in."))}
      <Link to="/client" className={bigLink}><Icon name="dumbbell" className="h-5 w-5" />{t('Log an exercise')}</Link>
    </div>
  )
}

// trainee with a coach: my session pack
export function SessionsLeftWidget({ cid }: { cid: string }) {
  const [p, setP] = useKept<{ total: number; used: number } | null | 'none'>(`Home.pack.${cid}`, null)
  useEffect(() => {
    supabase.from('session_packs').select('total,used').eq('client_row_id', cid).maybeSingle()
      .then(({ data }) => setP(data && (data as { total: number }).total > 0 ? (data as { total: number; used: number }) : 'none'))
  }, [cid, setP])
  return (
    <div className={card}>
      <WHead title={t('Sessions with your coach')} />
      {p === null ? muted(t('Loading…')) : p === 'none' ? muted(t('Your coach has not set a session pack.')) : (
        <>
          <p className="mt-1"><span className="big text-[30px]">{Math.max(0, p.total - p.used)}</span> <span className="text-sm text-mut">{t('of {total} left', { total: p.total })}</span></p>
          <div className="mt-2"><Bar pct={(p.used / p.total) * 100} tone="sec" /></div>
        </>
      )}
    </div>
  )
}

// trainee with a coach: my next session
export function MyNextSessionWidget({ cid }: { cid: string }) {
  const [s, setS] = useKept<{ at: string; title: string } | null | 'none'>(`Home.mySession.${cid}`, null)
  useEffect(() => {
    supabase.from('sessions').select('starts_at,title').eq('client_row_id', cid).neq('status', 'cancelled')
      .gte('starts_at', new Date(Date.now() - 30 * 60_000).toISOString()).order('starts_at').limit(1)
      .then(({ data }) => {
        const r = ((data as { starts_at: string; title: string }[]) ?? [])[0]
        setS(r ? { at: r.starts_at, title: r.title } : 'none')
      })
  }, [cid, setS])
  return (
    <div className={`${card} flex items-center gap-3`}>
      <span className="flex h-12 w-12 flex-none items-center justify-center rounded-[14px] bg-sec-soft text-sec-ink"><Icon name="calendar" className="h-6 w-6" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-mut">{t('Next session')}</span>
        {s === null ? muted(t('Loading…')) : s === 'none' ? <span className="block font-bold">{t('Nothing booked.')}</span> : (
          <>
            <span className="big block text-[19px]">{whenText(s.at)}</span>
            {s.title && <span className="block truncate text-sm font-bold text-sec-ink">{s.title}</span>}
          </>
        )}
      </span>
    </div>
  )
}

// trainee: my last finished workout (the same card the coach sees)
export function MyLastWorkoutWidget({ cid }: { cid: string }) {
  return <LastWorkout clientId={cid} reload={0} empty={t('No finished workout yet. Your first one shows here.')} />
}

// trainee: when I last took a progress photo
export function PhotoWidget({ cid }: { cid: string }) {
  const [last, setLast] = useKept<string | null | 'none'>(`Home.photo.${cid}`, null)
  useEffect(() => {
    supabase.from('progress_photos').select('taken_on').eq('client_row_id', cid).order('taken_on', { ascending: false }).limit(1)
      .then(({ data }) => setLast(((data as { taken_on: string }[]) ?? [])[0]?.taken_on ?? 'none'))
  }, [cid, setLast])
  const days = last && last !== 'none' ? daysBetween(last, localDate()) : null
  return (
    <div className={card}>
      <WHead title={t('Progress photo')} />
      {last === null ? muted(t('Loading…')) : (
        <p className={`text-sm font-bold ${days != null && days < 14 ? 'text-ok-ink' : 'text-warn-ink'}`}>
          {last === 'none' ? t('No photos yet. The first one is the best "before".') : days === 0 ? t('Last photo: today.') : t('Last photo {n} days ago.', { n: days ?? 0 })}
        </p>
      )}
      <Link to="/client/progress" className={bigLink}><Icon name="camera" className="h-5 w-5" />{t('Add a photo')}</Link>
    </div>
  )
}

// trainee: the body shape from my measurements (the same drawing as in Progress)
export function BodyWidget({ cid }: { cid: string }) {
  const [d, setD] = useKept<{ rows: MRow[]; goal: string | null } | null>(`Home.body.${cid}`, null)
  useEffect(() => {
    Promise.all([
      supabase.from('measurements').select('*').eq('client_row_id', cid).order('measured_on', { ascending: false }).order('created_at', { ascending: false }).limit(60),
      supabase.from('clients').select('body_goal').eq('id', cid).maybeSingle(),
    ]).then(([{ data: m }, { data: c }]) => setD({ rows: (m as MRow[]) ?? [], goal: (c as { body_goal: string | null } | null)?.body_goal ?? null }))
  }, [cid, setD])
  return (
    <div className={card}>
      <WHead title={t('Body shape')} to="/client/progress" more={t('Progress')} />
      {!d ? muted(t('Loading…')) : <BodyShape rows={d.rows} goal={d.goal} empty={t('Add your measurements (waist, chest, hips…) in Progress to see your body shape.')} />}
    </div>
  )
}

// ---------- Plates (70_plates.sql) ----------

type PlateItem = { key: string; kind: string; name: string; price: number; owned: boolean }

// the trainee's Plates: the balance, and, if they picked one, the skin they save for (profiles.plates_goal, 139).
// "No goal" = just the balance and the streak chips.
export function PlatesWidget() {
  const [data, setData] = useKept<{ sum: PlatesSummary; items: PlateItem[]; goal: string | null } | null>('Home.plates', null)
  const [picking, setPicking] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const [a, b, p] = await Promise.all([
        supabase.rpc('my_plates'),
        supabase.rpc('shop_list'),
        supabase.from('profiles').select('plates_goal').eq('id', uid).maybeSingle(),
      ])
      const sum = ((a.data as PlatesSummary[] | null) ?? [])[0]
      if (!sum) return
      setData({ sum, items: ((b.data as PlateItem[] | null) ?? []).filter((i) => i.kind === 'skin'), goal: (p.data as { plates_goal: string | null } | null)?.plates_goal ?? null })
    })()
  }, [setData])

  const pick = async (key: string | null) => {
    if (!data) return
    const before = data.goal
    setData({ ...data, goal: key })
    setPicking(false)
    setErr('')
    const uid = (await currentUser())?.id
    const { error } = uid ? await supabase.from('profiles').update({ plates_goal: key }).eq('id', uid) : { error: true }
    if (error) {
      setData({ ...data, goal: before })
      setErr(t('Could not save. Check net and try again.'))
    }
  }

  if (!data) return <div className={card}><WHead title={t('Plates')} to="/client/plates" />{muted(t('Loading…'))}</div>
  const { sum, items } = data
  const goal = items.find((i) => i.key === data.goal && !i.owned) ?? null
  const tonight = streaks(sum).some((s) => s.earnsTonight)
  const st = streaks(sum)
  const chip = { food: 'bg-pri-soft text-pri-ink', workout: 'bg-ok-soft text-ok-ink', water: 'bg-sec-soft text-sec-ink' }
  const icon = { food: '🍽', workout: '💪', water: '💧' }
  return (
    <div className={`${card} flex flex-col gap-2.5`}>
      <WHead title={t('Plates')} to="/client/plates" />
      <div className="flex items-center gap-2.5">
        <Plate on size={32} />
        <p className="min-w-0 flex-1 truncate">
          <b className="big text-[24px] tabular-nums">{sum.balance}</b>
          <span className="ml-1.5 text-sm text-mut">{tonight ? t('Plates · +1 tonight 🔥') : t('Plates')}</span>
        </p>
      </div>
      {goal ? (
        <button type="button" onClick={() => setPicking(true)} className="flex flex-col gap-1.5 text-left">
          <span className="flex items-center justify-between gap-2 text-[13px]">
            <b className="min-w-0 truncate">{t('Saving for: {name}', { name: t(goal.name) })}</b>
            <span className="flex-none tabular-nums text-mut">{Math.min(sum.balance, goal.price)} / {goal.price}</span>
          </span>
          <Bar pct={Math.min(100, (sum.balance / goal.price) * 100)} tone="pri" />
        </button>
      ) : items.some((i) => !i.owned) ? (
        <button type="button" onClick={() => setPicking(true)} className="flex min-h-11 items-center gap-1 self-start text-sm font-bold text-pri-ink">
          <Icon name="plus" className="h-4 w-4" />{t('Choose what to save for')}
        </button>
      ) : null}
      <div className="grid grid-cols-3 gap-2 text-center text-[13px]">
        {st.map((s) => (
          <span key={s.kind} className={`rounded-[10px] py-1.5 font-bold tabular-nums ${chip[s.kind]}`}>{icon[s.kind]} {s.len}</span>
        ))}
      </div>
      {err && <p className="text-sm font-semibold text-danger">{err}</p>}
      {picking && (
        <BottomSheet title={t('Save Plates for')} onClose={() => setPicking(false)}>
          <div className="flex flex-col gap-2">
            {items.filter((i) => !i.owned).map((i) => (
              <button key={i.key} type="button" aria-pressed={goal?.key === i.key} onClick={() => pick(i.key)} className={`flex items-center gap-3 rounded-[14px] border-[1.5px] p-2.5 text-left ${goal?.key === i.key ? 'border-ink' : 'border-line'}`}>
                <SkinThumb item={i.key} big />
                <span className="min-w-0 flex-1">
                  <b className="block">{t(i.name)}</b>
                  <span className="text-sm font-extrabold tabular-nums text-mut">🏋️ {i.price}</span>
                </span>
                {goal?.key === i.key && <Icon name="check" className="h-5 w-5 text-pri-ink" />}
              </button>
            ))}
            <button type="button" aria-pressed={!goal} onClick={() => pick(null)} className={`flex min-h-[52px] items-center gap-3 rounded-[14px] border-[1.5px] px-3 text-left font-bold ${!goal ? 'border-ink' : 'border-line'}`}>
              <span className="flex-1">{t('No goal, just show my Plates')}</span>
              {!goal && <Icon name="check" className="h-5 w-5 text-pri-ink" />}
            </button>
          </div>
        </BottomSheet>
      )}
    </div>
  )
}

// ---------- coach marketplace ----------

// trainee without a coach: the best-rated coaches, and the way to the full list (Find a coach)
export function FindCoachWidget() {
  const [rows, setRows] = useKept<MarketCoachRow[] | null>('Home.coaches', null)
  useEffect(() => {
    supabase.rpc('market_coaches').then(({ data }) => {
      const all = (data as MarketCoachRow[] | null) ?? []
      setRows([...all].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviews - a.reviews).slice(0, 3))
    })
  }, [setRows])
  return (
    <div className={card}>
      <WHead title={t('Find a coach')} to="/client/find" more={t('All')} />
      {muted(t('Train with a coach: a program made for you, check-ins and chat.'))}
      {rows && rows.length > 0 && (
        <div className="mt-2">
          {rows.map((c) => (
            <Link key={c.coach_id} to={`/client/find/${c.coach_id}`} className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
              <Avatar name={c.full_name || '?'} size={40} src={avatarUrl(c.avatar_path)} />
              <span className="min-w-0 flex-1">
                <b className="block truncate">{c.full_name}</b>
                <span className="block truncate text-sm text-mut">{c.headline || c.city || ''}</span>
              </span>
              {c.rating != null && (
                <span className="flex flex-none items-center gap-1 text-sm font-bold text-pri-ink"><Plate on size={14} />{c.rating}</span>
              )}
            </Link>
          ))}
        </div>
      )}
      <Link to="/client/find" className={bigLink}>{t('Find a coach')}</Link>
    </div>
  )
}
