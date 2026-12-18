import { t } from './i18n'
// coach's target for one client and one exercise (23_client_exercise_targets.sql)
export type ExTarget = { exercise_id: string; target_kg: number | null; target_reps: string | null; note: string | null }

export const fmtKg = (n: number) => `${Number(n.toFixed(2))} ${t('kg')}`

// "14 kg × 10", "14 kg" or "× 10"; empty when there is no target
export function targetText(t: { target_kg: number | null; target_reps: string | null } | null | undefined) {
  if (!t || (t.target_kg == null && !t.target_reps)) return ''
  return [t.target_kg != null ? fmtKg(Number(t.target_kg)) : '', t.target_reps ? `× ${t.target_reps}` : ''].filter(Boolean).join(' ')
}
