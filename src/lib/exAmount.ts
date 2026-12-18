import { t } from './i18n'

// Builder part 2 (121_supersets_drops_time.sql): what a program exercise counts.
// 'reps' = repetitions (reps is text like "10" or "8-12"); 'time' = reps holds seconds (plank 180);
// 'distance' = reps holds metres (run 400).
export type Measure = 'reps' | 'time' | 'distance'
export const MEASURES: Measure[] = ['reps', 'time', 'distance']

export const measureOf = (m: string | null | undefined): Measure => (m === 'time' || m === 'distance' ? m : 'reps')

// 180 → "3:00", 45 → "0:45"
export const fmtSecs = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.round(s % 60))).padStart(2, '0')}`

// "3:00" / "3:" / "180" → 180 seconds; nothing sensible → null
export function parseTime(text: string): number | null {
  const s = text.trim()
  const m = s.match(/^(\d{1,3}):(\d{0,2})$/)
  if (m) {
    const v = parseInt(m[1], 10) * 60 + (parseInt(m[2] || '0', 10) || 0)
    return v > 0 ? v : null
  }
  if (/^\d{1,5}$/.test(s)) return parseInt(s, 10) || null
  return null
}

// the planned amount as the trainee reads it: "10", "3:00", "400 m"
export function amountText(measure: string | null | undefined, reps: string): string {
  const m = measureOf(measure)
  if (m === 'time') {
    const v = parseInt(reps, 10)
    return Number.isFinite(v) ? fmtSecs(v) : reps
  }
  if (m === 'distance') return `${reps} ${t('m')}`
  return reps
}

// "3 × 10", "3 × 3:00", "3 × 10 + 2 drops"
export function planText(x: { sets: number; reps: string; measure?: string | null; drops?: number | null }): string {
  const base = `${x.sets} × ${amountText(x.measure, x.reps)}`
  const d = x.drops ?? 0
  return d > 0 ? `${base} + ${d === 1 ? t('1 drop set') : t('{n} drop sets', { n: d })}` : base
}

// the small unit next to the trainee's number box
export const unitOf = (m: string | null | undefined) => {
  const v = measureOf(m)
  return v === 'time' ? t('sec') : v === 'distance' ? t('m') : t('reps')
}

// letters for superset groups: consecutive exercises joined by link_next. Returns per row: "A1", "A2" or ''.
// The last exercise of a day can't link to anything, so its link is ignored.
export function supersetLabels<T extends { link_next?: boolean | null }>(rows: T[]): string[] {
  const out: string[] = rows.map(() => '')
  let letter = 0
  let i = 0
  while (i < rows.length) {
    let j = i
    while (j < rows.length - 1 && rows[j].link_next) j++
    if (j > i) {
      const L = String.fromCharCode(65 + (letter % 26))
      for (let k = i; k <= j; k++) out[k] = `${L}${k - i + 1}`
      letter++
    }
    i = j + 1
  }
  return out
}

// drop-set weight: about 20% lighter each drop, rounded to 0.5 kg
export const dropKg = (base: string, k: number) => {
  const w = Number(base)
  if (!base || !Number.isFinite(w) || w <= 0) return ''
  return String(Math.round(w * Math.pow(0.8, k) * 2) / 2)
}
