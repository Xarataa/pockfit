import { useEffect, useRef, useState } from 'react'
import { useKept } from '../lib/kept'
import { useParams } from 'react-router-dom'
import { localDate } from '../lib/date'
import { assignProgram } from '../lib/program'
import { supabase } from '../lib/supabase'
import { btn, btnSecondary, btnSmall, card, errorBox, formBox, input, label, list } from '../styles'
import { BottomSheet, ExThumb, Icon, Screen, TopBack } from '../ui'
import { exText, muscleGroup, t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import { MEASURES, type Measure, fmtSecs, measureOf, parseTime, planText, supersetLabels } from '../lib/exAmount'

// rest = a rest day (123): no exercises, the trainee sees "Today is a rest day" on that date
type Day = { id: string; day_number: number; name: string; week?: number | null; rest?: boolean }
// alt_exercise_id = "If taken, do:" (64_taken_alternatives.sql); measure / link_next / drops = 121 (part 2)
type PEx = { id: string; day_id: string; exercise_id: string; position: number; sets: number; reps: string; notes: string | null; alt_exercise_id?: string | null; measure?: Measure; link_next?: boolean; drops?: number; exName?: string; hasVideo?: boolean; place?: string | null }

const TIME_CHIPS = [30, 45, 60, 90, 120, 180]

// "What does it count?" + the amount box (reps text, time "1:30", or metres) + drop sets.
// Shared by "Add exercise" and "Edit" (mock-up program-builder-weeks.png, screen 4).
function AmountFields({ idp, measure, sets, amount, drops, onChange }: {
  idp: string; measure: Measure; sets: string; amount: string; drops: number
  onChange: (p: { measure?: Measure; sets?: string; amount?: string; drops?: number }) => void
}) {
  const names: Record<Measure, string> = { reps: t('Reps'), time: t('Time'), distance: t('Distance') }
  const defaults: Record<Measure, string> = { reps: '10', time: '1:00', distance: '400' }
  return (
    <>
      <div>
        <p className={label}>{t('What does it count?')}</p>
        <div role="group" aria-label={t('What does it count?')} className="grid grid-cols-3 gap-1 rounded-[12px] bg-field p-1">
          {MEASURES.map((m) => (
            <button key={m} type="button" aria-pressed={measure === m}
              onClick={() => m !== measure && onChange({ measure: m, amount: defaults[m], drops: m === 'reps' ? drops : 0 })}
              className={`h-11 min-h-0 rounded-[10px] text-sm font-bold transition-colors duration-150 ${measure === m ? 'bg-card text-ink shadow-sm' : 'text-mut'}`}>{names[m]}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={`${idp}-sets`} className={label}>{t('Sets')}</label>
          <input id={`${idp}-sets`} className={input} inputMode="numeric" value={sets} onChange={(e) => onChange({ sets: e.target.value.replace(/\D/g, '').slice(0, 2) })} />
        </div>
        <div>
          <label htmlFor={`${idp}-amt`} className={label}>{measure === 'time' ? t('Time (min:sec)') : measure === 'distance' ? t('Distance (m)') : t('Reps')}</label>
          <input id={`${idp}-amt`} className={input} inputMode={measure === 'reps' ? 'text' : measure === 'time' ? 'decimal' : 'numeric'} value={amount}
            onChange={(e) => onChange({ amount: measure === 'distance' ? e.target.value.replace(/\D/g, '').slice(0, 5) : e.target.value.slice(0, 12) })}
            placeholder={measure === 'time' ? '1:30' : measure === 'distance' ? '400' : t('e.g. 8-12')} />
        </div>
      </div>
      {measure === 'time' && (
        <div role="group" aria-label={t('Quick times')} className="-mt-1 flex flex-wrap gap-1.5">
          {TIME_CHIPS.map((s) => {
            const on = parseTime(amount) === s
            return (
              <button key={s} type="button" aria-pressed={on} onClick={() => onChange({ amount: fmtSecs(s) })}
                className={`h-11 min-h-0 min-w-[56px] rounded-full px-3 text-sm font-bold tabular-nums ${on ? 'bg-ink text-card' : 'border-[1.5px] border-line bg-card text-ink'}`}>{fmtSecs(s)}</button>
            )
          })}
        </div>
      )}
      {measure === 'reps' && (
        <div>
          <p className={label}>{t('Drop sets after the last set')}</p>
          <div role="group" aria-label={t('Drop sets after the last set')} className="grid grid-cols-4 gap-1 rounded-[12px] bg-field p-1">
            {[0, 1, 2, 3].map((n) => (
              <button key={n} type="button" aria-pressed={drops === n} onClick={() => onChange({ drops: n })}
                className={`h-11 min-h-0 rounded-[10px] text-sm font-bold transition-colors duration-150 ${drops === n ? 'bg-card text-ink shadow-sm' : 'text-mut'}`}>{n === 0 ? t('None') : n}</button>
            ))}
          </div>
          {drops > 0 && <p className="mt-1 text-xs text-mut">{t('Right after the last set: about 20% lighter each time, no rest.')}</p>}
        </div>
      )}
    </>
  )
}

// what is saved in "reps": the reps text, the seconds, or the metres; null = not valid
const amountToSave = (m: Measure, amount: string): string | null => {
  if (m === 'time') { const s = parseTime(amount); return s ? String(s) : null }
  if (m === 'distance') { const d = parseInt(amount, 10); return d > 0 ? String(d) : null }
  return amount.trim() || null
}
// the other way, for the edit box: 180 → "3:00"
const amountToEdit = (m: Measure, reps: string) => (m === 'time' && /^\d+$/.test(reps) ? fmtSecs(parseInt(reps, 10)) : reps)
type ExLib = { id: string; name: string; muscle_group?: string | null }
type ClientOpt = { id: string; display_name: string }

// search your library by name or muscle group and tap one
function ExercisePicker({ lib, onPick, inputId }: { lib: ExLib[]; onPick: (id: string) => void; inputId: string }) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const shown = q ? lib.filter((l) => l.name.toLowerCase().includes(q) || (l.muscle_group ?? '').toLowerCase().includes(q)) : lib
  return (
    <>
      <label className="flex h-12 items-center gap-2.5 rounded-[14px] border border-line bg-field px-4 text-mut">
        <Icon name="search" className="h-5 w-5 flex-none" />
        <input
          id={inputId}
          className="h-full min-w-0 flex-1 bg-transparent text-ink placeholder:text-mut focus:outline-none"
          placeholder={t('Search exercises')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
      </label>
      <div className="mt-2 max-h-60 overflow-y-auto rounded-[14px] border border-line bg-card">
        {shown.map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => { onPick(l.id); setQuery('') }}
            className="flex w-full items-center gap-2 border-b border-line px-4 py-2.5 text-left last:border-b-0"
          >
            <span className="min-w-0 flex-1 truncate font-bold">{l.name}</span>
            {l.muscle_group && <span className="flex-none text-xs text-mut">{muscleGroup(l.muscle_group)}</span>}
          </button>
        ))}
        {shown.length === 0 && <p className="px-4 py-3 text-sm text-mut">{t('Nothing matches')}</p>}
      </div>
    </>
  )
}

// shop = a PockFit shop program opened from Admin → Programs (126): same builder, back to the admin, no "Assign"
export default function ProgramBuilder({ shop = false }: { shop?: boolean }) {
  const { id } = useParams()
  const [pname, setPname] = useKept(`ProgramBuilder.ProgramBuilder.pname.${id}`, '')
  const [days, setDays] = useKept<Day[]>(`ProgramBuilder.ProgramBuilder.days.${id}`, [])
  const [exs, setExs] = useKept<PEx[]>(`ProgramBuilder.ProgramBuilder.exs.${id}`, [])
  const [lib, setLib] = useKept<ExLib[]>(`ProgramBuilder.ProgramBuilder.lib.${id}`, [])
  const [clients, setClients] = useKept<ClientOpt[]>(`ProgramBuilder.ProgramBuilder.clients.${id}`, [])
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [assignClient, setAssignClient] = useState('')
  const [startDate, setStartDate] = useState(localDate())

  // per-day local form
  const [addExDay, setAddExDay] = useState('')
  const [addExId, setAddExId] = useState('')
  const [addSets, setAddSets] = useState('3')
  const [addReps, setAddReps] = useState('10')
  const [addMeasure, setAddMeasure] = useState<Measure>('reps')
  const [addDrops, setAddDrops] = useState(0)
  // editing one exercise row (sets, reps, note, swap) and renaming a day
  const [editRow, setEditRow] = useState<{ id: string; sets: string; reps: string; notes: string; exId: string; altId: string; altPicking?: boolean; measure: Measure; drops: number } | null>(null)
  const takenOn = useFeature('taken_alternatives')
  const [renameTo, setRenameTo] = useState<string | null>(null)
  // which day is shown, which exercise row has its menu open, which panels are open
  const [selDay, setSelDay] = useKept(`ProgramBuilder.ProgramBuilder.selDay.${id}`, '')
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [showAssign, setShowAssign] = useState(false)
  // weeks (120): "different each week" programs show week tabs; every day belongs to one week
  const [weekly, setWeekly] = useKept(`ProgramBuilder.ProgramBuilder.weekly.${id}`, false)
  const [selWeek, setSelWeek] = useKept(`ProgramBuilder.ProgramBuilder.selWeek.${id}`, 1)
  const [sheet, setSheet] = useState<'copyWeek' | 'overview' | 'rule' | null>(null)
  // program rule (122): after the last day start again or stop; +kg every N rounds (0 kg = off)
  const [rule, setRule] = useKept(`ProgramBuilder.ProgramBuilder.rule.${id}`, { after: 'loop' as 'loop' | 'stop', kg: 0, every: 2 })
  const [draft, setDraft] = useState({ after: 'loop' as 'loop' | 'stop', kg: '0', every: 2 })
  const [busyRule, setBusyRule] = useState(false)
  const [copyN, setCopyN] = useState('1')
  const [copyChange, setCopyChange] = useState<'none' | 'reps' | 'sets'>('reps')
  const [busyCopy, setBusyCopy] = useState(false)
  const weeks = [...new Set(days.map((d) => d.week ?? 1))].sort((a, b) => a - b)
  const curWeek = weeks.includes(selWeek) ? selWeek : (weeks[0] ?? 1)
  const shownDays = weekly ? days.filter((d) => (d.week ?? 1) === curWeek) : days
  const curDay = shownDays.find((d) => d.id === selDay) ?? shownDays[0]
  // the number in an automatic name: weekly days count inside their week (Week 2 Day 3 = 203 -> 3)
  const dayNo = (n: number) => (weekly ? n % 100 : n)

  // everything in one go: the requests run at the same time instead of one after another
  const load = async () => {
    if (!id) return
    const { data: sess } = await supabase.auth.getSession()
    const uid = sess.session?.user.id ?? ''
    const [{ data: p }, { data: d }, { data: pe }, { data: libRows }, { data: cl }] = await Promise.all([
      supabase.from('programs').select('*').eq('id', id).single(),
      supabase.from('program_days').select('*').eq('program_id', id).order('day_number'),
      supabase.from('program_exercises').select('*, program_days!inner(program_id)').eq('program_days.program_id', id).eq('hidden', false).order('position'),
      // own exercises + starter library (coach_id is null); also gives names for the program's exercises
      supabase.from('exercises').select('id,name,name_ka,name_ru,muscle_group,video_path,place').or(`coach_id.eq.${uid},coach_id.is.null`).order('name'),
      supabase.from('clients').select('id,display_name').eq('coach_id', uid).neq('status', 'ended').order('display_name'),
    ])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (p) setPname((p as any).name)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (p) setWeekly(!!(p as any).weekly)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (p) setRule({ after: (p as any).after_last === 'stop' ? 'stop' : 'loop', kg: Number((p as any).add_kg ?? 0), every: Number((p as any).add_every ?? 2) })
    setDays((d as Day[]) ?? [])
    const libList = ((libRows as (ExLib & { name_ka: string | null; video_path: string | null; place: string | null })[]) ?? []).map(exText)
    const byId: Record<string, { name: string; video_path: string | null; place?: string | null }> = {}
    for (const r of libList) byId[r.id] = r
    setExs(((pe as PEx[]) ?? []).map((x) => ({ ...x, exName: byId[x.exercise_id]?.name ?? '?', hasVideo: !!byId[x.exercise_id]?.video_path, place: byId[x.exercise_id]?.place ?? null })))
    setLib(libList)
    setClients((cl as ClientOpt[]) ?? [])
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const saveName = async () => {
    const { error } = await supabase.from('programs').update({ name: pname }).eq('id', id)
    setMsg(error ? error.message : t('Name saved.'))
  }

  // changes show on screen at once and are saved in the background; on an error the screen is fixed again
  // fast double taps used to add two days with the same number; one add at a time
  const adding = useRef(false)
  const isTemp = (x: { id: string }) => x.id.startsWith('tmp-')

  // toWeek: weekly programs add the day at the end of that week (a new week number starts a new week)
  const addDay = async (toWeek?: number, rest = false) => {
    if (adding.current) return
    adding.current = true
    setErr('')
    const w = weekly ? (toWeek ?? curWeek) : null
    const n = w ? days.filter((d) => d.week === w).reduce((m, d) => Math.max(m, d.day_number), w * 100) + 1 : days.reduce((m, d) => Math.max(m, d.day_number), 0) + 1
    // workout days are numbered without the rest days: Day 1, Day 2, Rest, Day 3
    const workNo = days.filter((d) => !d.rest && (w ? d.week === w : true)).length + 1
    const tmp: Day = { id: `tmp-day-${n}`, day_number: n, name: rest ? t('Rest') : t('Day {n}', { n: workNo }), week: w, rest }
    setDays((ds) => [...ds, tmp].sort((a, b) => a.day_number - b.day_number))
    setSelDay(tmp.id)
    if (w) setSelWeek(w)
    try {
      const { data, error } = await supabase.from('program_days').insert({ program_id: id, day_number: n, name: tmp.name, week: w, ...(rest ? { rest: true } : {}) }).select().single()
      if (error || !data) {
        setDays((ds) => ds.filter((x) => x.id !== tmp.id))
        setSelDay('')
        return setErr(`${t('Could not save:')} ${error?.message ?? ''}`)
      }
      setDays((ds) => ds.map((x) => (x.id === tmp.id ? (data as Day) : x)))
      setSelDay((cur) => (cur === tmp.id ? (data as Day).id : cur))
    } finally {
      adding.current = false
    }
  }

  // plain words for errors on day/exercise changes (shown at the top, near the list)
  const listError = (error: { code?: string; message: string }, what: string) =>
    setErr(error.code === '23503'
      ? (what === 'day' ? t("Can't delete this day: a client already logged workouts with it. Make a copy of the program (Duplicate) and change the copy instead.") : t("Can't delete this exercise: a client already logged workouts with it. Make a copy of the program (Duplicate) and change the copy instead."))
      : `${t('Could not save:')} ${error.message}`)

  const delDay = async (dayId: string) => {
    if (dayId.startsWith('tmp-')) return
    setErr('')
    const before = days
    setDays((ds) => ds.filter((x) => x.id !== dayId))
    setSelDay('')
    const { error } = await supabase.from('program_days').delete().eq('id', dayId)
    if (error) {
      setDays(before)
      setSelDay(dayId)
      listError(error, 'day')
    }
  }

  const addExercise = async (e: React.FormEvent) => {
    e.preventDefault()
    const dayId = addExDay || curDay?.id || ''
    if (!dayId || !addExId) return setMsg(t('Pick an exercise.'))
    const amt = amountToSave(addMeasure, addReps)
    if (!amt) return setMsg(addMeasure === 'time' ? t('Write the time like 1:30.') : addMeasure === 'distance' ? t('Write the distance in metres.') : t('Write the reps.'))
    if (dayId.startsWith('tmp-') || adding.current) return
    adding.current = true
    setErr('')
    const libEx = lib.find((x) => x.id === addExId) as (ExLib & { video_path?: string | null; place?: string | null }) | undefined
    const pos = exs.filter((x) => x.day_id === dayId).reduce((m, x) => Math.max(m, x.position), 0) + 1
    // the extra columns are only sent when they differ from the default, so plain exercises save exactly as before
    const row = { day_id: dayId, exercise_id: addExId, position: pos, sets: parseInt(addSets) || 3, reps: amt, ...(addMeasure !== 'reps' ? { measure: addMeasure } : {}), ...(addDrops ? { drops: addDrops } : {}) }
    const tmp: PEx = { ...row, id: `tmp-ex-${Date.now()}`, notes: null, exName: libEx?.name ?? '?', hasVideo: !!libEx?.video_path, place: libEx?.place ?? null }
    setExs((xs) => [...xs, tmp])
    setAddExId('')
    setShowAdd(false)
    setMsg('')
    try {
      const { data, error } = await supabase.from('program_exercises').insert(row).select().single()
      if (error || !data) {
        setExs((xs) => xs.filter((x) => x.id !== tmp.id))
        return setErr(`${t('Could not save:')} ${error?.message ?? ''}`)
      }
      setExs((xs) => xs.map((x) => (x.id === tmp.id ? { ...(data as PEx), exName: tmp.exName, hasVideo: tmp.hasVideo, place: tmp.place } : x)))
    } finally {
      adding.current = false
    }
  }

  const move = async (row: PEx, dir: -1 | 1) => {
    const sameDay = exs.filter((x) => x.day_id === row.day_id).sort((a, b) => a.position - b.position)
    const i = sameDay.findIndex((x) => x.id === row.id)
    const j = i + dir
    if (j < 0 || j >= sameDay.length) return
    const a = sameDay[i]
    const b = sameDay[j]
    if (isTemp(a) || isTemp(b)) return
    setErr('')
    // swap on screen first, then save both at the same time
    setExs((xs) => xs.map((x) => (x.id === a.id ? { ...x, position: b.position } : x.id === b.id ? { ...x, position: a.position } : x)))
    const [r1, r2] = await Promise.all([
      supabase.from('program_exercises').update({ position: b.position }).eq('id', a.id),
      supabase.from('program_exercises').update({ position: a.position }).eq('id', b.id),
    ])
    const error = r1.error ?? r2.error
    if (error) {
      listError(error, 'exercise')
      load() // show what was really saved
    }
  }

  const delEx = async (exId: string) => {
    if (exId.startsWith('tmp-')) return
    setErr('')
    const before = exs
    setExs((xs) => xs.filter((x) => x.id !== exId))
    const { error } = await supabase.from('program_exercises').delete().eq('id', exId)
    if (error?.code === '23503') {
      const { error: hideErr } = await supabase.from('program_exercises').update({ hidden: true }).eq('id', exId)
      if (!hideErr) return
      setExs(before)
      return listError(hideErr, 'exercise')
    }
    if (error) {
      setExs(before)
      listError(error, 'exercise')
    }
  }

  // save sets/reps/note, and swap the exercise if another one was picked.
  // A swap of an exercise clients already logged hides the old row and adds a new one in its place,
  // so their history still shows what they really did.
  const saveEdit = async (x: PEx) => {
    if (!editRow || isTemp(x)) return
    setErr('')
    const amt = amountToSave(editRow.measure, editRow.reps)
    if (!amt) return setErr(editRow.measure === 'time' ? t('Write the time like 1:30.') : editRow.measure === 'distance' ? t('Write the distance in metres.') : t('Write the reps.'))
    const fields = {
      sets: Math.max(1, parseInt(editRow.sets) || x.sets), reps: amt, notes: editRow.notes.trim() || null,
      measure: editRow.measure, drops: editRow.measure === 'reps' ? editRow.drops : 0,
      // "If taken, do:" only while the update is on (otherwise the saved pick is left as it is)
      ...(takenOn ? { alt_exercise_id: editRow.altId && editRow.altId !== editRow.exId ? editRow.altId : null } : {}),
    }
    const swap = editRow.exId !== x.exercise_id
    const libEx = lib.find((l) => l.id === editRow.exId) as (ExLib & { video_path?: string | null; place?: string | null }) | undefined
    const before = exs
    setExs((xs) => xs.map((r) => (r.id === x.id ? { ...r, ...fields, exercise_id: editRow.exId, exName: swap ? libEx?.name ?? '?' : r.exName, hasVideo: swap ? !!libEx?.video_path : r.hasVideo, place: swap ? libEx?.place ?? null : r.place } : r)))
    setEditRow(null)
    setOpenRow(null)
    if (!swap) {
      const { error } = await supabase.from('program_exercises').update(fields).eq('id', x.id)
      if (error) { setExs(before); listError(error, 'exercise') }
      return
    }
    const { count } = await supabase.from('set_logs').select('id', { count: 'exact', head: true }).eq('program_exercise_id', x.id)
    if (!count) {
      const { error } = await supabase.from('program_exercises').update({ ...fields, exercise_id: libEx?.id ?? x.exercise_id }).eq('id', x.id)
      if (error) { setExs(before); listError(error, 'exercise') }
      return
    }
    const [{ data: added, error: addErr }, { error: hideErr }] = await Promise.all([
      supabase.from('program_exercises').insert({ day_id: x.day_id, exercise_id: editRow.exId, position: x.position, link_next: !!x.link_next, ...(takenOn ? {} : { alt_exercise_id: x.alt_exercise_id ?? null }), ...fields }).select().single(),
      supabase.from('program_exercises').update({ hidden: true }).eq('id', x.id),
    ])
    if (addErr || hideErr || !added) {
      listError((addErr ?? hideErr)!, 'exercise')
      return load()
    }
    setExs((xs) => xs.map((r) => (r.id === x.id ? { ...(added as PEx), exName: libEx?.name ?? '?', hasVideo: !!libEx?.video_path, place: libEx?.place ?? null } : r)))
  }

  // superset: join this exercise with the next one (A1 + A2), or split them again
  const toggleLink = async (x: PEx) => {
    if (isTemp(x)) return
    setErr('')
    const on = !x.link_next
    setExs((xs) => xs.map((r) => (r.id === x.id ? { ...r, link_next: on } : r)))
    setOpenRow(null)
    const { error } = await supabase.from('program_exercises').update({ link_next: on }).eq('id', x.id)
    if (error) {
      setExs((xs) => xs.map((r) => (r.id === x.id ? { ...r, link_next: !on } : r)))
      listError(error, 'exercise')
    }
  }

  const renameDay = async (day: Day) => {
    const name = (renameTo ?? '').trim().slice(0, 60)
    setRenameTo(null)
    if (!name || name === day.name || isTemp(day)) return
    setDays((ds) => ds.map((d) => (d.id === day.id ? { ...d, name } : d)))
    const { error } = await supabase.from('program_days').update({ name }).eq('id', day.id)
    if (error) {
      setDays((ds) => ds.map((d) => (d.id === day.id ? { ...d, name: day.name } : d)))
      setErr(`${t('Could not save:')} ${error.message}`)
    }
  }

  // swap the day with the one before/after it; automatic names ("Day 2") follow the new number
  const moveDay = async (day: Day, dir: -1 | 1) => {
    const sorted = [...shownDays].sort((a, b) => a.day_number - b.day_number)
    const other = sorted[sorted.findIndex((d) => d.id === day.id) + dir]
    if (!other || isTemp(day) || isTemp(other)) return
    const rename = (d: Day, n: number) => (d.name === t('Day {n}', { n: dayNo(d.day_number) }) || d.name === `Day ${dayNo(d.day_number)}` ? t('Day {n}', { n: dayNo(n) }) : d.name)
    const a = { ...day, day_number: other.day_number, name: rename(day, other.day_number) }
    const b = { ...other, day_number: day.day_number, name: rename(other, day.day_number) }
    const before = days
    setDays((ds) => ds.map((d) => (d.id === a.id ? a : d.id === b.id ? b : d)).sort((x, y) => x.day_number - y.day_number))
    const [r1, r2] = await Promise.all([
      supabase.from('program_days').update({ day_number: a.day_number, name: a.name }).eq('id', a.id),
      supabase.from('program_days').update({ day_number: b.day_number, name: b.name }).eq('id', b.id),
    ])
    const error = r1.error ?? r2.error
    if (error) {
      setDays(before)
      setErr(`${t('Could not save:')} ${error.message}`)
    }
  }

  const setWeeklyMode = async (on: boolean) => {
    if (on === weekly) return
    setErr('')
    const { error } = await supabase.rpc('set_program_weekly', { prog: id, on_off: on })
    if (error) return setErr(t(error.message))
    setSelWeek(1)
    load()
  }

  const copyDay = async (day: Day) => {
    if (isTemp(day)) return
    setErr('')
    const { data, error } = await supabase.rpc('copy_program_day', { day: day.id })
    if (error) return setErr(t(error.message))
    await load()
    setSelDay(String(data))
    setMsg(t('{day} copied.', { day: day.name }))
  }

  const copyWeek = async () => {
    const copies = Math.max(1, Math.min(26, parseInt(copyN, 10) || 1))
    setBusyCopy(true)
    setErr('')
    const { data, error } = await supabase.rpc('copy_program_week', {
      prog: id, from_week: curWeek, copies, add_reps: copyChange === 'reps' ? 1 : 0, add_sets: copyChange === 'sets' ? 1 : 0,
    })
    setBusyCopy(false)
    if (error) return setErr(t(error.message))
    setSheet(null)
    await load()
    setSelWeek(Number(data))
    setSelDay('')
    setMsg(copies === 1 ? t('Week {n} copied.', { n: curWeek }) : t('Week {n} copied into {count} new weeks.', { n: curWeek, count: copies }))
  }

  const openRule = () => {
    // shop programs (129): no "after the last day" choice, they always end after their last workout
    setDraft({ after: shop ? 'loop' : rule.after, kg: String(rule.kg), every: rule.every })
    setSheet('rule')
  }
  const draftKg = Math.round(Math.min(50, Math.max(0, Number(draft.kg.replace(',', '.')) || 0)) * 100) / 100
  const saveRule = async () => {
    setBusyRule(true)
    setErr('')
    const { error } = await supabase.from('programs').update({ after_last: draft.after, add_kg: draft.after === 'loop' ? draftKg : 0, add_every: draft.every }).eq('id', id)
    setBusyRule(false)
    if (error) return setErr(`${t('Could not save:')} ${error.message}`)
    setRule({ after: draft.after, kg: draft.after === 'loop' ? draftKg : 0, every: draft.every })
    setSheet(null)
  }

  const assign = async () => {
    if (!assignClient) return setMsg(t('Pick a client.'))
    const error = await assignProgram(assignClient, id!, startDate)
    setMsg(error ? error.message : startDate > localDate() ? t('Assigned. Your client sees it in Today from the start date.') : t('Assigned. Your client sees it in Today.'))
    if (!error) setShowAssign(false)
  }

  const dayExs = exs.filter((x) => x.day_id === curDay?.id).sort((a, b) => a.position - b.position)
  const ssLabels = supersetLabels(dayExs)
  const pickedEx = lib.find((l) => l.id === addExId)

  return (
    <Screen
      top={
        <>
          <TopBack to={shop ? '/admin' : '/coach/programs'} title={<span className="text-[14px] font-medium text-hero-mut">{t('Program builder')}</span>} />
          {shop && <span className="mt-2 inline-flex rounded-full bg-sec px-2.5 py-1 text-[11px] font-extrabold text-white">{t('PockFit shop program')}</span>}
          <div className="mt-3.5 flex gap-2">
            <label htmlFor="pb-name" className="sr-only">{t('Program name')}</label>
            <input id="pb-name" className="big h-[52px] min-w-0 flex-1 rounded-[12px] border-[1.5px] border-white/20 bg-white/6 px-3.5 text-[24px] text-white focus:outline-none" value={pname} onChange={(e) => setPname(e.target.value)} />
            <button type="button" onClick={saveName} className="h-[52px] flex-none rounded-[12px] bg-pri px-4 text-sm font-bold text-on-pri">{t('Save name')}</button>
          </div>
          <div role="group" aria-label={t('Program type')} className="mt-3 grid grid-cols-2 gap-1 rounded-[12px] bg-white/10 p-1">
            {([[false, t('Same every week')], [true, t('Different each week')]] as [boolean, string][]).map(([v, l]) => (
              <button key={l} type="button" aria-pressed={weekly === v} onClick={() => setWeeklyMode(v)}
                className={`h-11 min-h-0 rounded-[10px] px-2 text-[13px] font-bold leading-tight ${weekly === v ? 'bg-white text-ink' : 'text-hero-mut'}`}>{l}</button>
            ))}
          </div>
          {weekly && (
            <div role="group" aria-label={t('Weeks')} className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4">
              {weeks.map((w) => (
                <button key={w} type="button" aria-pressed={curWeek === w} onClick={() => { setSelWeek(w); setSelDay(''); setOpenRow(null) }}
                  className={`h-11 min-h-0 flex-none whitespace-nowrap rounded-full px-3.5 text-[13px] font-bold ${curWeek === w ? 'bg-white text-ink' : 'border-[1.5px] border-white/25 text-white'}`}>{t('Week {n}', { n: w })}</button>
              ))}
              <button type="button" onClick={() => addDay((weeks[weeks.length - 1] ?? 0) + 1)}
                className="h-11 min-h-0 flex-none whitespace-nowrap rounded-full border-[1.5px] border-dashed border-white/30 px-3.5 text-[13px] font-bold text-hero-mut">+ {t('Week')}</button>
            </div>
          )}
          <div role="group" aria-label={t('Days')} className="mt-3 flex flex-wrap items-end gap-x-5">
            {shownDays.map((d) => {
              const on = curDay?.id === d.id
              return (
                <button key={d.id} type="button" aria-pressed={on} onClick={() => { setSelDay(d.id); setOpenRow(null); setRenameTo(null) }} className={`inline-flex h-[46px] items-center gap-1.5 text-[15px] ${on ? 'font-bold text-white shadow-[inset_0_-3px_0_var(--color-pri)]' : 'font-medium text-hero-mut'}`}>
                  {d.rest && <Icon name="moon" className="h-4 w-4" />}
                  {d.name}
                </button>
              )
            })}
          </div>
        </>
      }
    >
      {err && <p className={errorBox}>{err}</p>}

      {days.length > 0 && (
        <button type="button" onClick={openRule} className="flex min-h-14 w-full items-center gap-3 rounded-[16px] bg-card px-3.5 py-2.5 text-left">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px] bg-ok-soft text-ok-ink"><Icon name="trend" className="h-5 w-5" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold">{shop ? t('Weight increase') : t('Program rule')}</span>
            <span className="block truncate text-sm text-mut">
              {shop
                ? (rule.kg > 0 ? (rule.every === 1 ? t('+{kg} kg every round', { kg: rule.kg }) : t('+{kg} kg every {n} rounds', { kg: rule.kg, n: rule.every })) : t('Off'))
                : <>
                  {rule.after === 'stop' ? t('Stops after the last day') : t('Starts again after the last day')}
                  {rule.kg > 0 && ` · ${rule.every === 1 ? t('+{kg} kg every round', { kg: rule.kg }) : t('+{kg} kg every {n} rounds', { kg: rule.kg, n: rule.every })}`}
                </>}
            </span>
          </span>
          <Icon name="next" className="h-5 w-5 flex-none text-mut" />
        </button>
      )}

      {sheet === 'rule' && (
        <BottomSheet title={shop ? t('Weight increase') : t('Program rule')} sub={shop ? t('The program ends when its last workout is done.') : t('What happens after the last day')} onClose={() => setSheet(null)}>
          <div className="flex flex-col gap-4">
            {!shop && <div>
              <p className={label}>{t('After the last day')}</p>
              <div className="flex flex-col gap-2">
                {([
                  ['loop', t('Starts again (loop)'), t('Day 1 comes again, round after round.')],
                  ['stop', t('Stops (program finished)'), t('When every day is done once, the client sees that the program is finished.')],
                ] as ['loop' | 'stop', string, string][]).map(([k, l, d]) => (
                  <button key={k} type="button" aria-pressed={draft.after === k} onClick={() => setDraft({ ...draft, after: k })}
                    className={`flex min-h-14 items-center gap-3 rounded-[12px] border-[1.5px] px-3 py-2 text-left ${draft.after === k ? 'border-ink bg-field' : 'border-line bg-card'}`}>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${draft.after === k ? 'font-extrabold' : 'font-bold'}`}>{l}</span>
                      <span className="block text-xs text-mut">{d}</span>
                    </span>
                    <span className={`h-5 w-5 flex-none rounded-full ${draft.after === k ? 'border-[6px] border-ink' : 'border-2 border-line2'}`} />
                  </button>
                ))}
              </div>
            </div>}
            {draft.after === 'loop' && (
              <div>
                {!shop && <p className={label}>{t('Weight increase')}</p>}
                <div role="group" aria-label={t('Weight increase')} className="grid grid-cols-4 gap-1 rounded-[12px] bg-field p-1">
                  {[0, 1.25, 2.5, 5].map((v) => (
                    <button key={v} type="button" aria-pressed={draftKg === v} onClick={() => setDraft({ ...draft, kg: String(v) })}
                      className={`h-11 min-h-0 rounded-[10px] text-sm font-bold tabular-nums transition-colors duration-150 ${draftKg === v ? 'bg-card text-ink shadow-sm' : 'text-mut'}`}>{v === 0 ? t('Off') : `+${v}`}</button>
                  ))}
                </div>
                <label htmlFor="pb-kg" className="mt-2 flex h-12 items-center gap-2 rounded-[14px] border border-line bg-card px-4">
                  <span className="text-sm text-mut">{t('Other amount')}</span>
                  <input id="pb-kg" className="min-w-0 flex-1 bg-transparent text-right font-extrabold tabular-nums focus:outline-none" inputMode="decimal" value={draft.kg}
                    onChange={(e) => setDraft({ ...draft, kg: e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5) })} />
                  <span className="text-sm font-bold text-mut">{t('kg')}</span>
                </label>
                {draftKg > 0 && (
                  <>
                    <p className={`${label} mt-3`}>{t('How often?')}</p>
                    <div role="group" aria-label={t('How often?')} className="grid grid-cols-4 gap-1 rounded-[12px] bg-field p-1">
                      {[1, 2, 3, 4].map((n) => (
                        <button key={n} type="button" aria-pressed={draft.every === n} onClick={() => setDraft({ ...draft, every: n })}
                          className={`h-11 min-h-0 rounded-[10px] px-1 text-[13px] font-bold leading-tight transition-colors duration-150 ${draft.every === n ? 'bg-card text-ink shadow-sm' : 'text-mut'}`}>{n === 1 ? t('Every round') : t('Every {n}', { n })}</button>
                      ))}
                    </div>
                    <p className="mt-2 rounded-[12px] bg-ok-soft p-3 text-xs font-semibold text-ok-ink">
                      {t('The client sees on Today: "last 60 kg → today {kg} kg". Only for exercises counted in reps, and not when you set a personal target.', { kg: Math.round((60 + draftKg) * 100) / 100 })}
                    </p>
                  </>
                )}
              </div>
            )}
            <button type="button" disabled={busyRule} onClick={saveRule} className={btn}>{t('Save')}</button>
          </div>
        </BottomSheet>
      )}

      {weekly && shownDays.length > 0 && (
        <div className="flex gap-2">
          <button type="button" onClick={() => { setCopyN('1'); setSheet('copyWeek') }} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[12px] bg-sec-soft text-sm font-bold text-sec-ink">
            <Icon name="copy" className="h-4 w-4" />{t('Copy week {n}', { n: curWeek })}
          </button>
          <button type="button" onClick={() => setSheet('overview')} className="flex h-11 flex-none items-center justify-center gap-2 rounded-[12px] bg-card px-3.5 text-sm font-bold text-ink">
            <Icon name="calendar" className="h-4 w-4" />{t('All weeks')}
          </button>
        </div>
      )}

      {sheet === 'copyWeek' && (
        <BottomSheet title={t('Copy week {n}', { n: curWeek })} sub={t('{days} days · {ex} exercises', { days: shownDays.length, ex: exs.filter((x) => shownDays.some((d) => d.id === x.day_id)).length })} onClose={() => setSheet(null)}>
          <div className="flex flex-col gap-3">
            <div>
              <label htmlFor="pb-copy-n" className={label}>{t('How many new weeks?')}</label>
              <input id="pb-copy-n" className={input} inputMode="numeric" value={copyN} onChange={(e) => setCopyN(e.target.value.replace(/\D/g, '').slice(0, 2))} />
              <p className="mt-1 text-xs text-mut">{t('They come after the last week. With 3: Week {a}, {b} and {c}.', { a: weeks.length + 1, b: weeks.length + 2, c: weeks.length + 3 })}</p>
            </div>
            <div>
              <p className={label}>{t('What changes each new week?')}</p>
              <div className="flex flex-col gap-2">
                {([['none', t('Nothing, exactly the same')], ['reps', t('+1 rep on every exercise')], ['sets', t('+1 set on every exercise')]] as ['none' | 'reps' | 'sets', string][]).map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={copyChange === k} onClick={() => setCopyChange(k)}
                    className={`flex min-h-12 items-center justify-between rounded-[12px] border-[1.5px] px-3 text-left text-sm ${copyChange === k ? 'border-ink bg-field font-bold' : 'border-line bg-card'}`}>
                    <span>{l}</span><span className={`h-5 w-5 flex-none rounded-full ${copyChange === k ? 'border-[6px] border-ink' : 'border-2 border-line2'}`} />
                  </button>
                ))}
              </div>
              <p className="mt-2 rounded-[12px] bg-field p-3 text-xs text-mut">{t('E.g. 4 × 8 → 4 × 9 → 4 × 10. Weight is personal: write it in the note, e.g. "all reps done? add 2.5 kg".')}</p>
            </div>
            <button type="button" disabled={busyCopy} onClick={copyWeek} className={btn}>{t('Copy')}</button>
          </div>
        </BottomSheet>
      )}

      {sheet === 'overview' && (
        <BottomSheet title={t('All weeks')} sub={t('{w} weeks · {d} workouts', { w: weeks.length, d: days.length })} onClose={() => setSheet(null)}>
          <div className="flex flex-col gap-1.5">
            {weeks.map((w) => (
              <div key={w} className="flex items-center gap-1.5">
                <span className="w-12 flex-none text-xs font-extrabold text-mut">{t('Wk {n}', { n: w })}</span>
                {days.filter((d) => (d.week ?? 1) === w).map((d) => (
                  <button key={d.id} type="button" aria-label={d.name} onClick={() => { setSelWeek(w); setSelDay(d.id); setSheet(null) }}
                    className={`flex h-11 min-h-0 min-w-0 flex-1 items-center justify-center truncate rounded-[8px] px-2 text-xs font-bold ${d.rest ? 'bg-water-soft text-water-ink' : 'bg-pri-soft text-pri-ink'}`}>
                    {d.rest ? <Icon name="moon" className="h-4 w-4 flex-none" /> : d.name}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-mut">{t('Tap a day to open it. Your client goes through the days in this order.')}</p>
        </BottomSheet>
      )}

      {days.length === 0 && (
        <div className={`${card} text-center`}>
          <p className="font-extrabold">{t('No days yet')}</p>
          <p className="mt-1 text-sm text-mut">{t('Tap + to add Day 1.')}</p>
        </div>
      )}

      {curDay && (
        <>
          {curDay.rest ? (
            <div className={`${card} flex flex-col items-center text-center`}>
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-water-soft text-water-ink"><Icon name="moon" className="h-7 w-7" /></span>
              <p className="mt-3 text-lg font-extrabold">{t('Rest day')}</p>
              <p className="mt-1 text-sm text-mut">{t('No exercises on this day. Your client sees "Today is a rest day", and the next day the order goes on.')}</p>
            </div>
          ) : dayExs.length > 0 ? (
            <div className={list}>
              {dayExs.map((x, i) => {
                const ss = ssLabels[i]
                // inside a superset the rows share a coloured bar on the left; the first one carries the group's title
                const inGroup = !!ss
                const firstOfGroup = inGroup && ssLabels[i - 1]?.[0] !== ss[0]
                const lastOfGroup = inGroup && ssLabels[i + 1]?.[0] !== ss[0]
                return (
                <div key={x.id} className={`${lastOfGroup || !inGroup ? 'border-b border-line' : ''} last:border-b-0 ${inGroup ? 'shadow-[inset_4px_0_0_var(--color-sec)]' : ''}`}>
                  {firstOfGroup && (
                    <p className="px-3 pt-2.5 text-xs font-extrabold text-sec-ink">{t('Superset {l}', { l: ss[0] })} · <span className="font-semibold">{t('back to back, then rest')}</span></p>
                  )}
                  <div className={`flex items-center gap-3 px-3 ${inGroup ? 'py-2.5' : 'py-3'}`}>
                    <ExThumb place={x.place} video={x.hasVideo} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-extrabold">
                        {ss && <span className="mr-1.5 inline-flex h-5 min-w-7 items-center justify-center rounded-[6px] bg-sec-soft px-1 align-[2px] text-[11px] font-extrabold text-sec-ink">{ss}</span>}
                        {x.exName}
                      </span>
                      <span className="block text-sm text-mut tabular-nums">{planText(x)}</span>
                    </span>
                    <button type="button" aria-label={t('Options for {name}', { name: x.exName ?? '' })} aria-expanded={openRow === x.id} onClick={() => { setOpenRow(openRow === x.id ? null : x.id); setEditRow(null) }} className="flex h-11 w-11 items-center justify-center rounded-full text-mut">
                      <Icon name="dots" />
                    </button>
                  </div>
                  {openRow === x.id && editRow?.id === x.id && (
                    <div className="flex flex-col gap-3 px-3 pb-3">
                      <AmountFields idp={`ed-${x.id}`} measure={editRow.measure} sets={editRow.sets} amount={editRow.reps} drops={editRow.drops}
                        onChange={(p) => setEditRow({ ...editRow, ...(p.measure ? { measure: p.measure } : {}), ...(p.sets !== undefined ? { sets: p.sets } : {}), ...(p.amount !== undefined ? { reps: p.amount } : {}), ...(p.drops !== undefined ? { drops: p.drops } : {}) })} />
                      <div>
                        <label htmlFor={`ed-note-${x.id}`} className={label}>{t('Note for the client')}</label>
                        <input id={`ed-note-${x.id}`} className={input} maxLength={300} value={editRow.notes} onChange={(e) => setEditRow({ ...editRow, notes: e.target.value })} placeholder={t('e.g. Slow on the way down')} />
                      </div>
                      <div>
                        <p className={label}>{t('Exercise')}</p>
                        {editRow.exId === x.exercise_id || lib.some((l) => l.id === editRow.exId) ? (
                          <div className="flex items-center gap-2 rounded-[14px] bg-sec-soft py-1 pl-4 pr-1">
                            <span className="min-w-0 flex-1 truncate font-extrabold text-sec-ink">{lib.find((l) => l.id === editRow.exId)?.name ?? x.exName}</span>
                            <button type="button" onClick={() => setEditRow({ ...editRow, exId: '' })} className="h-10 px-3 text-sm font-bold text-sec-ink">{t('Swap')}</button>
                          </div>
                        ) : (
                          <ExercisePicker lib={lib} onPick={(exId) => setEditRow({ ...editRow, exId })} inputId={`ed-ex-${x.id}`} />
                        )}
                      </div>
                      {takenOn && (
                        <div>
                          <p className={label}>{t('If taken, do:')}</p>
                          {editRow.altPicking ? (
                            <ExercisePicker lib={lib.filter((l) => l.id !== editRow.exId)} onPick={(altId) => setEditRow({ ...editRow, altId, altPicking: false })} inputId={`ed-alt-${x.id}`} />
                          ) : editRow.altId && editRow.altId !== editRow.exId ? (
                            <div className="flex items-center gap-2 rounded-[14px] bg-field py-1 pl-4 pr-1">
                              <span className="min-w-0 flex-1 truncate font-extrabold">{lib.find((l) => l.id === editRow.altId)?.name ?? '?'}</span>
                              <button type="button" onClick={() => setEditRow({ ...editRow, altPicking: true })} className="h-10 px-3 text-sm font-bold text-sec-ink">{t('Change')}</button>
                              <button type="button" onClick={() => setEditRow({ ...editRow, altId: '' })} className="h-10 px-3 text-sm font-bold text-mut">{t('Remove')}</button>
                            </div>
                          ) : (
                            <button type="button" onClick={() => setEditRow({ ...editRow, altPicking: true })} className={btnSmall}>{t('Pick an exercise')}</button>
                          )}
                          <p className="mt-1 text-xs text-mut">{t('When the machine is taken, the client sees this first. Optional.')}</p>
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => setEditRow(null)} className={btnSecondary}>{t('Cancel')}</button>
                        <button type="button" disabled={!editRow.exId} onClick={() => saveEdit(x)} className={`${btn} h-11`}>{t('Save')}</button>
                      </div>
                    </div>
                  )}
                  {openRow === x.id && editRow?.id !== x.id && (
                    <div className="flex flex-wrap gap-2 px-3 pb-3">
                      <button type="button" disabled={isTemp(x)} onClick={() => setEditRow({ id: x.id, sets: String(x.sets), reps: amountToEdit(measureOf(x.measure), x.reps), notes: x.notes ?? '', exId: x.exercise_id, altId: x.alt_exercise_id ?? '', measure: measureOf(x.measure), drops: x.drops ?? 0 })} className={`${btnSmall} disabled:opacity-40`}>{t('Edit')}</button>
                      {/* superset with the next exercise; the last exercise of the day has no "next" */}
                      {(x.link_next || i < dayExs.length - 1) && (
                        <button type="button" disabled={isTemp(x)} aria-pressed={!!x.link_next} onClick={() => toggleLink(x)} className={`${btnSmall} disabled:opacity-40 ${x.link_next ? 'text-sec-ink' : ''}`}>
                          <Icon name="link" className="mr-1 h-4 w-4" />{x.link_next ? t('Split superset') : t('Superset with next')}
                        </button>
                      )}
                      <button type="button" disabled={i === 0} onClick={() => move(x, -1)} className={`${btnSmall} disabled:opacity-40`}><Icon name="up" className="mr-1 h-4 w-4" />{t('Move up')}</button>
                      <button type="button" disabled={i === dayExs.length - 1} onClick={() => move(x, 1)} className={`${btnSmall} disabled:opacity-40`}><Icon name="down" className="mr-1 h-4 w-4" />{t('Move down')}</button>
                      <button type="button" onClick={() => delEx(x.id)} className={`${btnSmall} text-danger`}>{t('Remove')}</button>
                    </div>
                  )}
                </div>
                )
              })}
            </div>
          ) : (
            <p className="text-center text-sm text-mut">{t('No exercises on {day} yet.', { day: curDay.name })}</p>
          )}

          {showAdd && (
            <BottomSheet title={t('Add to {day}', { day: curDay.name })} onClose={() => { setShowAdd(false); setAddExId('') }}>
            <form onSubmit={addExercise} className="flex flex-col gap-3">
              <div>
                <label htmlFor="pb-ex" className={label}>{t('Exercise')}</label>
                {pickedEx ? (
                  <div className="flex items-center gap-2 rounded-[14px] bg-sec-soft py-1 pl-4 pr-1">
                    <span className="min-w-0 flex-1 truncate font-extrabold text-sec-ink">{pickedEx.name}</span>
                    <button type="button" onClick={() => setAddExId('')} className="h-10 px-3 text-sm font-bold text-sec-ink">{t('Change')}</button>
                  </div>
                ) : (
                  <ExercisePicker lib={lib} onPick={setAddExId} inputId="pb-ex" />
                )}
              </div>
              <AmountFields idp="pb" measure={addMeasure} sets={addSets} amount={addReps} drops={addDrops}
                onChange={(p) => { if (p.measure) setAddMeasure(p.measure); if (p.sets !== undefined) setAddSets(p.sets); if (p.amount !== undefined) setAddReps(p.amount); if (p.drops !== undefined) setAddDrops(p.drops) }} />
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setShowAdd(false); setAddExId('') }} className={btnSecondary}>{t('Cancel')}</button>
                <button className={`${btn} h-11`}>{t('Add')}</button>
              </div>
            </form>
            </BottomSheet>
          )}
          {!curDay.rest && (
            <button type="button" onClick={() => { setAddExDay(curDay.id); setShowAdd(true) }} className="flex h-[52px] items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-dashed border-line2 bg-card text-[15px] font-bold text-pri-ink">
              <Icon name="plus" className="h-4 w-4" strokeWidth={2.5} /> {t('Add exercise from library')}
            </button>
          )}
          {renameTo !== null ? (
            <div className={`${card} flex items-center gap-2`}>
              <label htmlFor="pb-day-name" className="sr-only">{t('Day name')}</label>
              <input id="pb-day-name" className={input} maxLength={60} value={renameTo} onChange={(e) => setRenameTo(e.target.value)} placeholder={t('e.g. Push day')} autoFocus />
              <button type="button" onClick={() => renameDay(curDay)} className={`${btnSmall} h-12 px-4`}>{t('Save')}</button>
            </div>
          ) : (
            <div className="mt-2 rounded-[16px] bg-card px-3.5 py-1">
              {([
                ['up', t('Move day earlier'), () => moveDay(curDay, -1), shownDays[0]?.id === curDay.id, false],
                ['down', t('Move day later'), () => moveDay(curDay, 1), shownDays[shownDays.length - 1]?.id === curDay.id, false],
                ['copy', t('Copy {day}', { day: curDay.name }), () => copyDay(curDay), isTemp(curDay), false],
                ['pen', t('Rename {day}', { day: curDay.name }), () => setRenameTo(curDay.name), isTemp(curDay), false],
                ['trash', t('Delete {day}', { day: curDay.name }), () => delDay(curDay.id), false, true],
              ] as [string, string, () => void, boolean, boolean][]).map(([icon, text, onClick, off, danger]) => (
                <button key={icon} type="button" disabled={off} onClick={onClick} className={`flex h-12 w-full items-center gap-3 border-b border-line text-left text-[15px] font-medium last:border-b-0 disabled:opacity-40 ${danger ? 'text-danger' : 'text-ink'}`}>
                  <Icon name={icon} className={`h-[18px] w-[18px] ${danger ? '' : 'text-mut'}`} />
                  <span className="min-w-0 flex-1 truncate">{text}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {/* add a day at the end (of this week): a workout day or a rest day (123); the only "add day" buttons, also before Day 1 */}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => addDay()} className="flex h-12 items-center justify-center gap-1.5 rounded-[12px] border-[1.5px] border-dashed border-line2 bg-card text-sm font-bold text-pri-ink">
          <Icon name="plus" className="h-4 w-4" strokeWidth={2.5} />{t('Workout day')}
        </button>
        <button type="button" onClick={() => addDay(undefined, true)} className="flex h-12 items-center justify-center gap-1.5 rounded-[12px] border-[1.5px] border-dashed border-water/50 bg-water-soft text-sm font-bold text-water-ink">
          <Icon name="moon" className="h-4 w-4" />{t('Rest day')}
        </button>
      </div>

      {shop ? null : showAssign ? (
        <div className={formBox}>
          <p className="big text-[20px]">{t('Assign to client')}</p>
          <div>
            <label htmlFor="pb-client" className={label}>{t('Client')}</label>
            <select id="pb-client" className={input} value={assignClient} onChange={(e) => setAssignClient(e.target.value)}>
              <option value="">{t('Choose a client…')}</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.display_name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="pb-start" className={label}>{t('Start date')}</label>
            <input id="pb-start" type="date" className={input} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setShowAssign(false)} className={btnSecondary}>{t('Cancel')}</button>
            <button type="button" onClick={assign} className={`${btn} h-11`}>{t('Assign')}</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setShowAssign(true)} className={`${btn} h-14 text-base`}>{t('Assign to client')}</button>
      )}
      {msg && <p className="text-center text-sm font-semibold text-mut">{msg}</p>}
    </Screen>
  )
}
