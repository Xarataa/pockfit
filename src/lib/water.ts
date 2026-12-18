// Water reminders (67_water.sql): small helpers shared by the client's card and the coach's view.

export type WaterSettings = { per_day: number; from: string; to: string }
export const WATER_DEFAULTS: WaterSettings = { per_day: 4, from: '09:00', to: '21:00' }

// 1000 → "1.0", 1500 → "1.5", 1250 → "1.25"
export function fmtLiters(ml: number): string {
  const s = (ml / 1000).toFixed(2).replace(/0$/, '')
  return s.endsWith('.') ? `${s}0` : s
}

// one reminder's amount: the goal shared over the reminders, rounded up to 50 ml (as in claim_due_water)
export function reminderSize(goal: number, perDay: number): number {
  if (perDay <= 0) return 500
  return Math.ceil(goal / perDay / 50) * 50
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
const toHhmm = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`

// the reminder times of a day, spread evenly from `from` to `to`
export function reminderTimes(s: WaterSettings): string[] {
  if (s.per_day <= 0) return []
  const a = toMin(s.from), b = toMin(s.to)
  if (s.per_day === 1) return [toHhmm(a)]
  return Array.from({ length: s.per_day }, (_, i) => toHhmm(a + ((b - a) * i) / (s.per_day - 1)))
}

// the next reminder still to come today, or null (none left, or the goal is reached)
export function nextReminder(s: WaterSettings, total: number, goal: number, now = new Date()): string | null {
  if (total >= goal) return null
  const cur = now.getHours() * 60 + now.getMinutes()
  return reminderTimes(s).find((x) => toMin(x) > cur) ?? null
}
