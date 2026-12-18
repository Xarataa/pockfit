// Habits (80_habits.sql, Update 4 part 1): shared by the trainee's card on Today and the coach's card on
// the client page. Habits belong to the person (owner_id), so they stay when coaching starts or ends.
import { supabase } from './supabase'
import { addDays, localDate, mondayOf } from './date'

export type HabitKind = 'tick' | 'number' | 'hours'
export type Habit = { id: string; owner_id: string; name: string; kind: HabitKind; goal: number; created_at: string }
export type HabitLog = { habit_id: string; day: string; value: number; met: boolean }

// examples in the "New habit" form (the name is translated when shown)
export const HABIT_EXAMPLES: { name: string; kind: HabitKind; goal: number }[] = [
  { name: 'Steps', kind: 'number', goal: 10000 },
  { name: 'Sleep', kind: 'hours', goal: 8 },
  { name: 'Stretch 10 min', kind: 'tick', goal: 1 },
  { name: 'No sugary drinks', kind: 'tick', goal: 1 },
  { name: 'Fruit and veg (portions)', kind: 'number', goal: 5 },
  { name: 'Take creatine', kind: 'tick', goal: 1 },
]

// how far back we read: enough for a streak up to 60 days and this week
const BACK = 59

export async function loadHabits(owner: string): Promise<{ habits: Habit[]; logs: HabitLog[]; error: string }> {
  const { data, error } = await supabase
    .from('habits')
    .select('id, owner_id, name, kind, goal, created_at')
    .eq('owner_id', owner)
    .is('removed_at', null)
    .order('created_at')
  if (error) return { habits: [], logs: [], error: error.message }
  const habits = ((data ?? []) as Habit[]).map((h) => ({ ...h, goal: Number(h.goal) }))
  if (!habits.length) return { habits, logs: [], error: '' }
  const { data: l, error: e2 } = await supabase
    .from('habit_logs')
    .select('habit_id, day, value, met')
    .in('habit_id', habits.map((h) => h.id))
    .gte('day', addDays(localDate(), -BACK))
  return { habits, logs: ((l ?? []) as HabitLog[]).map((x) => ({ ...x, value: Number(x.value) })), error: e2?.message ?? '' }
}

export function logOf(logs: HabitLog[], habitId: string, day: string): HabitLog | undefined {
  return logs.find((l) => l.habit_id === habitId && l.day === day)
}

// days in a row the goal was met: counts back from today, or from yesterday while today is still open
export function streakOf(logs: HabitLog[], habitId: string, today = localDate()): number {
  const met = new Set(logs.filter((l) => l.habit_id === habitId && l.met).map((l) => l.day))
  let day = met.has(today) ? today : addDays(today, -1)
  let n = 0
  while (met.has(day) && n <= BACK) {
    n++
    day = addDays(day, -1)
  }
  return n
}

// Monday to Sunday of this week: 'met' | 'missed' | 'open' (today not met yet, or later) | 'before' (habit not made yet)
export type DayState = 'met' | 'missed' | 'open' | 'before'
export function weekOf(logs: HabitLog[], h: Habit, today = localDate()): { day: string; state: DayState }[] {
  const mon = mondayOf(today)
  const made = localDate(new Date(h.created_at))
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(mon, i)
    const l = logOf(logs, h.id, day)
    if (l?.met) return { day, state: 'met' as const }
    if (day >= today) return { day, state: 'open' as const }
    if (day < made) return { day, state: 'before' as const }
    return { day, state: 'missed' as const }
  })
}

// 10000 → "10,000"; 7.5 → "7.5"
export function fmtNum(n: number): string {
  return Number.isInteger(n) ? n.toLocaleString('en-US') : String(Math.round(n * 10) / 10)
}

// typed text → a number the database accepts for this kind, or null
export function parseValue(kind: HabitKind, s: string): number | null {
  const n = Number(s.replace(/\s/g, '').replace(',', '.'))
  if (s.trim() === '' || !Number.isFinite(n) || n < 0) return null
  if (kind === 'hours') return n <= 24 ? Math.round(n * 10) / 10 : null
  return n <= 1000000 ? Math.round(n) : null
}
