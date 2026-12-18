// Share cards for the story (Giorgi 2026-11-29, mock-up marketing/mockups/share-cards-2.png): a trainee
// shares a picture of a record, the last workout, a food streak, workouts in N weeks or progress.
// Everything here is read from the trainee's own rows (the same ones Progress, Today and Food read).
import { addDays, localDate, parseLocalDate } from './date'
import { getMyClientRow, getMyCoach } from './coach'
import { currentUser, supabase } from './supabase'
import { exText, t } from './i18n'
import { labelOf, unitOf, type MRow } from './measure'

export type CardKind = 'record' | 'workout' | 'food' | 'workouts' | 'progress'

export type RecordData = { ex: string; kg: number; reps: number | null; plus: number; day: string }
export type WorkoutData = { day: string; kg: number; exercises: number; sets: number; name: string | null }
export type FoodData = { days: number; planned: boolean; last7: boolean[] }
export type WorkoutsData = { first: string; byWeek: number[] } // workouts per week, oldest first, this week last
export type ProgressData = { weeks: number; lines: { label: string; from: string; to: string; change: string }[] }

export type BragData = {
  coach: string | null
  record: RecordData | null
  workout: WorkoutData | null
  food: FoodData | null
  workouts: WorkoutsData | null
  progress: ProgressData | null
}

// "Giorgi Kharatishvili" → "Giorgi Kh." (the card is public: no full last name)
export function shortName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean)
  if (parts.length < 2) return parts[0] ?? ''
  return `${parts[0]} ${[...parts[parts.length - 1]].slice(0, 2).join('')}.`
}

const num = (n: number) => Math.round(n * 100) / 100
// 4780 → "4 780" (thin groups are easier to read on a big card)
export const groups = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')

// a day counts for the food streak: 2+ meals written (the same rule as Plates), and inside the calorie
// plan (±10%) when the trainee has one
export function foodDayOk(meals: Set<string>, kcal: number, target: number | null): boolean {
  if (meals.size < 2) return false
  if (!target) return true
  return Math.abs(kcal - target) <= target * 0.1
}

type FoodRow = { logged_on: string; meal: string; kcal: number }

// days in a row up to today (today only counts once it is done; otherwise the streak runs to yesterday)
export function foodStreak(rows: FoodRow[], target: number | null, today = localDate()): FoodData {
  const byDay: Record<string, { meals: Set<string>; kcal: number }> = {}
  for (const r of rows) {
    const d = (byDay[r.logged_on] ??= { meals: new Set(), kcal: 0 })
    d.meals.add(r.meal)
    d.kcal += Number(r.kcal) || 0
  }
  const ok = (day: string) => {
    const d = byDay[day]
    return !!d && foodDayOk(d.meals, d.kcal, target)
  }
  let day = ok(today) ? today : addDays(today, -1)
  let days = 0
  while (ok(day) && days < 1000) {
    days++
    day = addDays(day, -1)
  }
  const last7 = Array.from({ length: 7 }, (_, i) => ok(addDays(today, i - 6)))
  return { days, planned: !!target, last7 }
}

// the milestones that show "🔥 N days! Share it" on Food
export const FOOD_MILESTONES = [7, 14, 21, 30, 45, 60, 90, 120, 180, 270, 365]

const mondayOf = (ymd: string) => {
  const d = parseLocalDate(ymd)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return localDate(d)
}

export async function loadBrag(): Promise<BragData> {
  const empty: BragData = { coach: null, record: null, workout: null, food: null, workouts: null, progress: null }
  const [row, coach, user] = await Promise.all([getMyClientRow(), getMyCoach(), currentUser()])
  const cid = row?.id
  const uid = user?.id
  if (!cid || !uid) return empty
  const today = localDate()
  const [{ data: logs }, { data: sets }, { data: notes }, { data: food }, { data: target }, { data: meas }] = await Promise.all([
    supabase.from('workout_logs').select('id,performed_on,program_days(name),assignments!inner(client_row_id)')
      .eq('assignments.client_row_id', cid).eq('completed', true).eq('missed', false).order('performed_on', { ascending: false }).limit(500),
    supabase.from('set_logs')
      .select('workout_log_id,program_exercise_id,weight_kg,reps,swapped_exercise_id,program_exercises(exercise_id),workout_logs!inner(performed_on,assignments!inner(client_row_id))')
      .eq('workout_logs.assignments.client_row_id', cid).eq('done', true).limit(3000),
    supabase.from('exercise_notes').select('exercise_id,logged_on,sets,reps,weight_kg').eq('owner_id', uid).order('logged_on', { ascending: false }).limit(1000),
    supabase.from('food_logs').select('logged_on,meal,kcal').eq('client_row_id', cid).gte('logged_on', addDays(today, -400)).limit(5000),
    supabase.from('nutrition_targets').select('kcal').eq('client_row_id', cid).maybeSingle(),
    supabase.from('measurements').select('*').eq('client_row_id', cid).order('measured_on', { ascending: true }).limit(400),
  ])

  // every lift, from coach workouts and from "My exercises"
  type Lift = { ex: string; kg: number; reps: number | null; day: string }
  const lifts: Lift[] = []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const setRows = (sets as any[]) ?? []
  for (const s of setRows) {
    const ex = s.swapped_exercise_id ?? s.program_exercises?.exercise_id
    const kg = Number(s.weight_kg)
    if (ex && kg > 0) lifts.push({ ex, kg, reps: s.reps ?? null, day: s.workout_logs.performed_on })
  }
  type Note = { exercise_id: string; logged_on: string; sets: number | null; reps: number | null; weight_kg: number | null }
  const noteRows = (notes as Note[]) ?? []
  for (const n of noteRows) {
    const kg = Number(n.weight_kg)
    if (kg > 0) lifts.push({ ex: n.exercise_id, kg, reps: n.reps, day: n.logged_on })
  }

  // record: the newest lift heavier than everything before it in that exercise (the very first lift is no record)
  lifts.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.kg - b.kg))
  const best: Record<string, { kg: number; day: string }> = {}
  let rec: (Lift & { plus: number }) | null = null
  for (const l of lifts) {
    const b = best[l.ex]
    if (b && l.kg > b.kg && l.day > b.day) {
      // the best before this day (a heavier set later the same day stays one record)
      const plus = num(l.kg - b.kg)
      if (!rec || l.day > rec.day || (l.day === rec.day && plus >= rec.plus)) rec = { ...l, plus }
    }
    if (!b || l.kg > b.kg) best[l.ex] = { kg: l.kg, day: b && l.day === b.day ? b.day : l.day }
  }
  let record: RecordData | null = null
  if (rec) {
    const { data: ex } = await supabase.from('exercises').select('id,name,name_ka,name_ru').eq('id', rec.ex).maybeSingle()
    record = { ex: ex ? exText(ex as { name: string; name_ka: string | null; name_ru: string | null }).name : t('Exercise'), kg: rec.kg, reps: rec.reps, plus: rec.plus, day: rec.day }
  }

  // the last workout: a finished coach workout, or a day of "My exercises", whichever is newer
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const logRows = (logs as any[]) ?? []
  let workout: WorkoutData | null = null
  const lastLog = logRows[0]
  const lastNoteDay = noteRows[0]?.logged_on
  if (lastLog && (!lastNoteDay || lastLog.performed_on >= lastNoteDay)) {
    const mine = setRows.filter((s) => s.workout_log_id === lastLog.id)
    const kg = mine.reduce((a, s) => a + (Number(s.weight_kg) || 0) * (Number(s.reps) || 0), 0)
    workout = {
      day: lastLog.performed_on, kg, sets: mine.length,
      exercises: new Set(mine.map((s) => s.program_exercise_id)).size, name: lastLog.program_days?.name ?? null,
    }
  } else if (lastNoteDay) {
    const mine = noteRows.filter((n) => n.logged_on === lastNoteDay)
    const kg = mine.reduce((a, n) => a + (Number(n.weight_kg) || 0) * (Number(n.reps) || 0) * (Number(n.sets) || 1), 0)
    workout = { day: lastNoteDay, kg, sets: mine.reduce((a, n) => a + (Number(n.sets) || 1), 0), exercises: new Set(mine.map((n) => n.exercise_id)).size, name: null }
  }

  // workouts per week: coach workouts plus days with "My exercises"
  const days = new Set<string>([...logRows.map((l) => l.performed_on as string), ...noteRows.map((n) => n.logged_on)])
  let workouts: WorkoutsData | null = null
  if (days.size > 0) {
    const first = [...days].sort()[0]
    const weeks: Record<string, number> = {}
    // a coach workout and "My exercises" on the same day count once
    for (const d of days) weeks[mondayOf(d)] = (weeks[mondayOf(d)] ?? 0) + 1
    const byWeek: number[] = []
    for (let m = mondayOf(first); m <= today; m = addDays(m, 7)) byWeek.push(weeks[m] ?? 0)
    workouts = { first, byWeek }
  }

  const tgt = (target as { kcal: number } | null)?.kcal ?? null
  const fd = foodStreak((food as FoodRow[]) ?? [], tgt, today)
  const foodData = fd.days >= 2 ? fd : null

  // progress: first and last measurement, at least a week apart
  const mrows = (meas as MRow[]) ?? []
  let progress: ProgressData | null = null
  if (mrows.length >= 2) {
    const a = mrows[0]
    const z = mrows[mrows.length - 1]
    const weeks = Math.round((parseLocalDate(z.measured_on).getTime() - parseLocalDate(a.measured_on).getTime()) / (7 * 86400000))
    if (weeks >= 1) {
      const sign = (d: number) => (d > 0 ? '+' : d < 0 ? '−' : '')
      const lines: (ProgressData['lines'][number] & { size: number })[] = []
      // weight: first and last rows that have one
      const wa = mrows.find((r) => r.weight_kg != null)?.weight_kg
      const wz = [...mrows].reverse().find((r) => r.weight_kg != null)?.weight_kg
      if (wa != null && wz != null && Number(wa) !== Number(wz)) {
        const d = num(Number(wz) - Number(wa))
        lines.push({ label: t('Weight'), from: `${num(Number(wa))}`, to: `${num(Number(wz))} ${t('kg')}`, change: `${sign(d)}${Math.abs(d)} ${t('kg')}`, size: 1e9 })
      }
      const partOf = (r: MRow, k: string): number | null => {
        const v = r.parts?.[k] ?? (r as Record<string, unknown>)[`${k}_cm`]
        return v == null ? null : Number(v)
      }
      const keys = new Set<string>()
      for (const r of mrows) for (const k of Object.keys(r.parts ?? {})) keys.add(k)
      for (const k of ['waist', 'chest', 'hips']) keys.add(k)
      for (const k of keys) {
        const from = mrows.map((r) => partOf(r, k)).find((v) => v != null)
        const to = [...mrows].reverse().map((r) => partOf(r, k)).find((v) => v != null)
        if (from == null || to == null || from === to) continue
        const d = num(to - from)
        const u = unitOf(k)
        lines.push({ label: labelOf(k), from: `${num(from)}`, to: `${num(to)} ${u}`, change: `${sign(d)}${Math.abs(d)} ${u}`, size: Math.abs(d) })
      }
      lines.sort((x, y) => y.size - x.size)
      if (lines.length > 0) progress = { weeks, lines: lines.slice(0, 3).map(({ size: _size, ...l }) => l) }
    }
  }

  return { coach: coach?.coach_name ? shortName(coach.coach_name) : null, record, workout, food: foodData, workouts, progress }
}
