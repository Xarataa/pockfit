import { t } from './i18n'
// Body measurements a client can choose to track (24_tracked_measurements.sql).
// Known parts use these keys; anything else is a custom name the client or coach typed.
export const PARTS: { key: string; label: string }[] = [
  { key: 'waist', label: 'Waist' },
  { key: 'chest', label: 'Chest' },
  { key: 'hips', label: 'Hips' },
  { key: 'thighs', label: 'Thighs' },
  { key: 'arms', label: 'Arms' },
  { key: 'calves', label: 'Calves' },
  { key: 'shoulders', label: 'Shoulders' },
  { key: 'neck', label: 'Neck' },
  { key: 'body_fat', label: 'Body fat' },
]

export const DEFAULT_TRACKED = ['waist', 'chest', 'hips']

export const labelOf = (key: string) => {
  const label = PARTS.find((p) => p.key === key)?.label
  return label ? t(label) : key
}
export const unitOf = (key: string) => (key === 'body_fat' ? '%' : t('cm'))

// typed name → key: "hips" or "Hips" becomes the known key, anything else stays as typed
export function keyFor(name: string) {
  const n = name.trim().replace(/\s+/g, ' ').slice(0, 40)
  return PARTS.find((p) => p.label.toLowerCase() === n.toLowerCase() || p.key === n.toLowerCase())?.key ?? n
}

export type MRow = {
  id: string
  measured_on: string
  created_at?: string
  weight_kg: number | null
  parts?: Record<string, number> | null
  waist_cm?: number | null
  chest_cm?: number | null
  hips_cm?: number | null
}

// value of one part in one check-in (old rows kept waist/chest/hips in their own columns)
export function valueOf(r: MRow, key: string): number | null {
  const v = r.parts?.[key]
  if (v != null) return Number(v)
  const old = key === 'waist' ? r.waist_cm : key === 'chest' ? r.chest_cm : key === 'hips' ? r.hips_cm : null
  return old != null ? Number(old) : null
}

// rows newest first → latest value and change since the first one
export function partSummary(rows: MRow[], key: string) {
  const vals = rows.map((r) => valueOf(r, key)).filter((v): v is number => v != null)
  if (vals.length === 0) return { latest: null as number | null, change: null as number | null }
  return { latest: vals[0], change: vals.length > 1 ? vals[0] - vals[vals.length - 1] : null }
}

export function changeText(diff: number | null, unit: string) {
  if (diff == null) return null
  if (Math.abs(diff) < 0.05) return t('Same')
  return `${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)} ${unit}`
}
