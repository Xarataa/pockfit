import { IN_STORE_APP } from './native'
import { addDays, localDate } from './date'
import { supabase } from './supabase'
import type { Habit } from './habits'

// Steps from Apple Health (Giorgi, 2026-12-05): iPhone store app only. Read-only: PockFit asks Apple Health for
// the step count and writes it into the person's own Steps habit (habit_logs, last 7 days, like typing it in).
// Apple never tells an app whether reading was refused (it just gives 0), so "connected" is remembered on the
// phone. Loaded on demand, so the website never downloads the plugin.

const KEY = 'healthSteps'
// developer computer only: ?fakehealth in the address shows made-up steps, to see the screens without an iPhone
const FAKE = import.meta.env.DEV && typeof location !== 'undefined' && location.search.includes('fakehealth')
export const healthPossible = () => FAKE || (IN_STORE_APP && /iphone|ipad|ipod/i.test(navigator.userAgent))

export function healthConnected(): boolean {
  if (FAKE) return true
  try {
    return healthPossible() && localStorage.getItem(KEY) === 'on'
  } catch {
    return false
  }
}
function remember(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, 'on')
    else localStorage.removeItem(KEY)
  } catch { /* private mode */ }
}

// the habit we fill: a number habit called Steps (the example in "New habit", or typed in Georgian / Russian)
const STEP_NAMES = ['steps', 'ნაბიჯები', 'шаги']
export const isStepsHabit = (h: Habit) => h.kind === 'number' && STEP_NAMES.includes(h.name.trim().toLowerCase())

// Apple's own "Allow PockFit to read Steps?" screen
export async function connectHealth(): Promise<boolean> {
  if (!healthPossible()) return false
  const { Health } = await import('@capgo/capacitor-health')
  const a = await Health.isAvailable()
  if (!a.available) return false
  await Health.requestAuthorization({ read: ['steps'] })
  remember(true)
  return true
}

export function disconnectHealth() {
  remember(false)
}

// steps per day for the last `days` days (today included, oldest first), from Apple Health. Days with no
// steps come back as 0, so a chart always has every day.
export async function stepsDays(days: number): Promise<{ day: string; steps: number }[]> {
  if (FAKE) return Array.from({ length: days }, (_, i) => ({ day: addDays(localDate(), i - days + 1), steps: i === days - 1 ? 6240 : 3000 + ((i * 7919) % 9000) }))
  const { Health } = await import('@capgo/capacitor-health')
  const first = addDays(localDate(), -(days - 1))
  const from = new Date(`${first}T00:00:00`)
  const { samples } = await Health.queryAggregated({ dataType: 'steps', startDate: from.toISOString(), endDate: new Date().toISOString(), bucket: 'day', aggregation: 'sum' })
  const got: Record<string, number> = {}
  for (const x of samples) got[localDate(new Date(x.startDate))] = (got[localDate(new Date(x.startDate))] ?? 0) + Math.round(x.value)
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(first, i)
    return { day, steps: got[day] ?? 0 }
  })
}

async function stepsByDay(): Promise<Record<string, number>> {
  const out: Record<string, number> = {}
  for (const d of await stepsDays(7)) out[d.day] = d.steps
  return out
}

// the daily step goal: the Steps habit's goal when there is one, else 10,000
export const STEP_GOAL = 10000
export async function stepGoal(uid: string): Promise<number> {
  const { data } = await supabase.from('habits').select('id, owner_id, name, kind, goal, created_at').eq('owner_id', uid).is('removed_at', null)
  const h = ((data ?? []) as Habit[]).find(isStepsHabit)
  return h ? Number(h.goal) || STEP_GOAL : STEP_GOAL
}

// write Apple Health's numbers into the Steps habit where they are higher than what is saved
// (so a number typed by hand is never lowered). Returns true when something changed.
export async function syncSteps(h: Habit, saved: { day: string; value: number }[]): Promise<boolean> {
  if (!healthConnected()) return false
  const steps = await stepsByDay()
  const have = new Map(saved.map((l) => [l.day, l.value]))
  const rows = Object.entries(steps)
    .filter(([day, n]) => n > 0 && n > (have.get(day) ?? 0))
    .map(([day, n]) => ({ habit_id: h.id, day, value: Math.min(n, 1_000_000) }))
  if (!rows.length) return false
  const { error } = await supabase.from('habit_logs').upsert(rows)
  return !error
}
