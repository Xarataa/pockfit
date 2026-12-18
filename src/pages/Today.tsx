import { didSomething } from '../lib/firstAction'
import TraineeGuide from './TraineeGuide'
import { useEffect, useRef, useState } from 'react'
import { useKept } from '../lib/kept'
import type { MyShop } from '../lib/shop'
import { Link, useNavigate } from 'react-router-dom'
import { getMyClientRow, useMyCoach, useMyProfile } from '../lib/coach'
import { addDays, fmtDate, localDate, parseLocalDate } from '../lib/date'
import { type Asg, isCurrent, notEnded } from '../lib/program'
import { avatarUrl, currentUser, supabase } from '../lib/supabase'
import { type ExTarget, targetText } from '../lib/targets'
import { btn, btnSecondary, btnSmall, errorBox, infoBox } from '../styles'
import { Avatar, Bar, CheckCircle, Icon, Loading, Screen, TopTitle } from '../ui'
import { exText, loc, t } from '../lib/i18n'
import { WINDOW_HOURS, WINDOW_MS } from '../lib/workout'
import { useFeature } from '../lib/features'
import { StreakCard } from './PlatesCards'
import { HabitsToday } from './HabitsCard'
import { ALT_COLS, type AltEx, readSwaps, writeSwaps } from '../lib/swap'
import ExerciseNotes from './ExerciseNotes'
import RestartAsk from './RestartAsk'
import TakenPicker from './TakenPicker'
import { FinishedRateCard, RateAskCard } from './ProgramRating'
import SetTimer from './SetTimer'
import { dropKg, measureOf, planText, supersetLabels, unitOf } from '../lib/exAmount'
import { useKeepInPlace } from '../lib/keepPlace'

type Day = { id: string; day_number: number; name: string }
// base = the planned exercise (for "Taken?"); alt_exercise_id = the coach's pick if it's taken
type PEx = { id: string; sets: number; reps: string; notes: string | null; exercise_id: string; exName: string; instr: string | null; video_path: string | null; alt_exercise_id: string | null; base: AltEx | null; measure?: string; link_next?: boolean; drops?: number }
type SetRow = { n: number; weight: string; reps: string; done: boolean; id?: string; typed?: boolean }
type Pack = { total: number; used: number; missed: number }
// last time's weights per exercise: set number → kg
type Last = Record<string, { rank: number; bySet: Record<number, number> }>

// the sets of one exercise: coach's target first, else last time's weights
// up = the program rule's weight increase for this round (122): only on last time's weights, reps exercises
function prefill(f: PEx, exId: string, tMap: Record<string, ExTarget>, last: Last, up = 0): SetRow[] {
  const tgt = tMap[exId]
  const l = last[exId]
  const nums = l ? Object.keys(l.bySet).map(Number).sort((a, b) => a - b) : []
  const lastSetWeight = l ? l.bySet[nums[nums.length - 1]] : undefined // for sets that did not exist last time
  const rows: SetRow[] = Array.from({ length: f.sets }, (_, i) => ({
    n: i + 1,
    weight: tgt?.target_kg != null ? String(tgt.target_kg) : l ? String(plus(l.bySet[i + 1] ?? lastSetWeight, up && measureOf(f.measure) === 'reps' ? up : 0)) : '',
    reps: tgt?.target_reps ? String(parseInt(tgt.target_reps) || f.reps) : String(f.reps),
    done: false,
  }))
  // drop sets (121): right after the last set, set numbers go on (4, 5...); last time's weight for that drop,
  // else about 20% lighter than the last set each time
  const base = rows[rows.length - 1]?.weight ?? ''
  for (let k = 1; k <= (f.drops ?? 0); k++) {
    const n = f.sets + k
    rows.push({ n, weight: l?.bySet[n] != null ? String(l.bySet[n]) : dropKg(base, k), reps: rows[0]?.reps ?? String(f.reps), done: false })
  }
  return rows
}


// eslint-disable-next-line @typescript-eslint/no-explicit-any
const progRowName = (p: any): string | null => p?.name ?? null

// 60 + 1.25 = 61.25 (no 61.250000001)
const plus = (kg: number | undefined, up: number) => (kg == null ? '' : Math.round((kg + up) * 100) / 100)

// "Nice! Workout done. Your next workout opens Tuesday at 18:05."
// restOn (124): rest days follow this workout, so no 12-hour wait: the next workout is on that date
function doneText(startedAt: string | null, partial: boolean, inGym: boolean, restOn?: string | null) {
  const head = inGym ? t('Done with your coach in the gym.') : partial ? t('Nice! Workout finished (some sets skipped).') : t('Nice! Workout done. Good work.')
  if (restOn) return `${head} ${t('Rest day next. Your next workout is {day}.', { day: fmtDate(parseLocalDate(restOn), { weekday: 'long' }) })}`
  if (!startedAt) return `${head} ${t('Your next workout opens in {n} hours.', { n: WINDOW_HOURS })}`
  const next = new Date(Date.parse(startedAt) + WINDOW_MS)
  const day = fmtDate(next, { weekday: 'long' })
  const time = next.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${head} ${t('Your next workout opens {day} at {time}.', { day, time })}`
}

export default function Today() {
  const [msg, setMsg] = useKept('Today.msg', t('Loading…'))
  const { coach } = useMyCoach()
  const me = useMyProfile()
  const nav = useNavigate()
  const [status, setStatus] = useKept('Today.status', '')
  // coach's target per exercise for this client (23_client_exercise_targets.sql)
  const [targets, setTargets] = useKept<Record<string, ExTarget>>('Today.targets', {})
  const [day, setDay] = useKept<Day | null>('Today.day', null)
  const [progName, setProgName] = useKept('Today.progName', '')
  const [items, setItems] = useKept<PEx[]>('Today.items', [])
  const [sets, setSets] = useKept<Record<string, SetRow[]>>('Today.sets', {})
  const [openId, setOpenId] = useKept<string | null>('Today.openId', null)
  const keep = useKeepInPlace(openId)
  const [videoUrls, setVideoUrls] = useKept<Record<string, string>>('Today.videoUrls', {})
  const [logId, setLogId] = useKept<string | null>('Today.logId', null)
  // this workout's window (12 hours, src/lib/workout.ts) starts at its first ticked set
  const [startedAt, setStartedAt] = useKept<string | null>('Today.startedAt', null)
  const [closed, setClosed] = useKept('Today.closed', false)
  const [confirmFinish, setConfirmFinish] = useState(false)
  // the set just ticked ("exercise:set"): its tick box pops once (pulse to confirm)
  const [popKey, setPopKey] = useState('')
  // refs, not state: fast taps must see these right away, before the next render
  const logPromise = useRef<Promise<string | null> | null>(null)
  const pending = useRef(new Set<string>())
  const completedRef = useRef(closed)
  // my session pack with the coach (Calendar → Session packs), if the coach set one
  const [pack, setPack] = useKept<Pack | null>('Today.pack', null)
  // no coach (52): the starter exercises with my own notes instead of a program
  const [solo, setSolo] = useKept('Today.solo', false)
  // no coach: my PockFit shop program (128), running, starting later, finished or stopped
  const [shop, setShop] = useKept<MyShop | null>('Today.shop', null)
  const shopRuns = solo && shop?.state === 'running'
  // session pack used up (59): the program waits until the coach says the new pack is paid
  const [packFull, setPackFull] = useKept('Today.packFull', false)
  // "Taken?" (64): program exercise → the exercise done instead today, the exercises it can be, and
  // last time's weights (for filling in the swapped exercise)
  const takenOn = useFeature('taken_alternatives')
  const marketOn = useFeature('marketplace')
  const shopOn = useFeature('program_shop')
  const [swaps, setSwaps] = useKept<Record<string, string>>('Today.swaps', {})
  const [alts, setAlts] = useKept<Record<string, AltEx>>('Today.alts', {})
  const [lastMap, setLastMap] = useKept<Last>('Today.lastMap', {})
  const [takenFor, setTakenFor] = useState<string | null>(null)
  // weight increase this round (122), 0 = none
  const [kgUp, setKgUp] = useKept('Today.kgUp', 0)
  // rest day (123): when the next workout opens, and which day it is
  const [rest, setRest] = useKept<{ next_on: string; next_name: string | null; next_week: number | null } | null>('Today.rest', null)
  const [skipping, setSkipping] = useState(false)
  const restOnRef = useRef<string | null>(null)
  const uid = useRef('')

  // loads in 3 rounds (+1 when a swap or coach's pick needs its exercise); the requests inside a round run at
  // the same time (it used to be ~15 one after another, then 5-6 rounds)
  const load = async () => {
    try {
      // 1. my link to my coach
      const crow = await getMyClientRow()
      if (!crow) return setMsg(t('No coach yet. Open your invite link first.'))
      setStatus(crow.status)
      setSolo(crow.status === 'solo')
      if (crow.status === 'solo') {
        // a PockFit shop program (128) runs like a coach's program; otherwise the "no coach" screen
        const { data: ms } = await supabase.rpc('my_shop_program')
        const m = (ms as MyShop | null) ?? null
        setShop(m)
        if (m?.state !== 'running') {
          setItems([])
          return setMsg(t('No coach yet. Write what you train below, log your food and set your own calories in Nutrition. Got an invite link from a coach? Open it to join.'))
        }
      } else setShop(null)
      if (crow.status === 'ended') return setMsg(t('Your coaching has ended. Your history stays in Progress and Nutrition. To train with a coach again, open their invite link.'))
      const today = localDate()

      // 2. close workouts left open past the window (marked partial), my programs, my coach's targets
      const [, { data: asgRows }, { data: tg }, { data: pk }] = await Promise.all([
        supabase.rpc('close_old_workouts', { row_id: crow.id }),
        // same order as client_today_day in the database
        supabase.from('assignments').select('id,program_id,start_date,ended_on').eq('client_row_id', crow.id).order('start_date', { ascending: false }).order('id', { ascending: false }),
        supabase.from('client_exercise_targets').select('exercise_id,target_kg,target_reps,note').eq('client_row_id', crow.id),
        supabase.from('session_packs').select('total,used,missed').eq('client_row_id', crow.id).maybeSingle(),
      ])
      setPack((pk as Pack | null) ?? null)
      const packIsFull = !!pk && (pk as Pack).total > 0 && (pk as Pack).used >= (pk as Pack).total
      setPackFull(packIsFull)
      if (packIsFull) return setMsg(t('You used all the sessions in your pack. Your program comes back when your coach renews it. Until then, train with the starter exercises below.'))
      const allAsg = (asgRows as Asg[]) ?? []
      const asg = allAsg.find((a) => isCurrent(a, today))
      if (!asg) {
        // a program assigned for a later date shows from that date
        const nextStart = allAsg.filter((a) => a.start_date > today && !a.ended_on).sort((a, b) => a.start_date.localeCompare(b.start_date))[0]?.start_date
        if (nextStart) return setMsg(t('Your program starts on {date}.', { date: fmtDate(parseLocalDate(nextStart), { weekday: 'long', month: 'short', day: 'numeric' }) }))
        return setMsg(t('No program yet. Ask your coach to assign one.'))
      }
      const tMap: Record<string, ExTarget> = {}
      for (const tg1 of (tg as ExTarget[]) ?? []) tMap[tg1.exercise_id] = tg1

      // 3. one round (each request takes ~0.4 s from Georgia, so rounds 3-5 used to add 1.2 s): the program with
      // its days and their exercises, which day is today (from the server, so it matches the videos the client
      // may open), and my 31 newest workouts with their sets (this day's open workout + last time's weights)
      const [{ data: prog }, { data: todayId }, { data: logRows }, { data: roundInfo }, { data: restInfo }] = await Promise.all([
        supabase.from('programs').select(`name, program_days(*, program_exercises(*, exercises(${ALT_COLS})))`).eq('id', asg.program_id)
          .eq('program_days.program_exercises.hidden', false)
          .order('day_number', { referencedTable: 'program_days' })
          .order('position', { referencedTable: 'program_days.program_exercises' })
          .single(),
        supabase.rpc('client_today_day', { row_id: crow.id }),
        supabase.from('workout_logs').select('*, set_logs(*, program_exercises(exercise_id))').in('assignment_id', allAsg.map((a) => a.id))
          .order('performed_on', { ascending: false }).order('started_at', { ascending: false }).limit(31),
        // program rule (122): round of today's day, finished "stop" program, weight increase
        supabase.rpc('client_program_round', { row_id: crow.id }),
        // rest days in the program (123)
        supabase.rpc('client_rest_today', { row_id: crow.id }),
      ])
      const ri = (roundInfo ?? null) as { round: number; finished: boolean; add_kg: number; add_every: number } | null
      if (ri?.finished) {
        setItems([])
        return setMsg(crow.status === 'solo' ? t('You did every workout of this program. Great work!') : t('Program finished! Great work. Ask your coach for the next one.'))
      }
      const rs = (restInfo ?? null) as { rest: boolean; next_on: string; next_name: string | null; next_week: number | null } | null
      if (rs?.rest) {
        setItems([])
        setRest({ next_on: rs.next_on, next_name: rs.next_name, next_week: rs.next_week })
        if (progRowName(prog)) setProgName(progRowName(prog)!)
        return setMsg('')
      }
      setRest(null)
      const up = ri && Number(ri.add_kg) > 0 && ri.round > 0 && ri.round % Math.max(1, ri.add_every) === 0 ? Number(ri.add_kg) : 0
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const progRow = prog as any
      if (progRow) setProgName(progRow.name)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      // weekly programs (120): the day's name also says its week, e.g. "Week 2 · Day 1"
      const dayList = (((progRow?.program_days as any[]) ?? []) as (Day & { week?: number | null; program_exercises?: any[] })[])
        .map((d) => (d.week ? { ...d, name: t('Week {n}', { n: d.week }) + ' · ' + d.name } : d))
      if (dayList.length === 0) return setMsg(t('Program is empty.'))
      const pick = dayList.find((d) => d.id === todayId) ?? dayList[0]
      // rest days right after today's day (123/124): no 12-hour wait, the done message gives the next workout's date
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const order = dayList.filter((d) => (d as any).rest || (d.program_exercises ?? []).length > 0)
      const pi = order.findIndex((d) => d.id === pick.id)
      let restK = 0
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (pi >= 0) while (restK < order.length - 1 && (order[(pi + restK + 1) % order.length] as any).rest) restK++
      restOnRef.current = restK > 0 ? addDays(localDate(), restK + 1) : null

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const full: PEx[] = (pick.program_exercises ?? []).map((x: any) => {
        const e = x.exercises ? exText(x.exercises) : null
        return {
          id: x.id, sets: x.sets, reps: String(x.reps), notes: x.notes, exercise_id: x.exercise_id,
          exName: e?.name ?? '?', instr: e?.instructions ?? null, video_path: x.exercises?.video_path ?? null,
          alt_exercise_id: x.alt_exercise_id ?? null, base: x.exercises ?? null,
          measure: measureOf(x.measure), link_next: !!x.link_next, drops: x.drops ?? 0,
        }
      })
      // the first exercise opens by itself; its video link starts loading now (links are kept by video file)
      const firstVideo = full[0]?.video_path
      if (firstVideo) {
        supabase.storage.from('exercise-videos').createSignedUrl(firstVideo, 3600).then(({ data }) => {
          if (data) setVideoUrls((p) => ({ ...p, [firstVideo]: data.signedUrl }))
        })
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const allLogs = (logRows as any[]) ?? []
      // this day's log, if it was started within the window (finished or not); newest start first
      const ex0 = allLogs
        .filter((l) => l.assignment_id === asg.id && l.day_id === pick.id)
        .sort((x, y) => String(y.started_at ?? '').localeCompare(String(x.started_at ?? '')))
        .find((l) => !l.missed && l.started_at && Date.now() - Date.parse(l.started_at) < WINDOW_MS)
      // today's open workout is already shown, so it doesn't count as "last time"
      const logList = allLogs.filter((l) => l.id !== ex0?.id).slice(0, 30)
      const saved = ex0?.set_logs ?? []
      // sets from recent workouts with a weight (with their exercise)
      const pastSets = logList.flatMap((l) => (l.set_logs ?? []).filter((x: { done: boolean; weight_kg: number | null }) => x.done && x.weight_kg != null))

      // last time's weights per exercise (a swapped set counts for the exercise done instead)
      const rank: Record<string, number> = {} // 0 = newest
      logList.forEach((l, i) => (rank[l.id] = i))
      const last: Last = {}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      for (const ps of (pastSets as any[]) ?? []) {
        const exId = ps.swapped_exercise_id ?? ps.program_exercises?.exercise_id
        if (!exId) continue
        const r = rank[ps.workout_log_id]
        const cur = last[exId]
        if (!cur || r < cur.rank) last[exId] = { rank: r, bySet: { [ps.set_number]: Number(ps.weight_kg) } }
        else if (r === cur.rank) cur.bySet[ps.set_number] = Number(ps.weight_kg)
      }

      // today's swaps: from the saved sets, else picked on this phone before the first set
      uid.current = (await currentUser())?.id ?? ''
      const sw: Record<string, string> = {}
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const savedRows = (saved as any[]) ?? []
      for (const sv of savedRows) if (sv.swapped_exercise_id) sw[sv.program_exercise_id] = sv.swapped_exercise_id
      const onPhone = readSwaps(uid.current)
      for (const f of full) if (!sw[f.id] && onPhone[f.id] && !savedRows.some((sv) => sv.program_exercise_id === f.id)) sw[f.id] = onPhone[f.id]
      // the coach's picks and the swapped exercises (names, how-to, videos)
      const altIds = [...new Set([...full.map((f) => f.alt_exercise_id), ...Object.values(sw)].filter((x): x is string => !!x))]
      const altMap: Record<string, AltEx> = {}
      if (altIds.length > 0) {
        const { data: ax } = await supabase.from('exercises').select(ALT_COLS).in('id', altIds)
        for (const a of (ax as AltEx[]) ?? []) altMap[a.id] = a
      }
      for (const k of Object.keys(sw)) if (!altMap[sw[k]]) delete sw[k] // no longer readable: show as planned

      // sets per exercise: coach's target first, else last time's weights; then what was already ticked
      const init: Record<string, SetRow[]> = {}
      for (const f of full) init[f.id] = prefill(f, sw[f.id] ?? f.exercise_id, tMap, last, up)
      for (const sv of savedRows) {
        const arr = init[sv.program_exercise_id]
        if (arr && sv.set_number >= 1 && sv.set_number <= arr.length) {
          arr[sv.set_number - 1] = { n: sv.set_number, weight: sv.weight_kg != null ? String(sv.weight_kg) : '', reps: sv.reps != null ? String(sv.reps) : '', done: !!sv.done, id: sv.id }
        }
      }

      // show it all at once
      setSwaps(sw)
      setAlts(altMap)
      setLastMap(last)
      setKgUp(up)
      setTargets(tMap)
      setDay(pick)
      setItems(full)
      if (full[0]) setOpenId(full[0].id)
      setSets(init)
      setStartedAt(ex0?.started_at ?? null)
      setLogId(ex0?.id ?? null)
      if (ex0?.completed) {
        completedRef.current = true
        setClosed(true)
        setMsg(doneText(ex0.started_at, ex0.partial, ex0.in_gym, restOnRef.current))
      } else setMsg('')
    } catch (e: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setMsg((e as any)?.message ?? t('Load failed.'))
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // mark the workout done once every set is saved (has an id from the database)
  useEffect(() => {
    const all = Object.values(sets).flat()
    if (!logId || completedRef.current || all.length === 0) return
    if (!all.every((r) => r.done && r.id)) return
    completedRef.current = true
    supabase.from('workout_logs').update({ completed: true, partial: false }).eq('id', logId).then(({ error }) => {
      if (error) {
        completedRef.current = false
        setMsg(t('Could not mark workout done. Check net and reload the page.'))
      } else {
        setClosed(true)
        setConfirmFinish(false)
        setMsg(doneText(startedAt, false, false, restOnRef.current))
      }
    })
  }, [sets, logId, startedAt])

  // "Finish workout": done even with some sets not ticked (machine taken, pain, no time)
  const finish = async () => {
    if (!logId) return
    const skipped = Object.values(sets).flat().filter((r) => !r.done).length
    completedRef.current = true
    const { error } = await supabase.from('workout_logs').update({ completed: true, partial: skipped > 0 }).eq('id', logId)
    if (error) {
      completedRef.current = false
      return setMsg(t('Could not finish. Check net and tap again.'))
    }
    setClosed(true)
    setConfirmFinish(false)
    setMsg(doneText(startedAt, skipped > 0, false, restOnRef.current))
  }

  // one log row per workout, even if two sets are tapped at the same time
  const ensureLog = async (): Promise<string | null> => {
    if (logId) return logId
    if (!logPromise.current) logPromise.current = createLog()
    const id = await logPromise.current
    if (!id) logPromise.current = null // let the next tap try again
    return id
  }

  const createLog = async (): Promise<string | null> => {
    // need assignment + day
    const crow = await getMyClientRow()
    if (!crow || !day) {
      setMsg(t('Save failed. Check net and tap again.'))
      return null
    }
    const { data: arows } = await supabase.from('assignments').select('id').eq('client_row_id', crow.id).lte('start_date', localDate()).or(notEnded()).order('start_date', { ascending: false }).order('id', { ascending: false }).limit(1)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const asg = (arows as any[])?.[0]
    if (!asg) {
      setMsg(t('Save failed. Check net and tap again.'))
      return null
    }
    const { data, error } = await supabase.from('workout_logs').insert({ assignment_id: asg.id, day_id: day.id, performed_on: localDate(), completed: false }).select().single()
    if (error || !data) {
      setMsg(t('Save failed. Check net and tap again.'))
      return null
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    setLogId((data as any).id)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    setStartedAt((data as any).started_at ?? new Date().toISOString())
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (data as any).id
  }

  const toggleSet = async (pexId: string, idx: number) => {
    const row = sets[pexId]?.[idx]
    if (!row) return
    if (row.done && !row.id) return // still saving, wait
    const key = `${pexId}:${idx}`
    if (pending.current.has(key)) return // double tap on same set
    pending.current.add(key)
    try {
      if (row.done) await unsaveSet(pexId, idx, row)
      else await saveSet(pexId, idx, row)
    } finally {
      pending.current.delete(key)
    }
  }

  // tap a ticked set again: remove it (ticked by mistake)
  const unsaveSet = async (pexId: string, idx: number, row: SetRow) => {
    // instant: the tick goes away at once; if the delete fails it comes back with a message
    setSets((prev) => {
      const next = { ...prev }
      next[pexId] = [...next[pexId]]
      next[pexId][idx] = { ...next[pexId][idx], done: false, id: undefined }
      return next
    })
    const { error } = await supabase.from('set_logs').delete().eq('id', row.id!)
    if (error) {
      setSets((prev) => {
        const next = { ...prev }
        next[pexId] = [...next[pexId]]
        next[pexId][idx] = { ...next[pexId][idx], done: true, id: row.id }
        return next
      })
      setMsg(t('Could not untick. Check net and tap again.'))
    }
    // a finished workout stays finished (60): fixing a set doesn't open it again or change the pack count
  }

  const saveSet = async (pexId: string, idx: number, row: SetRow) => {
    const weight = row.weight === '' ? null : Number(row.weight)
    const repsNum = row.reps === '' ? null : parseInt(row.reps)
    // instant: ticked at once, even on the first set (which first creates the workout); saved behind
    setPopKey(`${pexId}:${idx}`)
    setSets((prev) => {
      const next = { ...prev }
      next[pexId] = [...next[pexId]]
      next[pexId][idx] = { ...row, done: true }
      return next
    })
    const rollback = () =>
      setSets((prev) => {
        const next = { ...prev }
        next[pexId] = [...next[pexId]]
        next[pexId][idx] = { ...row, done: false }
        return next
      })
    const wid = await ensureLog()
    if (!wid) return rollback() // ensureLog already showed "Save failed"
    const { data, error } = await supabase.from('set_logs').insert({
      workout_log_id: wid, program_exercise_id: pexId, set_number: row.n, weight_kg: weight, reps: repsNum, done: true,
      // "Taken?": the weights count for the exercise done instead
      ...(swaps[pexId] ? { swapped_exercise_id: swaps[pexId] } : {}),
    }).select().single()
    if (error) {
      rollback()
      setMsg(t('Save failed. Tap again to retry.'))
      return
    }
    didSomething()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sid = (data as any)?.id
    if (sid) {
      setSets((prev) => {
        const next = { ...prev }
        next[pexId] = [...next[pexId]]
        next[pexId][idx] = { ...row, done: true, id: sid }
        return next
      })
    }
    // "workout done" is handled by the effect above
  }

  // timer (time exercises): the seconds go into the next unticked set; a full countdown ticks it too
  const timerDone = (f: PEx, secs: number, full: boolean) => {
    const rows = sets[f.id] ?? []
    const idx = rows.findIndex((r) => !r.done)
    if (idx < 0 || closed) return
    if (!full) return editSet(f.id, idx, 'reps', String(secs))
    const key = `${f.id}:${idx}`
    if (pending.current.has(key)) return
    pending.current.add(key)
    saveSet(f.id, idx, { ...rows[idx], reps: String(secs), typed: true }).finally(() => pending.current.delete(key))
  }

  // what a program exercise shows today: the planned one, or the one done instead ("Taken?")
  const shown = (f: PEx) => {
    const a = swaps[f.id] ? alts[swaps[f.id]] : null
    if (!a) return { exId: f.exercise_id, name: f.exName, instr: f.instr, video: f.video_path, swapped: false }
    const e = exText(a)
    return { exId: a.id, name: e.name, instr: e.instructions, video: a.video_path, swapped: true }
  }

  const loadVideo = async (path: string | null) => {
    if (!path || videoUrls[path]) return
    const { data } = await supabase.storage.from('exercise-videos').createSignedUrl(path, 3600)
    if (data) setVideoUrls((p) => ({ ...p, [path]: data.signedUrl }))
  }

  // open or close an exercise card; exercises without a video open too, so their sets can be logged.
  // The tapped card stays where the finger is (no jump when an open card above it closes).
  const openVideo = async (f: PEx) => {
    keep(document.querySelector(`[data-ex="${f.id}"]`), () => setOpenId(openId === f.id ? null : f.id))
    loadVideo(shown(f).video)
  }

  // "Taken?": do another exercise for this one today (before its first set), or go back to the plan
  const setSwap = (f: PEx, a: AltEx | null) => {
    if ((sets[f.id] ?? []).some((r) => r.done)) return // started: no swapping any more
    const next = { ...swaps }
    if (a) next[f.id] = a.id
    else delete next[f.id]
    setSwaps(next)
    if (a) setAlts((p) => ({ ...p, [a.id]: a }))
    writeSwaps(uid.current, next)
    setSets((p) => ({ ...p, [f.id]: prefill(f, a?.id ?? f.exercise_id, targets, lastMap, kgUp) }))
    setTakenFor(null)
    loadVideo(a ? a.video_path : f.video_path)
  }

  // small "your coach" link at the top; tapping it opens the coach's profile
  const coachPill = coach && (
    <Link to="/client/coach?from=today" className="flex min-h-11 min-w-0 items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-white">
      <Avatar name={coach.coach_name || t('Coach')} size={32} src={avatarUrl(coach.avatar_path)} />
      <span className="max-w-48 truncate text-sm font-semibold">{t('Coach {name}', { name: coach.coach_name })}</span>
      <Icon name="next" className="h-4 w-4 text-hero-mut" />
    </Link>
  )
  // no coach, a shop program runs (128): its name instead of the coach; opens the program's page
  const shopPill = shopRuns && shop && (
    <Link to={`/client/programs/${shop.shop_id}`} className="flex min-h-11 min-w-0 items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-white">
      <Avatar name={shop.title} size={32} />
      <span className="max-w-48 truncate text-sm font-semibold">{shop.title}</span>
      <Icon name="next" className="h-4 w-4 text-hero-mut" />
    </Link>
  )
  // the shop program's weeks (mock-up shop-start.png screen 5)
  const shopBar = shopRuns && shop && (
    <div className="mt-3 flex items-center gap-3 rounded-[14px] bg-white/7 px-3.5 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-hero-mut">{t('Program · week {n} / {weeks}', { n: shop.week, weeks: shop.weeks })}</p>
        <div className="mt-1.5"><Bar pct={(shop.done / Math.max(1, shop.needed)) * 100} tone="ok" onDark /></div>
      </div>
      <p className="flex-none text-right text-xs text-hero-mut">{t('Workouts')}<br /><b className="text-white">{shop.done} / {shop.needed}</b></p>
    </div>
  )
  // top row: my coach on the left, my profile (photo) on the right
  // share to story (Giorgi 2026-11-29): one tap from the first screen
  const shareLink = (
    <Link to="/client/share?back=/client" aria-label={t('Share to story')} className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px] bg-white/10 text-white">
      <Icon name="share" className="h-5 w-5" />
    </Link>
  )
  const coachLink = (
    <div className="flex h-12 items-center justify-between gap-2">
      {coachPill || shopPill || <span />}
      <div className="flex flex-none items-center gap-2">
        {shareLink}
        <Link to="/client/settings" aria-label={t('Your profile')} className="flex-none">
          <Avatar name={me.name || me.email || '?'} size={40} src={avatarUrl(me.avatar_path)} />
        </Link>
      </div>
    </div>
  )

  const pausedNote = status === 'paused' && (
    <p className={infoBox}>{t('Your coach has paused coaching for now. You can still train, log and chat as usual.')}</p>
  )

  const packCard = pack && pack.total > 0 && (
    <div className="mt-4 flex items-center gap-3 rounded-[14px] bg-white/7 px-3.5 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold">{t('Sessions with your coach')}</p>
        <p className="text-[13px] text-hero-mut">
          {t('{used} of {total} done', { used: pack.used, total: pack.total })}
          {pack.missed > 0 && <b className="text-pri"> · {t('{n} missed', { n: pack.missed })}</b>}
        </p>
        <div className="mt-2"><Bar pct={(pack.used / pack.total) * 100} tone="pri" onDark /></div>
      </div>
      <p className="flex-none"><span className="big text-[26px]">{Math.max(0, pack.total - pack.used)}</span> <span className="text-[13px] text-hero-mut">{t('left')}</span></p>
    </div>
  )

  // "Not now" on the finished screen, or going on to the shop: the finished screen doesn't come back
  const dismissFinished = async (to?: string) => {
    await supabase.rpc('dismiss_finished_program')
    if (to) return nav(to)
    setShop((s) => (s ? { ...s, seen: true } : s))
  }

  // a shop program's time is over (128; mock-up shop-start.png screen 6)
  if (solo && shop?.state === 'finished' && !shop.seen) {
    return (
      <Screen
        top={
          <>
            <div className="flex h-12 items-center justify-end gap-2">{shareLink}<Link to="/client/settings" aria-label={t('Your profile')}><Avatar name={me.name || me.email || '?'} size={40} src={avatarUrl(me.avatar_path)} /></Link></div>
            <p className="mt-3 truncate text-sm font-medium text-hero-mut">{shop.title} · {t('{n} / {weeks} workouts', { n: shop.needed, weeks: shop.needed })}</p>
            <h1 className="big mt-1 flex items-center gap-2 text-[clamp(26px,8vw,32px)]">
              {t('Program finished')}
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-ok text-white"><Icon name="check" className="h-5 w-5" strokeWidth={3} /></span>
            </h1>
            <p className="mt-1.5 text-sm text-hero-mut">{t('Well done! You did all {n} workouts.', { n: shop.needed })}</p>
          </>
        }
      >
        <FinishedRateCard shop={shop.shop_id} />
        <div className="rounded-[16px] bg-ok-soft p-4">
          <p className="font-extrabold text-ok-ink">{t('Your results stay')}</p>
          <p className="mt-1 text-sm text-ink">{t('Your workouts, weights and records stay in Progress for good.')}</p>
        </div>
        <button type="button" onClick={() => dismissFinished('/client/programs')} className={btn}>{t('Pick the next program')}</button>
        <Link to="/client/share?card=workouts&back=/client" className={`${btnSecondary} gap-2`}>
          <Icon name="share" className="h-5 w-5" />{t('Share to story')}
        </Link>
        {shop.price_tetri === 0 && (
          <button type="button" onClick={() => dismissFinished(`/client/programs/${shop.shop_id}`)} className={btnSecondary}>{t('Start again (it is free)')}</button>
        )}
        <button type="button" onClick={() => dismissFinished()} className="h-11 text-sm font-bold text-mut">{t('Not now, I will train on my own')}</button>
      </Screen>
    )
  }

  if (solo && !shopRuns) {
    return (
      <Screen top={<><div className="flex h-12 items-center justify-end gap-2">{shareLink}<Link to="/client/settings" aria-label={t('Your profile')}><Avatar name={me.name || me.email || '?'} size={40} src={avatarUrl(me.avatar_path)} /></Link></div><TopTitle>{t('Today')}</TopTitle></>}>
        <RestartAsk onDone={load} />
        {/* first 7 days on their own: 3 first steps (2026-12-12) */}
        <TraineeGuide />
        {/* a shop program chosen to start next Monday (128) */}
        {shop?.state === 'upcoming' && (
          <Link to={`/client/programs/${shop.shop_id}`} className="flex min-h-16 items-center gap-3 rounded-[16px] bg-ok-soft p-3.5">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] bg-card text-ok-ink"><Icon name="calendar" className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-extrabold text-ok-ink">{shop.title}</span>
              <span className="block text-sm text-ink">{t('Starts {date}', { date: fmtDate(parseLocalDate(shop.start_date), { weekday: 'long', month: 'short', day: 'numeric' }) })}</span>
            </span>
            <Icon name="next" className="h-5 w-5 flex-none text-mut" />
          </Link>
        )}
        {/* lighter Today without a coach (Giorgi 2026-11-28, mock-up week-list-solo-today.png C): the coach link and
            Find a coach live in Chat; PockFit's ready programs are the main card */}
        {shopOn && (
          <div className="flex flex-col gap-3 rounded-[16px] bg-hero p-4 text-white">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] bg-pri text-on-pri"><Icon name="dumbbell" className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-extrabold">{t('Pick a ready program')}</span>
                <span className="block text-[13px] text-hero-mut">{t('Plans from PockFit, with videos')}</span>
              </span>
            </div>
            <Link to="/client/programs" className={btn}>{t('See the programs')}</Link>
          </div>
        )}
        {/* Find a coach also when the shop is on (Giorgi, 2026-12-05) */}
        {(!shopOn || marketOn) && (
          <div className="flex items-center gap-3 rounded-[16px] bg-sec-soft p-3.5">
            <p className="min-w-0 flex-1 text-sm leading-snug text-sec-ink">
              <b>{t('Training on your own.')}</b> {t('Got a link from a coach? Open it to join.')}
            </p>
            {marketOn && (
              <Link to="/client/find" className="flex min-h-11 flex-none items-center rounded-[12px] bg-card px-3 text-center text-[13px] font-extrabold leading-tight text-sec-ink">
                {t('Find a coach')}
              </Link>
            )}
          </div>
        )}
        {/* habits and streaks above the long exercise list (Giorgi, 2026-12-05) */}
        <HabitsToday solo />
        <StreakCard />
        <ExerciseNotes canWrite />
      </Screen>
    )
  }

  if (packFull) {
    return (
      <Screen top={<>{coachLink}<TopTitle>{t('Today')}</TopTitle>{packCard}{shopBar}</>}>
        <p className={infoBox}>{msg}</p>
        <ExerciseNotes canWrite />
      </Screen>
    )
  }

  // "Train today anyway": skip the rest that is left; the next workout shows at once
  const skipRest = async () => {
    const crow = await getMyClientRow()
    if (!crow) return
    setSkipping(true)
    const { error } = await supabase.rpc('skip_rest_today', { row_id: crow.id })
    setSkipping(false)
    if (error) return setMsg(t('Save failed. Check net and tap again.'))
    setRest(null)
    load()
  }

  if (rest && items.length === 0 && !msg) {
    const nextDay = rest.next_name ? (rest.next_week ? `${t('Week {n}', { n: rest.next_week })} · ${rest.next_name}` : rest.next_name) : ''
    const when = fmtDate(parseLocalDate(rest.next_on), { weekday: 'long' })
    return (
      <Screen
        top={
          <>
            {coachLink}
            <p className="mt-5 truncate text-sm font-medium text-hero-mut">{progName}</p>
            <h1 className="big mt-1 flex items-center gap-2 text-[clamp(26px,8vw,32px)]">{t('Today is a rest day')}<Icon name="moon" className="h-7 w-7 flex-none" /></h1>
            <p className="mt-1.5 text-sm text-hero-mut">
              {t('Next workout:')} <b className="text-white">{when}{nextDay ? ` · ${nextDay}` : ''}</b>
            </p>
            {packCard}{shopBar}
          </>
        }
      >
        {pausedNote}
        {shopRuns && <RateAskCard />}
        <div className="rounded-[16px] bg-water-soft p-4">
          <p className="font-extrabold text-water-ink">{t('Recovery is part of training')}</p>
          <p className="mt-1 text-sm text-ink">{t('Drink water, sleep well, an easy walk is fine. Your muscles grow on rest days.')}</p>
        </div>
        <button type="button" disabled={skipping} onClick={skipRest} className={`${btnSecondary} disabled:opacity-50`}>
          {t('Train today anyway')}
        </button>
        <p className="-mt-1 text-center text-xs text-mut">{t('Missed a workout or want to move it? The next workout starts today.')}</p>
        <HabitsToday solo={solo} />
        <StreakCard />
      </Screen>
    )
  }

  if (msg && items.length === 0) {
    return (
      <Screen top={<>{coachLink}<TopTitle>{t('Today')}</TopTitle>{packCard}{shopBar}</>}>
        <RestartAsk onDone={load} />
        {pausedNote}
        {shopRuns && <RateAskCard />}
        <Loading text={msg} />
        {/* no program yet: one tap to ask the coach (Giorgi, 2026-11-16) */}
        {(msg === t('No program yet. Ask your coach to assign one.') || msg === t('Program finished! Great work. Ask your coach for the next one.')) && (
          <Link to="/client/chat" className={`${btn} gap-2`}>
            <Icon name="message" className="h-5 w-5" />{t('Message your coach')}
          </Link>
        )}
        <HabitsToday solo={solo} />
        <StreakCard />
      </Screen>
    )
  }

  const totalSets = Object.values(sets).flat().length
  const doneSets = Object.values(sets).flat().filter((r) => r.done).length
  const pct = totalSets ? Math.round((doneSets / totalSets) * 100) : 0
  const exDone = (id: string) => (sets[id]?.length ?? 0) > 0 && sets[id].every((r) => r.done)
  const editSet = (exId: string, i: number, key: 'weight' | 'reps', v: string) =>
    setSets((p) => ({ ...p, [exId]: p[exId].map((r, j) => (j === i ? { ...r, [key]: v, typed: true } : r)) }))
  const isDoneMsg = closed
  // last time's first-set weight for an exercise (for the weight-increase line)
  const lastKg = (exId: string) => {
    const l = lastMap[exId]
    if (!l) return undefined
    const first = Math.min(...Object.keys(l.bySet).map(Number))
    return l.bySet[first]
  }
  // one exercise card (inside a superset box when it is part of one)
  const exCard = (f: PEx, idx: number) => {
        const open = openId === f.id
        const done = exDone(f.id)
        const rows = sets[f.id] ?? []
        const part = rows.length ? rows.filter((r) => r.done).length / rows.length : 0
        const s0 = shown(f)
        // "Taken?" only before the first set of this exercise is ticked
        const canSwap = takenOn && !closed && !rows.some((r) => r.done)
        return (
          <div key={f.id} data-ex={f.id} className="scroll-mt-3 rounded-[16px] bg-card">
            <button type="button" aria-expanded={open} onClick={() => openVideo(f)} className="flex w-full items-center gap-3 p-3.5 text-left">
              <CheckCircle done={done} part={part} />
              <span className="min-w-0 flex-1">
                <span className={`block truncate font-bold ${open ? 'text-lg' : 'text-base'} ${done ? 'text-mut' : ''}`}>
                  {ssLabels[idx] && <span className="mr-1.5 inline-flex h-5 min-w-7 items-center justify-center rounded-[6px] bg-sec-soft px-1 align-[2px] text-[11px] font-extrabold text-sec-ink">{ssLabels[idx]}</span>}
                  {s0.name}
                </span>
                {s0.swapped && <span className="block truncate text-sm font-bold text-sec-ink">{t('Instead of {name}', { name: f.exName })}</span>}
                <span className="block text-sm text-mut tabular-nums">{planText(f)}{done ? ` · ${t('done')}` : ''}</span>
                {targetText(targets[s0.exId]) && (
                  <span className="block text-sm font-bold text-sec-ink">{t('Target {text}', { text: targetText(targets[s0.exId]) })}</span>
                )}
              </span>
              <Icon name={open ? 'up' : 'down'} className="h-5 w-5 text-mut" />
            </button>
            {open && (
              <div className="flex flex-col gap-2.5 px-3.5 pb-3.5">
                {canSwap && takenFor !== f.id && (
                  s0.swapped ? (
                    <button type="button" onClick={() => setSwap(f, null)} className={`${btnSmall} self-start`}>{t('Undo: back to {name}', { name: f.exName })}</button>
                  ) : (
                    <button type="button" onClick={() => setTakenFor(f.id)} className={`${btnSmall} self-start`}>{t('Taken?')}</button>
                  )
                )}
                {canSwap && takenFor === f.id && (
                  <TakenPicker original={f.base} coachPick={f.alt_exercise_id ? alts[f.alt_exercise_id] ?? null : null} onPick={(a) => setSwap(f, a)} onClose={() => setTakenFor(null)} />
                )}
                {s0.video && videoUrls[s0.video] && <video key={s0.video} src={videoUrls[s0.video]} controls className="w-full rounded-[14px] bg-hero" playsInline />}
                {s0.instr && <p className="text-sm text-mut">{s0.instr}</p>}
                {f.notes && <p className="rounded-[12px] bg-pri-soft px-3 py-2 text-sm"><b className="text-pri-ink">{solo ? t('Note:') : t('Coach:')}</b> {f.notes}</p>}
                {kgUp > 0 && !targets[s0.exId] && measureOf(f.measure) === 'reps' && lastKg(s0.exId) != null && !rows.some((r) => r.done) && (
                  <p className="rounded-[12px] bg-ok-soft px-3 py-2 text-sm font-semibold text-ok-ink">
                    <Icon name="trend" className="mr-1 inline h-4 w-4 align-[-3px]" />
                    {t('Weight up: last {a} kg → today {b} kg', { a: lastKg(s0.exId)!, b: plus(lastKg(s0.exId), kgUp) })}
                  </p>
                )}
                {targets[s0.exId]?.note && <p className="rounded-[12px] bg-sec-soft px-3 py-2 text-sm"><b className="text-sec-ink">{t('Your target:')}</b> {targets[s0.exId].note}</p>}
                {f.measure === 'time' && !closed && !done && parseInt(f.reps, 10) > 0 && (
                  <SetTimer key={f.reps} secs={parseInt(f.reps, 10)} onDone={(secs, full) => timerDone(f, secs, full)} />
                )}
                {/* planned numbers (coach's target or last time) show light; what the trainee typed or ticked shows dark */}
                {(sets[f.id] ?? []).map((s, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className={`w-11 flex-none text-xs font-bold ${s.n > f.sets ? 'text-sec-ink' : 'text-mut'}`}>{s.n > f.sets ? t('Drop {n}', { n: s.n - f.sets }) : t('Set {n}', { n: s.n })}</span>
                    <label className={`flex h-12 min-w-0 flex-1 items-center rounded-[13px] px-3 ${s.done ? 'bg-ok-soft' : 'bg-field'}`}>
                      <span className="sr-only">{t('Set {n}', { n: s.n })} · {t('kg')}</span>
                      <input className={`big w-full min-w-0 bg-transparent text-[21px] focus:outline-none ${s.done || s.typed ? 'text-ink' : 'text-mut'}`} placeholder="0" inputMode="decimal" value={s.weight} onChange={(e) => editSet(f.id, i, 'weight', e.target.value)} />
                      <span className="text-xs font-bold text-mut">{t('kg')}</span>
                    </label>
                    <label className={`flex h-12 min-w-0 flex-1 items-center rounded-[13px] px-3 ${s.done ? 'bg-ok-soft' : 'bg-field'}`}>
                      <span className="sr-only">{t('Set {n}', { n: s.n })} · {unitOf(f.measure)}</span>
                      <input className={`big w-full min-w-0 bg-transparent text-[21px] focus:outline-none ${s.done || s.typed ? 'text-ink' : 'text-mut'}`} placeholder="0" inputMode="numeric" value={s.reps} onChange={(e) => editSet(f.id, i, 'reps', e.target.value)} />
                      <span className="text-xs font-bold text-mut">{unitOf(f.measure)}</span>
                    </label>
                    <button
                      type="button"
                      aria-label={s.done ? t('Untick set {n}', { n: s.n }) : t('Tick set {n} as done', { n: s.n })}
                      aria-pressed={s.done}
                      onClick={() => toggleSet(f.id, i)}
                      className={`flex h-12 w-12 flex-none items-center justify-center rounded-[12px] ${s.done ? `bg-ok text-white ${popKey === `${f.id}:${i}` ? 'tick-pop' : ''}` : 'border-2 border-line2 text-transparent'}`}
                    >
                      <Icon name="check" className="h-5 w-5" strokeWidth={3} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
  }
  // superset groups (121): consecutive exercises joined by link_next share one box
  const ssLabels = supersetLabels(items)
  const groups: { letter: string; idx: number[] }[] = []
  items.forEach((_, i) => {
    const l = ssLabels[i][0] ?? ''
    const prev = groups[groups.length - 1]
    if (l && prev?.letter === l) prev.idx.push(i)
    else groups.push({ letter: l, idx: [i] })
  })


  return (
    <Screen
      top={
        <>
          {coachLink}
          <p className="mt-5 truncate text-sm font-medium text-hero-mut">{day?.name} · {progName}</p>
          <div className="mt-1 flex items-end justify-between gap-3">
            <h1 className="big text-[clamp(26px,8vw,32px)]">{t("Today's workout")}</h1>
            <div role="img" aria-label={t('{done} of {total} sets done', { done: doneSets, total: totalSets })} className="flex-none text-right">
              <p className="big text-[40px] leading-none">{doneSets}<span className="text-[22px] text-hero-mut">/{totalSets}</span></p>
              <p className="mt-1 text-xs text-hero-mut">{t('sets')}</p>
            </div>
          </div>
          <div className="mt-3.5"><Bar pct={pct} tone={pct === 100 ? 'ok' : 'pri'} onDark /></div>
          {packCard}{shopBar}
        </>
      }
    >
      {pausedNote}
      {shopRuns && <RateAskCard />}
      {msg && <p key={msg} className={isDoneMsg ? 'done-pop rounded-[14px] bg-ok-soft px-4 py-3 text-sm font-extrabold text-ok-ink' : errorBox}>{msg}</p>}
      {isDoneMsg && (
        <Link to="/client/share?card=workout&back=/client" className={`${btn} gap-2`}>
          <Icon name="share" className="h-5 w-5" />{t('Share to story')}
        </Link>
      )}
      {groups.map((g) => (g.letter ? (
        <div key={g.idx[0]} className="rounded-[18px] bg-sec-soft p-1.5">
          <p className="px-2 pb-1.5 pt-1 text-xs font-extrabold text-sec-ink">{t('Superset {l}', { l: g.letter })} · <span className="font-semibold">{t('back to back, then rest')}</span></p>
          <div className="flex flex-col gap-1.5">{g.idx.map((i) => exCard(items[i], i))}</div>
        </div>
      ) : exCard(items[g.idx[0]], g.idx[0])))}
      {logId && !closed && doneSets > 0 && (
        confirmFinish ? (
          <div className="flex flex-col gap-2 rounded-[18px] bg-card p-4">
            <p className="big text-[22px]">{totalSets - doneSets === 1 ? t('1 set is not ticked. Finish anyway?') : t('{n} sets are not ticked. Finish anyway?', { n: totalSets - doneSets })}</p>
            <p className="text-sm text-mut">{t('Your coach will see that some sets were skipped.')}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirmFinish(false)} className="flex h-11 items-center justify-center rounded-[14px] border border-line bg-card font-bold">{t('Keep going')}</button>
              <button type="button" onClick={finish} className="big flex h-11 items-center justify-center rounded-[14px] bg-pri text-[17px] text-on-pri">{t('Finish')}</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => (doneSets < totalSets ? setConfirmFinish(true) : finish())} className={`mt-1 ${btn}`}>
            {t('Finish workout')}
          </button>
        )
      )}
      <HabitsToday solo={solo} />
      <StreakCard />
    </Screen>
  )
}
