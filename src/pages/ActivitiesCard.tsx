import { useCallback, useEffect, useState } from 'react'
import { currentUser, supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import { addDays, fmtDate, localDate, mondayOf, parseLocalDate } from '../lib/date'
import { type ActivityKey, type ActivityLog, ACTIVITIES, LEVELS, MINUTES, activityOf, eatBackKcal, estimateKcal } from '../lib/activities'
import { BottomSheet, Icon, Segmented } from '../ui'
import { btn, errorBox, hint, label, secTitle } from '../styles'

// Hobbies = extra activities (81_activities.sql, Update 4 part 2, switch 'activities'; mockup
// https://claude.ai/artifact/QVJ2PFzXReFayXsKNPicqP)
//   NutritionActivities = the trainee's card on Nutrition (+ Activity, the day's list, eat-back note)
//   EatBackPicker       = Off / 50% / 100% (coach's Nutrition targets, or My targets with no coach)
//   ClientActivities    = the coach's card on the client page (this week)

const fmt = (n: number) => n.toLocaleString('en-US')
const nameOf = (k: ActivityKey) => t(activityOf(k).name)
const levelOf = (l: number) => t(LEVELS[l] ?? 'Medium').toLowerCase()

function Row({ a, sub, right }: { a: ActivityLog; sub: string; right: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
      <span aria-hidden="true" className="flex h-11 w-11 flex-none items-center justify-center rounded-[13px] bg-sec-soft text-[20px]">{activityOf(a.activity).icon}</span>
      <span className="min-w-0 flex-1">
        <b className="block truncate">{nameOf(a.activity)}</b>
        <span className="text-sm tabular-nums text-mut">{sub}</span>
      </span>
      {right}
    </div>
  )
}

// one field instead of a long grid: tap it, search or scroll the list, tap an activity
function ActivityPicker({ value, onChange }: { value: ActivityKey; onChange: (k: ActivityKey) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const cur = activityOf(value)
  const needle = q.trim().toLowerCase()
  const shown = needle ? ACTIVITIES.filter((a) => t(a.name).toLowerCase().includes(needle) || a.name.toLowerCase().includes(needle)) : ACTIVITIES
  const pick = (k: ActivityKey) => {
    onChange(k)
    setOpen(false)
    setQ('')
  }
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-[54px] w-full items-center gap-3 rounded-[12px] border-[1.5px] border-line bg-card px-3 text-left font-bold text-ink"
      >
        <span aria-hidden="true" className="flex h-9 w-9 flex-none items-center justify-center rounded-[10px] bg-sec-soft text-[19px]">{cur.icon}</span>
        <span className="min-w-0 flex-1 truncate">{t(cur.name)}</span>
        <Icon name={open ? 'up' : 'down'} className="h-5 w-5 flex-none text-mut" />
      </button>
      {open && (
        <div className="mt-2 overflow-hidden rounded-[12px] border-[1.5px] border-line bg-card">
          <div className="flex items-center gap-2 border-b border-line px-3">
            <Icon name="search" className="h-4 w-4 flex-none text-mut" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('Search activities')}
              aria-label={t('Search activities')}
              className="h-11 min-w-0 flex-1 bg-transparent text-[16px] font-medium text-ink placeholder:text-mut/80 focus:outline-none"
            />
          </div>
          <ul className="max-h-[264px] overflow-y-auto overscroll-contain py-1">
            {shown.map((a) => (
              <li key={a.key}>
                <button
                  type="button"
                  aria-pressed={a.key === value}
                  onClick={() => pick(a.key)}
                  className={`flex min-h-[44px] w-full items-center gap-3 px-3 text-left text-[15px] font-semibold ${a.key === value ? 'bg-field text-ink' : 'text-ink'}`}
                >
                  <span aria-hidden="true" className="w-7 flex-none text-center text-[19px]">{a.icon}</span>
                  <span className="min-w-0 flex-1 truncate">{t(a.name)}</span>
                  {a.key === value && <Icon name="check" className="h-4 w-4 flex-none text-pri-ink" />}
                </button>
              </li>
            ))}
            {!shown.length && <li className="px-3 py-3 text-sm text-mut">{t('Nothing found. Pick Other.')}</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

// "Add activity": pick the activity, minutes and how hard; the estimate updates as you pick
export function AddActivity({ day, kg, onClose, onAdded }: { day: string; kg: number | null; onClose: () => void; onAdded: () => void }) {
  const [act, setAct] = useState<ActivityKey>('running')
  const [minutes, setMinutes] = useState(30)
  const [level, setLevel] = useState(1)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const est = estimateKcal(act, level, minutes, kg)
  const add = async () => {
    setBusy(true)
    setErr('')
    const { error } = await supabase.from('activity_logs').insert({ day, activity: act, minutes, level })
    setBusy(false)
    if (error) return setErr(t('Could not save:') + ' ' + t(error.message))
    onAdded()
  }
  return (
    <BottomSheet title={t('Add activity')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div>
          <p className={label}>{t('What did you do?')}</p>
          <ActivityPicker value={act} onChange={setAct} />
        </div>
        <div>
          <p className={label}>{t('Minutes')}</p>
          <div className="grid grid-cols-5 gap-2">
            {MINUTES.map((m) => (
              <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={`h-11 rounded-full border-[1.5px] text-sm font-bold tabular-nums ${minutes === m ? 'border-ink bg-ink text-white' : 'border-line bg-card text-ink'}`}>{m}</button>
            ))}
          </div>
        </div>
        <div>
          <p className={label}>{t('How hard was it?')}</p>
          <Segmented<string> options={LEVELS.map((l, i) => ({ value: String(i), label: t(l) }))} value={String(level)} onChange={(v) => setLevel(Number(v))} />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-[14px] bg-sec-soft px-4 py-3 text-sec-ink">
          <span className="text-sm font-semibold">{kg ? t('Estimate for {n} kg', { n: kg }) : t('Estimate for 70 kg (add your weight in Progress)')}</span>
          <b className="big flex-none text-[20px] tabular-nums">≈ {fmt(est)} kcal</b>
        </div>
        {err && <p className={errorBox}>{err}</p>}
        <button type="button" disabled={busy} onClick={add} className={btn}>{busy ? t('Saving…') : t('Add {activity}', { activity: t(activityOf(act).name).toLowerCase() })}</button>
      </div>
    </BottomSheet>
  )
}

// trainee, on Nutrition, for the picked day. onTotal tells Nutrition the day's activity calories
export function NutritionActivities({ cid, day, eatBack, solo, onTotal }: { cid: string; day: string; eatBack: number; solo: boolean; onTotal: (kcal: number) => void }) {
  const on = useFeature('activities')
  const [list, setList] = useState<ActivityLog[]>([])
  const [kg, setKg] = useState<number | null>(null)
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const uid = (await currentUser())?.id
    if (!uid) return
    const [{ data }, { data: w }] = await Promise.all([
      supabase.from('activity_logs').select('*').eq('owner_id', uid).eq('day', day).order('created_at'),
      supabase.from('measurements').select('weight_kg').eq('client_row_id', cid).not('weight_kg', 'is', null).order('measured_on', { ascending: false }).order('created_at', { ascending: false }).limit(1),
    ])
    const rows = (data as ActivityLog[] | null) ?? []
    setList(rows)
    onTotal(rows.reduce((s, a) => s + a.kcal, 0))
    setKg(Number(w?.[0]?.weight_kg) || null)
  }, [cid, day, onTotal])
  useEffect(() => {
    if (on && cid) load()
    else onTotal(0)
  }, [on, cid, load, onTotal])

  if (!on) return null
  const total = list.reduce((s, a) => s + a.kcal, 0)
  const extra = eatBackKcal(total, eatBack)
  // instant: gone at once, put back if the delete fails
  const del = async (id: string) => {
    const before = list
    const next = list.filter((a) => a.id !== id)
    setList(next)
    onTotal(next.reduce((s, a) => s + a.kcal, 0))
    setErr('')
    const { error } = await supabase.from('activity_logs').delete().eq('id', id)
    if (error) {
      setList(before)
      onTotal(before.reduce((s, a) => s + a.kcal, 0))
      setErr(t('Could not delete. Check net and tap again.'))
    }
  }
  return (
    <>
      <div className="flex items-center justify-between px-1 pt-1">
        <h2 className={secTitle}>{t('Activities')}</h2>
        <button type="button" onClick={() => setOpen(true)} className="flex h-10 min-h-0 items-center gap-1 rounded-[10px] bg-pri px-3 text-sm font-bold text-on-pri">
          <Icon name="plus" className="h-4 w-4" />{t('Activity')}
        </button>
      </div>
      <div className="sk-card rounded-[16px] bg-card px-4">
        {list.length ? (
          list.map((a) => (
            <Row
              key={a.id}
              a={a}
              sub={t('{min} min · {level}', { min: a.minutes, level: levelOf(a.level) })}
              right={
                <span className="flex flex-none flex-col items-end">
                  <b className="tabular-nums">≈ {fmt(a.kcal)} kcal</b>
                  <button type="button" onClick={() => del(a.id)} className="min-h-0 py-1 text-[13px] font-bold text-pri-ink">{t('Delete')}</button>
                </span>
              }
            />
          ))
        ) : (
          <p className="py-4 text-sm text-mut">{t('No activities on this day. Did football, a run or a swim? Add it here.')}</p>
        )}
      </div>
      {list.length > 0 && (
        eatBack ? (
          <p className="rounded-[12px] bg-ok-soft px-3 py-2.5 text-[13px] font-semibold text-ok-ink">
            {solo ? t('You add {pct}% of activity calories: +{n} kcal to this day’s target.', { pct: eatBack, n: fmt(extra) }) : t('Your coach adds {pct}% of activity calories: +{n} kcal to this day’s target.', { pct: eatBack, n: fmt(extra) })}
          </p>
        ) : (
          <p className="rounded-[12px] bg-field px-3 py-2.5 text-[13px] text-mut">
            {solo ? t('Not added to your food target. You can change this in My targets.') : t('Not added to your food target. Your coach decides if you can eat these calories back.')}
          </p>
        )
      )}
      {err && <p className={errorBox}>{err}</p>}
      {open && <AddActivity day={day} kg={kg} onClose={() => setOpen(false)} onAdded={() => { setOpen(false); load() }} />}
    </>
  )
}

// Off / 50% / 100%: how much of the activity calories goes on top of the food target
export function EatBackPicker({ value, onChange, coach = false }: { value: number; onChange: (v: number) => void; coach?: boolean }) {
  return (
    <div>
      <p className={label}>{t('Eat back activity calories')}</p>
      <Segmented<string>
        options={[{ value: '0', label: t('Off') }, { value: '50', label: '50%' }, { value: '100', label: '100%' }]}
        value={String(value)}
        onChange={(v) => onChange(Number(v))}
      />
      <p className={`${hint} mt-2`}>
        {coach
          ? t('How much of the calories from the client’s activities (football, a run…) is added to their food target. Off = not added. Program workouts and steps never count.')
          : t('How much of the calories from your activities (football, a run…) is added to your food target. Program workouts and steps never count.')}
      </p>
    </div>
  )
}

// coach, on the client page: this week's activities (only while the client is active or paused)
export function ClientActivities({ ownerId, eatBack }: { ownerId: string; eatBack: number }) {
  const on = useFeature('activities')
  const [list, setList] = useState<ActivityLog[]>([])
  useEffect(() => {
    if (!on) return
    const from = mondayOf(localDate())
    supabase.from('activity_logs').select('*').eq('owner_id', ownerId).gte('day', from).lte('day', addDays(from, 6)).order('day', { ascending: false }).order('created_at', { ascending: false })
      .then(({ data }) => setList((data as ActivityLog[] | null) ?? []))
  }, [on, ownerId])
  if (!on) return null
  const total = list.reduce((s, a) => s + a.kcal, 0)
  const today = localDate()
  return (
    <div className="sk-card flex flex-col gap-1 rounded-[16px] bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="big text-[19px]">{t('Activities')}</p>
        {list.length > 0 && <span className="text-sm font-bold tabular-nums text-mut">≈ {fmt(total)} kcal {t('this week')}</span>}
      </div>
      {list.length ? (
        <div>
          {list.map((a) => (
            <Row
              key={a.id}
              a={a}
              sub={`${a.day === today ? t('Today') : fmtDate(parseLocalDate(a.day), { weekday: 'short' })} · ${t('{min} min · {level}', { min: a.minutes, level: levelOf(a.level) })}`}
              right={<b className="flex-none tabular-nums">≈ {fmt(a.kcal)} kcal</b>}
            />
          ))}
        </div>
      ) : (
        <p className={`${hint} mt-1`}>{t('No activities this week. Sports outside the program (football, a run, a swim) show here with their calories.')}</p>
      )}
      <p className={`${hint} mt-1`}>
        {eatBack ? t('Eat back: {pct}%. Change it in Nutrition targets → Edit.', { pct: eatBack }) : t('Eat back: Off. These calories are not added to the food target. Change it in Nutrition targets → Edit.')}
      </p>
    </div>
  )
}
