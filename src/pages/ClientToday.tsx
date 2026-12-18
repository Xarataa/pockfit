import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { fmtDate, localDate } from '../lib/date'
import { notEnded } from '../lib/program'
import { supabase } from '../lib/supabase'
import { type ExTarget, targetText } from '../lib/targets'
import { btn, btnSecondary, card, errorBox, hint, pillOff, pillOn } from '../styles'
import { Chip, Icon } from '../ui'
import { exText, loc, t } from '../lib/i18n'
import { WINDOW_MS } from '../lib/workout'
import { useFeature } from '../lib/features'
import { ALT_COLS, type AltEx, altName } from '../lib/swap'
import TakenPicker from './TakenPicker'
import { planText, supersetLabels, unitOf } from '../lib/exAmount'

type Log = { id: string; completed: boolean; partial: boolean; in_gym: boolean; missed: boolean; started_at: string }
type GymSet = { n: number; weight: string; reps: string; id?: string }
// "Taken?" (64): base = the planned exercise, alt_id = the coach's pick, swap = the exercise done instead
type GymEx = { id: string; exercise_id: string; name: string; sets: GymSet[]; target: string; reps: string; base: AltEx | null; alt_id: string | null; swap: AltEx | null; measure: string; plan: string; planned: number; link_next: boolean }
type PDay = { id: string; name: string; day_number: number; program_exercises: { id: string }[] }

const opensAt = (startedAt: string) => {
  const next = new Date(Date.parse(startedAt) + WINDOW_MS)
  return t('{day} at {time}', { day: fmtDate(next, { weekday: 'short' }), time: next.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false }) })
}

// last time's weights per exercise: set number → kg (the newest workout that had this exercise)
type Last = Record<string, Record<number, number>>

// an unsaved set: the coach's target weight (and reps) if there is one, else last time's weight for this set
// (or the last set's weight when there are more sets now), else empty; reps = the target or the planned reps
// (Giorgi, 2026-11-13: the coach's screen did not suggest last time's weight, the client's screen did)
const blankSet = (n: number, tgt: ExTarget | undefined, reps: string, last?: Record<number, number>): GymSet => {
  const nums = last ? Object.keys(last).map(Number).sort((a, b) => a - b) : []
  const lastKg = last ? last[n] ?? last[nums[nums.length - 1]] : undefined
  return {
    n,
    weight: tgt?.target_kg != null ? String(tgt.target_kg) : lastKg != null ? String(lastKg) : '',
    reps: tgt?.target_reps ? String(parseInt(tgt.target_reps) || reps) : reps,
  }
}

// Client detail → the client's current workout. After training a client in person, the coach marks it
// done here (and can log the sets, optional), so next time the client continues with the next day.
export default function ClientToday({ clientId, onChange }: { clientId: string; onChange: () => void }) {
  const [state, setState] = useKept<{ asgId: string; dayId: string; dayName: string; log: Log | null } | null>(`ClientToday.ClientToday.state.${clientId}`, null)
  const [exs, setExs] = useKept<GymEx[]>(`ClientToday.ClientToday.exs.${clientId}`, [])
  // the program's days, for "Change day" (36_choose_next_day.sql)
  const [days, setDays] = useKept<PDay[]>(`ClientToday.ClientToday.days.${clientId}`, [])
  const [picking, setPicking] = useState(false)
  const [loaded, setLoaded] = useKept(`ClientToday.ClientToday.loaded.${clientId}`, false)
  const [showSets, setShowSets] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)
  // the workout just marked missed, so it can be undone (the card already shows the next day)
  const [missed, setMissed] = useKept<{ id: string; dayName: string; hadLog: boolean } | null>(`ClientToday.ClientToday.missed.${clientId}`, null)
  const takenOn = useFeature('taken_alternatives')
  const [alts, setAlts] = useKept<Record<string, AltEx>>(`ClientToday.ClientToday.alts.${clientId}`, {})
  const [targetMap, setTargetMap] = useKept<Record<string, ExTarget>>(`ClientToday.ClientToday.targets.${clientId}`, {})
  const [takenFor, setTakenFor] = useState<string | null>(null)
  // last time's weights, also for an exercise swapped in with "Taken?"
  const [lastMap, setLastMap] = useKept<Last>(`ClientToday.ClientToday.last.${clientId}`, {})

  useEffect(() => {
    const run = async () => {
      // requests in the same round run at the same time
      const [, { data: asgs }, { data: tg }] = await Promise.all([
        supabase.rpc('close_old_workouts', { row_id: clientId }),
        supabase.from('assignments').select('id,program_id').eq('client_row_id', clientId).lte('start_date', localDate()).or(notEnded()).order('start_date', { ascending: false }).order('id', { ascending: false }).limit(1),
        supabase.from('client_exercise_targets').select('exercise_id,target_kg,target_reps,note').eq('client_row_id', clientId),
      ])
      const { data: dayId } = await supabase.rpc('client_today_day', { row_id: clientId })
      const asg = (asgs as { id: string; program_id: string }[] | null)?.[0]
      const asgId = asg?.id
      if (!dayId || !asg || !asgId) {
        setState(null)
        return setLoaded(true)
      }
      const [{ data: d }, { data: logs }, { data: pes }, { data: pd }, { data: recent }] = await Promise.all([
        supabase.from('program_days').select('name,week').eq('id', dayId).maybeSingle(),
        supabase.from('workout_logs').select('*').eq('assignment_id', asgId).eq('day_id', dayId).order('started_at', { ascending: false }).limit(5),
        // the day's exercises, with their names
        supabase.from('program_exercises').select(`id,exercise_id,alt_exercise_id,sets,reps,position,measure,link_next,drops,exercises(${ALT_COLS})`).eq('day_id', dayId).eq('hidden', false).order('position'),
        // days with at least one visible exercise can be picked
        supabase.from('program_days').select('id,name,day_number,program_exercises(id)').eq('program_id', asg.program_id).eq('program_exercises.hidden', false).order('day_number'),
        // the client's 30 newest workouts (any program) with their sets: last time's weights per exercise
        supabase.from('workout_logs').select('id,missed,started_at,set_logs(set_number,weight_kg,done,swapped_exercise_id,program_exercises(exercise_id)),assignments!inner(client_row_id)')
          .eq('assignments.client_row_id', clientId).order('started_at', { ascending: false }).limit(30),
      ])
      setDays(((pd as PDay[]) ?? []).filter((x) => x.program_exercises.length > 0))
      const log = ((logs as Log[]) ?? []).find((l) => !l.missed && Date.now() - Date.parse(l.started_at) < WINDOW_MS) ?? null
      // last time's weights: the newest earlier workout per exercise (today's open workout doesn't count)
      type RecentSet = { set_number: number; weight_kg: number | null; done: boolean; swapped_exercise_id: string | null; program_exercises: { exercise_id: string } | null }
      const last: Last = {}
      const lastFrom: Record<string, string> = {}
      for (const w of (recent as unknown as { id: string; missed: boolean; set_logs: RecentSet[] }[]) ?? []) {
        if (w.missed || w.id === log?.id) continue
        for (const sl of w.set_logs ?? []) {
          const exId = sl.swapped_exercise_id ?? sl.program_exercises?.exercise_id
          if (!exId || !sl.done || sl.weight_kg == null) continue
          if (lastFrom[exId] && lastFrom[exId] !== w.id) continue // an older workout: the newest one wins
          lastFrom[exId] = w.id
          ;(last[exId] ??= {})[sl.set_number] = Number(sl.weight_kg)
        }
      }
      const peList = (pes as unknown as { id: string; exercise_id: string; alt_exercise_id: string | null; sets: number; reps: string; measure: string; link_next: boolean; drops: number; exercises: AltEx | null }[]) ?? []
      const names: Record<string, string> = {}
      for (const pe1 of peList) names[pe1.exercise_id] = pe1.exercises ? exText(pe1.exercises).name : t('Exercise')
      const targets: Record<string, ExTarget> = {}
      for (const tg1 of (tg as ExTarget[]) ?? []) targets[tg1.exercise_id] = tg1
      type Saved = { id: string; program_exercise_id: string; set_number: number; weight_kg: number | null; reps: number | null; swapped_exercise_id: string | null }
      const saved: Record<string, Saved[]> = {}
      if (log) {
        const { data: sl } = await supabase.from('set_logs').select('id,program_exercise_id,set_number,weight_kg,reps,swapped_exercise_id').eq('workout_log_id', log.id).eq('done', true)
        for (const s of (sl as Saved[]) ?? []) (saved[s.program_exercise_id] ??= []).push(s)
      }
      // the coach's picks and the exercises done instead
      const swapOf = (peId: string) => saved[peId]?.find((x) => x.swapped_exercise_id)?.swapped_exercise_id ?? null
      const altIds = [...new Set(peList.flatMap((p) => [p.alt_exercise_id, swapOf(p.id)]).filter((x): x is string => !!x))]
      const altMap: Record<string, AltEx> = {}
      if (altIds.length > 0) {
        const { data: ax } = await supabase.from('exercises').select(ALT_COLS).in('id', altIds)
        for (const a of (ax as AltEx[]) ?? []) altMap[a.id] = a
      }
      setAlts(altMap)
      setLastMap(last)
      setTargetMap(targets)
      setExs(peList.map((p) => {
        const swap = altMap[swapOf(p.id) ?? ''] ?? null
        const tgt = targets[swap?.id ?? p.exercise_id]
        return {
          id: p.id,
          exercise_id: p.exercise_id,
          name: names[p.exercise_id] ?? t('Exercise'),
          target: targetText(tgt),
          reps: String(p.reps),
          base: p.exercises,
          alt_id: p.alt_exercise_id,
          swap,
          // 121: time/distance exercises, drop sets after the last set, supersets
          measure: p.measure ?? 'reps',
          plan: planText(p),
          planned: p.sets,
          link_next: !!p.link_next,
          sets: Array.from({ length: p.sets + (p.drops ?? 0) }, (_, i) => {
            const s = saved[p.id]?.find((x) => x.set_number === i + 1)
            return s
              ? { n: i + 1, weight: s.weight_kg != null ? String(s.weight_kg) : '', reps: s.reps != null ? String(s.reps) : '', id: s.id }
              : blankSet(i + 1, tgt, String(p.reps), last[swap?.id ?? p.exercise_id])
          }),
        }
      }))
      setState({ asgId, dayId: dayId as string, dayName: (() => { const r = d as { name: string; week: number | null } | null; return r ? (r.week ? t('Week {n}', { n: r.week }) + ' · ' + r.name : r.name) : t('Workout') })(), log })
      setLoaded(true)
    }
    run()
  }, [clientId, tick])

  const refresh = () => {
    setTick((n) => n + 1)
    onChange()
  }

  // coach picks the client's day; the order continues from it
  const pickDay = async (day: string) => {
    if (!state) return
    if (day === state.dayId) return setPicking(false)
    setBusy(true)
    setErr('')
    const { error } = await supabase.rpc('set_next_day', { asg_id: state.asgId, day })
    setBusy(false)
    if (error) return setErr(t('Could not change the day:') + ' ' + error.message)
    setPicking(false)
    setShowSets(false)
    refresh()
  }

  const loggedSets = exs.reduce((n, e) => n + e.sets.filter((s) => s.id).length, 0)

  // "Taken?": the coach logs another exercise instead (before its first set), or goes back to the plan
  const setSwap = (ex: GymEx, a: AltEx | null) => {
    if (ex.sets.some((s) => s.id)) return
    const tgt = targetMap[a?.id ?? ex.exercise_id]
    setExs((p) => p.map((e) => (e.id === ex.id ? { ...e, swap: a, target: targetText(tgt), sets: e.sets.map((s) => blankSet(s.n, tgt, e.reps, lastMap[a?.id ?? ex.exercise_id])) } : e)))
    setTakenFor(null)
  }

  // the workout's log, made by the coach on the first logged set (the workout window starts then)
  const ensureLog = async (): Promise<string | null> => {
    if (!state) return null
    if (state.log) return state.log.id
    const { data, error } = await supabase.from('workout_logs').insert({ assignment_id: state.asgId, day_id: state.dayId, performed_on: localDate(), completed: false, in_gym: true }).select().single()
    if (error || !data) {
      setErr(t('Could not save:') + ' ' + (error?.message ?? 'try again'))
      return null
    }
    setState({ ...state, log: data as Log })
    return (data as Log).id
  }

  const setField = (exId: string, i: number, key: 'weight' | 'reps', v: string) =>
    setExs((p) => p.map((e) => (e.id === exId ? { ...e, sets: e.sets.map((s, j) => (j === i ? { ...s, [key]: v } : s)) } : e)))

  const toggleSet = async (ex: GymEx, i: number) => {
    const s = ex.sets[i]
    setErr('')
    setBusy(true)
    try {
      if (s.id) {
        const { error } = await supabase.from('set_logs').delete().eq('id', s.id)
        if (error) return setErr(t('Could not untick:') + ' ' + error.message)
        setExs((p) => p.map((e) => (e.id === ex.id ? { ...e, sets: e.sets.map((x, j) => (j === i ? { ...x, id: undefined } : x)) } : e)))
      } else {
        const wid = await ensureLog()
        if (!wid) return
        const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')))
        const { data, error } = await supabase.from('set_logs').insert({
          workout_log_id: wid, program_exercise_id: ex.id, set_number: s.n, weight_kg: num(s.weight), reps: s.reps.trim() === '' ? null : parseInt(s.reps), done: true,
          ...(ex.swap ? { swapped_exercise_id: ex.swap.id } : {}),
        }).select('id').single()
        if (error || !data) return setErr(t('Could not save the set:') + ' ' + (error?.message ?? 'try again'))
        setExs((p) => p.map((e) => (e.id === ex.id ? { ...e, sets: e.sets.map((x, j) => (j === i ? { ...x, id: (data as { id: string }).id } : x)) } : e)))
      }
    } finally {
      setBusy(false)
    }
  }

  const markDone = async () => {
    if (!state) return
    setBusy(true)
    setErr('')
    const { error } = state.log
      ? await supabase.from('workout_logs').update({ completed: true, partial: false, in_gym: true }).eq('id', state.log.id)
      : await supabase.from('workout_logs').insert({ assignment_id: state.asgId, day_id: state.dayId, performed_on: localDate(), completed: true, in_gym: true })
    setBusy(false)
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    setShowSets(false)
    refresh()
  }

  // the client did not come: counts as used in the pack (50_missed_workouts.sql), and the order moves on
  const markMissed = async () => {
    if (!state) return
    setBusy(true)
    setErr('')
    const res = state.log
      ? await supabase.from('workout_logs').update({ completed: true, partial: false, in_gym: false, missed: true }).eq('id', state.log.id).select('id').single()
      : await supabase.from('workout_logs').insert({ assignment_id: state.asgId, day_id: state.dayId, performed_on: localDate(), completed: true, missed: true }).select('id').single()
    setBusy(false)
    if (res.error) return setErr(t('Could not save:') + ' ' + res.error.message)
    setMissed({ id: (res.data as { id: string }).id, dayName: state.dayName, hadLog: !!state.log })
    setShowSets(false)
    refresh()
  }

  const undoMissed = async () => {
    if (!missed) return
    setBusy(true)
    setErr('')
    const { error } = missed.hadLog
      ? await supabase.from('workout_logs').update({ completed: false, missed: false }).eq('id', missed.id)
      : await supabase.from('workout_logs').delete().eq('id', missed.id)
    setBusy(false)
    if (error) return setErr(t('Could not undo:') + ' ' + error.message)
    setMissed(null)
    refresh()
  }

  // undo a mistake: a log with no sets is removed; one with sets is opened again
  const undo = async () => {
    if (!state?.log) return
    setBusy(true)
    setErr('')
    const { error } = loggedSets === 0
      ? await supabase.from('workout_logs').delete().eq('id', state.log.id)
      : await supabase.from('workout_logs').update({ completed: false, in_gym: false }).eq('id', state.log.id)
    setBusy(false)
    if (error) return setErr(t('Could not undo:') + ' ' + error.message)
    refresh()
  }

  if (!loaded || !state) return null
  // superset letters (A1, A2) for exercises joined by link_next (121)
  const ssLabels = supersetLabels(exs)
  const { log } = state

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="big text-[19px]">{t('Current workout')}</p>
          <p className="truncate font-extrabold">{state.dayName}</p>
        </div>
        {log?.completed ? (
          <Chip tone="ok">{log.in_gym ? t('Done with you') : log.partial ? t('Done, some sets skipped') : t('Done')}</Chip>
        ) : loggedSets > 0 ? (
          <Chip tone="sec">{t('In progress · {n} sets', { n: loggedSets })}</Chip>
        ) : (
          <Chip>{t('Not started')}</Chip>
        )}
      </div>

      {days.length > 1 && (picking ? (
        <div className="flex flex-col gap-2 rounded-[14px] bg-field p-3">
          <p className="text-sm font-bold">{t('Which day should the client do?')}</p>
          <div className="flex flex-wrap gap-2">
            {days.map((x) => (
              <button key={x.id} type="button" disabled={busy} aria-pressed={x.id === state.dayId} onClick={() => pickDay(x.id)} className={x.id === state.dayId ? pillOn : pillOff}>
                {x.name}
              </button>
            ))}
          </div>
          <p className={hint}>{t('The client sees this day now. After it, the order continues from there.')}</p>
          <button type="button" onClick={() => setPicking(false)} className="h-10 self-start text-sm font-bold text-mut">{t('Cancel')}</button>
        </div>
      ) : (
        <button type="button" onClick={() => setPicking(true)} className="h-10 self-start text-sm font-bold text-pri-ink">{t('Change day')}</button>
      ))}

      {missed && (
        <p className="rounded-[14px] bg-field px-4 py-3 text-sm">
          <b>{t('{day} marked as missed.', { day: missed.dayName })}</b> {t('It counts as used. The client goes on with the next day.')}{' '}
          <button type="button" disabled={busy} onClick={undoMissed} className="font-extrabold text-pri-ink underline">{t('Undo')}</button>
        </p>
      )}

      {log?.completed ? (
        <>
          <p className={hint}>{t('The next workout opens {when}.', { when: opensAt(log.started_at) })}</p>
          {log.in_gym && (
            <button type="button" disabled={busy} onClick={undo} className="h-10 self-start text-sm font-bold text-mut">{t('Undo')}</button>
          )}
        </>
      ) : (
        <>
          {showSets ? (
            <div className="flex flex-col gap-3">
              {exs.map((ex, exIdx) => (
                <div key={ex.id} className="rounded-[14px] bg-field p-3">
                  <p className="font-extrabold">
                    {ssLabels[exIdx] && <span className="mr-1.5 inline-flex h-5 min-w-7 items-center justify-center rounded-[6px] bg-sec-soft px-1 align-[2px] text-[11px] font-extrabold text-sec-ink">{ssLabels[exIdx]}</span>}
                    {ex.swap ? altName(ex.swap) : ex.name}
                  </p>
                  <p className="text-sm text-mut tabular-nums">{ex.plan}</p>
                  {ex.swap && <p className="text-sm font-bold text-sec-ink">{t('Instead of {name}', { name: ex.name })}</p>}
                  {ex.target && <p className="text-sm font-bold text-sec-ink">{t('Target {text}', { text: ex.target })}</p>}
                  {takenOn && !ex.sets.some((s) => s.id) && (takenFor === ex.id ? (
                    <div className="mt-2">
                      <TakenPicker original={ex.base} coachPick={ex.alt_id ? alts[ex.alt_id] ?? null : null} onPick={(a) => { setAlts((p) => ({ ...p, [a.id]: a })); setSwap(ex, a) }} onClose={() => setTakenFor(null)} />
                    </div>
                  ) : ex.swap ? (
                    <button type="button" onClick={() => setSwap(ex, null)} className="h-10 text-sm font-bold text-pri-ink">{t('Undo: back to {name}', { name: ex.name })}</button>
                  ) : (
                    <button type="button" onClick={() => setTakenFor(ex.id)} className="h-10 text-sm font-bold text-pri-ink">{t('Taken?')}</button>
                  ))}
                  <div className="mt-2 flex flex-col gap-2">
                    {ex.sets.map((s, i) => (
                      <div key={s.n} className="flex items-center gap-2">
                        <span className={`w-10 flex-none text-xs font-bold ${s.n > ex.planned ? 'text-sec-ink' : 'text-mut'}`}>{s.n > ex.planned ? t('Drop {n}', { n: s.n - ex.planned }) : t('Set {n}', { n: s.n })}</span>
                        <label className="flex h-11 min-w-0 flex-1 items-center rounded-[12px] bg-card px-3">
                          <span className="sr-only">{ex.name} · {t('Set {n}', { n: s.n })} · {t('kg')}</span>
                          <input className="w-full min-w-0 bg-transparent font-extrabold tabular-nums focus:outline-none" inputMode="decimal" placeholder="0" value={s.weight} disabled={!!s.id} onChange={(e) => setField(ex.id, i, 'weight', e.target.value)} />
                          <span className="text-xs font-bold text-mut">{t('kg')}</span>
                        </label>
                        <label className="flex h-11 min-w-0 flex-1 items-center rounded-[12px] bg-card px-3">
                          <span className="sr-only">{ex.name} · {t('Set {n}', { n: s.n })} · {unitOf(ex.measure)}</span>
                          <input className="w-full min-w-0 bg-transparent font-extrabold tabular-nums focus:outline-none" inputMode="numeric" placeholder="0" value={s.reps} disabled={!!s.id} onChange={(e) => setField(ex.id, i, 'reps', e.target.value)} />
                          <span className="text-xs font-bold text-mut">{unitOf(ex.measure)}</span>
                        </label>
                        <button
                          type="button"
                          disabled={busy}
                          aria-pressed={!!s.id}
                          aria-label={s.id ? t('Untick set {n}', { n: s.n }) : t('Save set {n}', { n: s.n })}
                          onClick={() => toggleSet(ex, i)}
                          className={`flex h-11 w-11 flex-none items-center justify-center rounded-full ${s.id ? 'bg-ok text-white' : 'border-2 border-line2 text-transparent'}`}
                        >
                          <Icon name="check" className="h-5 w-5" strokeWidth={3} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              <button type="button" onClick={() => setShowSets(false)} className="h-10 text-sm font-bold text-mut">{t('Hide sets')}</button>
            </div>
          ) : (
            exs.length > 0 && (
              <button type="button" onClick={() => setShowSets(true)} className="flex h-11 items-center justify-center rounded-[14px] border border-line bg-card font-bold">
                {t('Log sets (optional)')}
              </button>
            )
          )}
          <button type="button" disabled={busy} onClick={markDone} className={`${btn} h-11`}>
            {busy ? t('Saving…') : t('Mark done – trained with me')}
          </button>
          <p className={hint}>{t('Use this after a session in the gym. Logging the weights is optional. Next time, the client continues with the next day on their own.')}</p>
          <button type="button" disabled={busy} onClick={markMissed} className={`${btnSecondary} text-danger`}>
            {t('Missed – counts as used')}
          </button>
          <p className={hint}>{t('The client did not come. It counts as one session used and the client goes on with the next day.')}</p>
        </>
      )}
      {err && <p className={errorBox}>{err}</p>}
    </div>
  )
}
