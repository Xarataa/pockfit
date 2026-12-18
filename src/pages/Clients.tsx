import { tap } from '../lib/haptics'
import { useEffect, useRef, useState } from 'react'
import { useKept } from '../lib/kept'
import { Link } from 'react-router-dom'
import { localDate, parseLocalDate } from '../lib/date'
import { copyText } from '../lib/clipboard'
import { avatarUrl, currentUser, supabase } from '../lib/supabase'
import { btn, card, input, label } from '../styles'
import { Avatar, BottomSheet, Chip, Icon, Loading, Screen, TopTabs } from '../ui'
import { t } from '../lib/i18n'
import { useClientAvatars } from '../lib/coach'
import CoachGuide from './CoachGuide'
import { BillingBanner } from './Billing'

type Row = {
  id: string
  display_name: string
  status: string
  invite_token: string
  created_at: string
  client_id?: string | null
  restart_asked_at?: string | null
  // the coach's star and own order (96_client_order_pin.sql)
  pinned?: boolean
  sort_order?: number | null
}

// pinned clients first; otherwise the order stays as it is (sort is stable)
const pinnedFirst = (list: Row[]) => [...list].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))

// the star next to each client (outline = not pinned, filled = pinned)
function Star({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[22px] w-[22px]" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinejoin="round">
      <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z" />
    </svg>
  )
}

// a restart question with no answer for 7 days (56): close_old_restarts() ends it
const staleRestart = (r: Row) => r.status === 'invited' && !!r.client_id && !!r.restart_asked_at && Date.now() - Date.parse(r.restart_asked_at) >= 7 * 86400000

// days quiet: since last completed workout, or since joining if none yet
type Activity = { days: number; hasWorkout: boolean }
const LOOKBACK_DAYS = 60

function daysBetween(fromYmd: string, toYmd: string) {
  return Math.round((parseLocalDate(toYmd).getTime() - parseLocalDate(fromYmd).getTime()) / 86400000)
}

function activityText(a: Activity | undefined) {
  if (!a) return ''
  if (!a.hasWorkout) return a.days >= LOOKBACK_DAYS ? t('No workouts for {n}+ days', { n: LOOKBACK_DAYS }) : t('No workouts yet')
  if (a.days === 0) return t('Worked out today')
  if (a.days === 1) return t('Last workout yesterday')
  return t('No activity for {n} days', { n: a.days })
}

export default function Clients() {
  const [rows, setRows] = useKept<Row[]>('Clients.rows', [])
  const [name, setName] = useState('')
  // optional: sessions in the client's pack (counts down by itself as workouts are finished)
  const [packSize, setPackSize] = useState('')
  const [msg, setMsg] = useState('')
  // which link was just copied ('new' = the link of the client just added), shown right under it
  const [copied, setCopied] = useState<{ id: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [newLink, setNewLink] = useState('')
  const [activity, setActivity] = useKept<Record<string, Activity>>('Clients.activity', {})
  // "Nudge if quiet" from Automations (defaults match automation_settings)
  const [nudge, setNudge] = useKept('Clients.nudge', { on: true, days: 5 })
  // ?add=1 (Home → Quick actions) opens the form right away
  const [showAdd, setShowAdd] = useState(() => new URLSearchParams(window.location.search).has('add'))
  const [filter, setFilter] = useState<'all' | 'invited' | 'ended'>('all')
  const [myName, setMyName] = useKept('Clients.myName', '')
  // search box, and "Arrange" (move clients up and down with arrows, saved on Done)
  const [query, setQuery] = useState('')
  const [arranging, setArranging] = useState(false)
  const [moved, setMoved] = useState('')
  const [myPhoto, setMyPhoto] = useKept<string | null>('Clients.myPhoto', null)
  const clientPhotos = useClientAvatars()

  // cleaned: the old restart questions were just closed (never loops)
  const load = async (cleaned = false) => {
    setLoading(true)
    try {
      const u = { user: await currentUser() }
      const uid = u.user?.id
      if (!uid) {
        setMsg(t('Not logged in. Please log in again.'))
        return
      }
      // everything at the same time: each request to the database takes ~0.4 s from Georgia, so waiting
      // for them one after another made the list take 2+ seconds (Giorgi, 2026-11-11)
      const since = new Date()
      since.setDate(since.getDate() - LOOKBACK_DAYS)
      const [{ data: list, error }, { data: me }, { data: st }, { data: logs }] = await Promise.all([
        // pinned first, then the coach's own order (new clients, with no place yet, on top), then newest first
        supabase.from('clients').select('id, display_name, status, invite_token, created_at, client_id, restart_asked_at, pinned, sort_order').eq('coach_id', uid)
          .order('pinned', { ascending: false }).order('sort_order', { ascending: true, nullsFirst: true }).order('created_at', { ascending: false }),
        supabase.from('profiles').select('full_name, avatar_path').eq('id', uid).maybeSingle(),
        supabase.from('automation_settings').select('reminder_on,inactive_days').eq('coach_id', uid).maybeSingle(),
        // finished workouts of my clients in the last 60 days, with the client they belong to
        supabase.from('workout_logs').select('performed_on, assignments!inner(client_row_id, clients!inner(coach_id))').eq('assignments.clients.coach_id', uid).eq('completed', true).eq('missed', false).gte('performed_on', localDate(since)),
      ])
      if (error) {
        setMsg(t('Could not load clients:') + ' ' + error.message)
        return
      }
      const all = (list as Row[]) ?? []
      // restart questions with no answer for 7 days close (56_restart_question.sql); only when there is one
      if (!cleaned && all.some(staleRestart)) {
        await supabase.rpc('close_old_restarts')
        return load(true)
      }
      setRows(all)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (me) {
        setMyName((me as any).full_name ?? '')
        setMyPhoto(avatarUrl((me as any).avatar_path))
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (st) setNudge({ on: (st as any).reminder_on, days: (st as any).inactive_days })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setActivity(activityOf(all, ((logs as any[]) ?? []).map((l) => ({ row: l.assignments?.client_row_id as string, day: l.performed_on as string }))))
    } finally {
      setLoading(false)
    }
  }

  // days quiet per active client: since the newest finished workout, or since joining
  const activityOf = (list: Row[], logs: { row: string; day: string }[]) => {
    const lastDay: Record<string, string> = {} // client row id -> newest completed workout date
    for (const l of logs) if (l.row && (!lastDay[l.row] || l.day > lastDay[l.row])) lastDay[l.row] = l.day
    const today = localDate()
    const next: Record<string, Activity> = {}
    for (const r of list.filter((x) => x.status === 'active')) {
      const from = lastDay[r.id] ?? localDate(new Date(r.created_at))
      next[r.id] = { days: Math.max(0, daysBetween(from, today)), hasWorkout: !!lastDay[r.id] }
    }
    return next
  }

  const needsNudge = (r: Row) => nudge.on && r.status === 'active' && (activity[r.id]?.days ?? 0) >= nudge.days

  useEffect(() => {
    load()
    // reload after a new login only (it also fired right away on open, loading the list twice)
    const { data: sub } = supabase.auth.onAuthStateChange((event) => { if (event === 'SIGNED_IN') load() })
    return () => sub.subscription.unsubscribe()
  }, [])

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg('')
    setNewLink('')
    if (name.trim().length < 2) return setMsg(t('Type a client name first.'))
    setBusy(true)
    try {
      const u = { user: await currentUser() }
      const uid = u.user?.id
      if (!uid) throw new Error(t('Not logged in.'))
      const { data: created, error } = await supabase
        .from('clients')
        .insert({ coach_id: uid, display_name: name.trim() })
        .select('id, display_name, status, invite_token, created_at')
        .single()
      if (error) throw error
      const total = parseInt(packSize)
      if (total > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error: pErr } = await supabase.from('session_packs').insert({ coach_id: uid, client_row_id: (created as any).id, total: Math.min(total, 999), used: 0 })
        if (pErr) setMsg(t('Client added, but the session pack was not saved:') + ' ' + pErr.message)
      }
      setName('')
      setPackSize('')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const token = (created as any).invite_token as string
      setNewLink(`${window.location.origin}/join/${token}`)
      await load()
      setMsg(t('Client added. Send the link.'))
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setMsg((err as any)?.message ?? t('Could not add client.'))
    } finally {
      setBusy(false)
    }
  }

  // the star: pin to the top, or unpin (shows at once, put back if saving fails)
  const togglePin = async (r: Row) => {
    setMsg('')
    const before = rows
    setRows(pinnedFirst(rows.map((x) => (x.id === r.id ? { ...x, pinned: !r.pinned } : x))))
    const { error } = await supabase.from('clients').update({ pinned: !r.pinned }).eq('id', r.id)
    if (error) {
      setRows(before)
      setMsg(t('Could not save. Check net and try again.'))
    }
  }

  // ↑ ↓ while arranging: swap with the client above or below in this list. Works by id (not by position), so
  // holding the arrow keeps moving the same client step by step (Giorgi, 2026-11-23: spot 3 to 7 in one press)
  const inThisTab = (r: Row) =>
    filter === 'invited' ? r.status === 'invited' : filter === 'ended' ? r.status === 'ended' : r.status !== 'ended'
  const move = (id: string, dir: -1 | 1) => {
    setMoved(id)
    setRows((all) => {
      const list = all.filter(inThisTab)
      const i = list.findIndex((x) => x.id === id)
      const a = list[i]
      const b = list[i + dir]
      if (!a || !b || !!a.pinned !== !!b.pinned) return all
      const ia = all.findIndex((x) => x.id === a.id)
      const ib = all.findIndex((x) => x.id === b.id)
      const next = [...all]
      next[ia] = b
      next[ib] = a
      return next
    })
    // keep the moving client on screen
    requestAnimationFrame(() => document.getElementById(`cl-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }
  // arrows: nothing moves the moment the finger touches (Giorgi, 2026-11-25: the client jumped away from the
  // finger). A quick tap = one step when the finger lifts; holding = a step after 0.35 s, then every 0.2 s.
  const hold = useRef<{ id?: string; dir?: -1 | 1; moved?: boolean; wait?: number; tick?: number }>({})
  const moveRef = useRef((id: string, dir: -1 | 1) => { move(id, dir); tap('select') })
  useEffect(() => {
    moveRef.current = (id: string, dir: -1 | 1) => { move(id, dir); tap('select') }
  })
  const stopHold = () => {
    window.clearTimeout(hold.current.wait)
    window.clearInterval(hold.current.tick)
    hold.current = {}
  }
  const startHold = (id: string, dir: -1 | 1) => {
    stopHold()
    hold.current = { id, dir, moved: false }
    hold.current.wait = window.setTimeout(() => {
      hold.current.moved = true
      moveRef.current(id, dir)
      hold.current.tick = window.setInterval(() => moveRef.current(id, dir), 200)
    }, 350)
  }
  useEffect(() => {
    // finger lifted before the hold started = a tap: one step
    const release = () => {
      const { id, dir, moved } = hold.current
      stopHold()
      if (id && dir && !moved) moveRef.current(id, dir)
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', stopHold)
    return () => {
      stopHold()
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', stopHold)
    }
  }, [])

  const startArrange = () => {
    setQuery('')
    setMsg('')
    setMoved('')
    setArranging(true)
  }
  // Done: save the whole order in one go
  const doneArrange = async () => {
    setArranging(false)
    setMoved('')
    const { error } = await supabase.rpc('set_client_order', { ids: rows.map((r) => r.id) })
    if (error) setMsg(t('Could not save the order. Check net and try again.'))
  }

  const copy = async (id: string, text: string) => {
    setMsg('')
    setCopied({ id, ok: await copyText(text) })
  }
  // under the copied link: "copied", or the link itself to press and hold when copying failed
  const copyNote = (id: string, text: string) =>
    copied?.id === id && (
      <div className="mt-2 flex flex-col gap-1.5" role="status">
        <p className={`text-sm font-bold ${copied.ok ? 'text-ok-ink' : 'text-pri-ink'}`}>
          {copied.ok ? t('Link copied. Send it to your client.') : t('Could not copy. Press and hold the link to copy it.')}
        </p>
        {!copied.ok && <p className="select-all break-all rounded-[12px] bg-field px-3 py-2 text-sm text-ink">{text}</p>}
      </div>
    )

  const activeCount = rows.filter((r) => r.status === 'active').length
  const invitedCount = rows.filter((r) => r.status === 'invited').length
  // ended clients have their own tab; "Clients" is everyone else
  const endedCount = rows.filter((r) => r.status === 'ended').length
  const inTab = rows.filter((r) =>
    filter === 'invited' ? r.status === 'invited' : filter === 'ended' ? r.status === 'ended' : r.status !== 'ended',
  )
  const q = query.trim().toLowerCase()
  const shown = q ? inTab.filter((r) => r.display_name.toLowerCase().includes(q)) : inTab

  const statusChip = (r: Row) => {
    if (r.status === 'active') {
      return needsNudge(r) ? (
        <span className="whitespace-nowrap rounded-full bg-pri px-2.5 py-1 text-xs font-bold text-on-pri">{t('Check in')}</span>
      ) : (
        <span className="inline-flex flex-none items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-ok-ink">
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-ok-soft"><Icon name="check" className="h-2.5 w-2.5" strokeWidth={3.5} /></span>
          {t('Active')}
        </span>
      )
    }
    if (r.status === 'paused') return <Chip tone="warn">{t('Paused')}</Chip>
    if (r.status === 'ended') return <Chip>{t('Ended')}</Chip>
    return null
  }

  const subText = (r: Row) => {
    if (r.status === 'invited') return t('Invite not opened yet')
    if (r.status === 'active') return activityText(activity[r.id])
    if (r.status === 'ended') return t('Open to see their history or restart')
    return ''
  }

  const formOpen = showAdd || !!newLink
  // X closes the form, also after a client was just added (the invite link was keeping it open)
  const closeForm = () => {
    setShowAdd(false)
    setNewLink('')
    setMsg('')
  }

  return (
    <Screen
      top={
        <>
          <div className="flex h-12 items-center justify-between">
            <Link to="/coach/settings" aria-label={t('Your profile')} className="flex h-11 items-center">
              <Avatar name={myName || 'Me'} size={40} src={myPhoto} />
            </Link>
            <button type="button" onClick={() => setShowAdd(true)} className="flex h-10 items-center gap-1.5 rounded-[10px] bg-pri pl-2.5 pr-3.5 text-sm font-bold text-on-pri">
              <Icon name="plus" className="h-[18px] w-[18px]" strokeWidth={2.5} />
              {t('Add client')}
            </button>
          </div>
          <div className="mt-5 flex items-baseline justify-between gap-3">
            <h1 className="big text-[32px]">{t('Clients')}</h1>
            <p className="text-sm text-hero-mut"><b className="font-semibold text-white">{activeCount}</b> {t('Active')}</p>
          </div>
          {/* trial countdown, card failed, plan ends, level change (billing step 2, switch 'billing') */}
          <BillingBanner />
          <div className="mt-5">
            <TopTabs
              label={t('Clients')}
              value={filter}
              onChange={setFilter}
              items={[
                { value: 'all', count: rows.length - endedCount, label: t('Clients') },
                { value: 'invited', count: invitedCount, label: t('Invited') },
                { value: 'ended', count: endedCount, label: t('Ended') },
              ]}
            />
          </div>
        </>
      }
    >
      {msg && !formOpen && <p className="text-sm font-semibold text-mut">{msg}</p>}

      {/* first-time guide for new coaches (switch 'coach_guide') */}
      <CoachGuide rows={rows} onAddClient={() => setShowAdd(true)} onCopy={(r) => copy(r.id, `${window.location.origin}/join/${r.invite_token}`)} />

      {loading && rows.length === 0 && <Loading />}
      {!loading && rows.length === 0 && (
        <div className={`${card} text-center`}>
          <p className="font-bold">{t('No clients yet')}</p>
          <p className="mt-1 text-sm text-mut">{t('Tap + to add your first client and get an invite link.')}</p>
        </div>
      )}
      {/* search, and Arrange to move clients up and down */}
      {inTab.length > 0 && (
        <div className="flex items-center gap-2">
          {arranging ? (
            <p className="min-w-0 flex-1 text-sm font-semibold text-mut">{t('Tap ↑ ↓ to move')}</p>
          ) : (
            <div className="relative min-w-0 flex-1">
              <Icon name="search" className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-mut" />
              <input type="search" aria-label={t('Search clients')} placeholder={t('Search clients')} value={query} onChange={(e) => setQuery(e.target.value)} className={`${input} pl-10`} />
            </div>
          )}
          {inTab.length > 1 && (
            <button type="button" onClick={arranging ? doneArrange : startArrange} className={`h-11 min-h-0 flex-none rounded-full px-4 text-sm font-extrabold ${arranging ? 'bg-hero text-white' : 'bg-field text-ink'}`}>
              {arranging ? t('Done') : t('⇅ Arrange')}
            </button>
          )}
        </div>
      )}
      {q && shown.length === 0 && <p className={`${card} text-center text-sm text-mut`}>{t('No client called "{name}".', { name: query.trim() })}</p>}
      {rows.length > 0 && inTab.length === 0 && <p className={`${card} text-center text-sm text-mut`}>{filter === 'ended' ? t('No ended clients.') : t('Nobody here right now.')}</p>}
      {shown.length > 0 && (
        <ul className="-mt-1 flex flex-col">
          {shown.map((r, i) => (
            <li key={r.id} id={`cl-${r.id}`} className={`border-b border-line py-3 last:border-b-0 ${arranging && moved === r.id ? '-mx-2 rounded-[12px] bg-sec-soft px-2' : ''}`}>
              <div className="flex items-center gap-3.5">
                <Link to={`/coach/clients/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3.5">
                  {r.status === 'invited' && !clientPhotos[r.id] ? (
                    <span aria-hidden="true" className="flex h-11 w-11 flex-none items-center justify-center rounded-[14px] border-2 border-dashed border-line2 font-bold text-mut">
                      {r.display_name.trim()[0]?.toUpperCase() ?? '?'}
                    </span>
                  ) : (
                    <Avatar name={r.display_name} size={44} src={avatarUrl(clientPhotos[r.id])} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-base font-semibold ${r.status === 'ended' ? 'text-mut' : ''}`}>{r.display_name}</span>
                    <span className="block truncate text-[13px] text-mut">{subText(r)}</span>
                  </span>
                </Link>
                {arranging ? (
                  <span className="flex flex-none gap-1.5">
                    {([-1, 1] as const).map((dir) => {
                      const other = shown[i + dir]
                      const off = !other || !!other.pinned !== !!r.pinned
                      return (
                        <button
                          key={dir}
                          type="button"
                          disabled={off}
                          onPointerDown={(e) => { e.preventDefault(); startHold(r.id, dir) }}
                          onContextMenu={(e) => e.preventDefault()}
                          // keyboard (Enter / Space) gives a click with detail 0; finger and mouse move through startHold
                          onClick={(e) => { if (e.detail === 0) move(r.id, dir) }}
                          style={{ WebkitTouchCallout: 'none', touchAction: 'none' }}
                          aria-label={t(dir < 0 ? 'Move {name} up' : 'Move {name} down', { name: r.display_name })}
                          className="flex h-10 min-h-0 w-10 select-none items-center justify-center rounded-[10px] bg-field text-ink disabled:opacity-25"
                        >
                          <Icon name={dir < 0 ? 'up' : 'down'} className="h-5 w-5" strokeWidth={2.5} />
                        </button>
                      )
                    })}
                  </span>
                ) : (
                  <>
                    {r.status === 'invited' ? (
                      <button type="button" onClick={() => copy(r.id, `${window.location.origin}/join/${r.invite_token}`)} className="h-9 min-h-0 flex-none rounded-[10px] bg-hero px-3 text-[13px] font-bold text-white">
                        {t('Copy link')}
                      </button>
                    ) : (
                      statusChip(r)
                    )}
                    <button type="button" onClick={() => togglePin(r)} aria-pressed={!!r.pinned} aria-label={t(r.pinned ? 'Unpin {name}' : 'Pin {name} to the top', { name: r.display_name })} className={`-mr-2 flex h-10 min-h-0 w-9 flex-none items-center justify-center ${r.pinned ? 'text-pri' : 'text-line2'}`}>
                      <Star on={!!r.pinned} />
                    </button>
                  </>
                )}
              </div>
              {r.status === 'invited' && <div className="pl-[58px]">{copyNote(r.id, `${window.location.origin}/join/${r.invite_token}`)}</div>}
            </li>
          ))}
        </ul>
      )}

      {formOpen && (
        <BottomSheet title={t('Add client')} onClose={closeForm}>
          <form onSubmit={add} className="flex flex-col gap-4">
            <div>
              <label htmlFor="new-client" className={label}>{t('New client name')}</label>
              <input id="new-client" className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Mia Rowe')} />
            </div>
            <div>
              <label htmlFor="new-client-pack" className={label}>{t('Sessions with you (optional)')}</label>
              <input id="new-client-pack" className={input} inputMode="numeric" value={packSize} onChange={(e) => setPackSize(e.target.value.replace(/\D/g, ''))} placeholder={t('e.g. 12')} />
              <p className="mt-1.5 text-[13px] leading-snug text-mut">{t('Each finished workout counts as one. Change it any time in Calendar → Session packs.')}</p>
            </div>
            <button disabled={busy} className={btn}>{busy ? t('Adding…') : t('Add client and get invite link')}</button>
            {msg && <p className="text-sm font-semibold text-ok-ink">{msg}</p>}
            {newLink && (
              <div className="rounded-[14px] bg-hero p-3.5 text-white">
                <p className="text-sm font-bold">{t('Invite link')}</p>
                <p className="mt-1 select-all break-all text-[13px] text-hero-mut">{newLink}</p>
                <button type="button" onClick={() => copy('new', newLink)} className={`${btn} mt-3 h-11`}>
                  <Icon name="copy" className="h-4 w-4" /> {t('Copy link')}
                </button>
              </div>
            )}
            {newLink && copyNote('new', newLink)}
          </form>
        </BottomSheet>
      )}
    </Screen>
  )
}
