// Body goal per client (39_body_goal.sql): the coach picks it, the client sees it on Progress.
export type BodyGoal = 'lose' | 'gain' | 'maintain'

export const GOALS: { key: BodyGoal; label: string }[] = [
  { key: 'lose', label: 'Lose weight' },
  { key: 'gain', label: 'Gain weight' },
  { key: 'maintain', label: 'Maintain weight' },
]

export const goalLabel = (g: string | null | undefined) => GOALS.find((x) => x.key === g)?.label ?? null

// which way is good for this goal: -1 = going down is good, 1 = going up is good, 0 = no direction.
// key: 'weight' or a measurement key (waist, arms, body_fat ...)
export function goodWay(goal: string | null | undefined, key: string): -1 | 0 | 1 {
  if (goal === 'lose') return -1
  if (goal === 'gain') return key === 'waist' || key === 'body_fat' ? 0 : 1
  if (!goal) return 0 // no goal set yet: no colour, gaining is not always bad (Giorgi 2026-11-19)
  return 0
}

// chip colour for a change: green when it goes the good way, amber the other way
export function changeTone(goal: string | null | undefined, key: string, diff: number | null): 'ok' | 'warn' | 'neutral' {
  if (diff == null || Math.abs(diff) < 0.05) return 'neutral'
  const way = goodWay(goal, key)
  if (way === 0) return 'neutral'
  return Math.sign(diff) === way ? 'ok' : 'warn'
}
