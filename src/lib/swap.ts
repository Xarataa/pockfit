import { localDate } from './date'
import { exText } from './i18n'
import { supabase } from './supabase'

// "Taken?" alternatives (64_taken_alternatives.sql, switch 'taken_alternatives'): machine busy → do
// another exercise instead, today only, before the first set of it is ticked. The weights are saved with
// set_logs.swapped_exercise_id and count for that exercise.

export type AltEx = {
  id: string; name: string; name_ka: string | null; instructions: string | null; instructions_ka: string | null
  muscle_group: string | null; video_path: string | null; alt_exercise_id: string | null; place?: string | null
}
export const ALT_COLS = 'id,name,name_ka,name_ru,instructions,instructions_ka,instructions_ru,muscle_group,video_path,alt_exercise_id,place'

// the starter exercises: the system pick and the list to browse come only from them
let starter: Promise<AltEx[]> | null = null
export function starterExercises(): Promise<AltEx[]> {
  starter ??= (async () => {
    const { data, error } = await supabase.from('exercises').select(ALT_COLS).is('coach_id', null).order('name')
    if (error) starter = null // try again next time
    return (data as AltEx[]) ?? []
  })()
  return starter
}

export const altName = (e: AltEx) => exText(e).name

// a coach's own exercise may still say "Legs": the starter list split it into these (99_exercise_place.sql)
const LEGS = ['quads', 'hamstrings', 'calves']
export function sameGroup(group: string, other: string | null): boolean {
  const o = other?.trim().toLowerCase()
  return !!o && (o === group || (group === 'legs' && LEGS.includes(o)))
}

// the system's pick: the admin's alternative for a starter exercise, else a starter exercise of the
// same muscle group (not the exercise itself and not the coach's pick)
export function systemPick(original: AltEx | null, coachPick: string | null, list: AltEx[]): AltEx | null {
  if (!original) return null
  const skip = (e: AltEx) => e.id === original.id || e.id === coachPick
  if (original.alt_exercise_id) {
    const admin = list.find((e) => e.id === original.alt_exercise_id)
    if (admin && !skip(admin)) return admin
  }
  const group = original.muscle_group?.trim().toLowerCase()
  if (!group) return null
  return list.find((e) => !skip(e) && sameGroup(group, e.muscle_group)) ?? null
}

// a swap picked before its first set is ticked lives on this phone until that set is saved (then the
// set row carries it). Kept per account and for today only.
type Saved = { day: string; user: string; swaps: Record<string, string> }
const KEY = 'takenSwaps'
export function readSwaps(user: string): Record<string, string> {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
    return s && s.day === localDate() && s.user === user ? s.swaps : {}
  } catch {
    return {}
  }
}
export function writeSwaps(user: string, swaps: Record<string, string>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ day: localDate(), user, swaps } satisfies Saved))
  } catch { /* private mode: the swap still works until the page is closed */ }
}
