import { changeTone } from '../lib/goal'
import { labelOf, type MRow, unitOf, valueOf } from '../lib/measure'
import { fmtDate, parseLocalDate } from '../lib/date'
import { Chip } from '../ui'
import { t } from '../lib/i18n'

// Body silhouette, first check-in vs latest: each measured part is drawn wider or thinner.
// Each part: [usual cm, half width in the drawing]. Parts that are not measured keep the usual width.
const BASE: Record<string, [number, number]> = {
  neck: [38, 7], shoulders: [115, 31], chest: [100, 26], waist: [84, 20],
  hips: [98, 25], thighs: [56, 12], calves: [37, 7.5], arms: [33, 6.5],
}
const SHAPE_KEYS = Object.keys(BASE)
const EXAGGERATE = 2 // changes are drawn twice as big, so a few cm can be seen
// values outside these (cm) are typos, e.g. shoulders 12: left out of the drawing (the chips still show them)
const REAL: Record<string, [number, number]> = {
  neck: [25, 60], shoulders: [70, 170], chest: [60, 170], waist: [45, 180],
  hips: [60, 180], thighs: [30, 100], calves: [20, 65], arms: [15, 65],
}
const isReal = (k: string, v: number) => v >= REAL[k][0] && v <= REAL[k][1]

// keep a human shape whatever the numbers: shoulders wider than chest, neck and legs in proportion
function proportion(hw: Record<string, number>) {
  hw.shoulders = Math.max(hw.shoulders, hw.chest + 3, hw.waist + 4)
  hw.neck = Math.min(hw.neck, hw.shoulders * 0.32)
  hw.thighs = Math.min(hw.thighs, hw.hips * 0.62)
  hw.calves = Math.min(hw.calves, hw.thighs * 0.8)
  hw.arms = Math.min(hw.arms, hw.shoulders * 0.3)
  return hw
}

type Pt = [number, number]

// smooth closed outline through the points (Catmull-Rom curve)
function smooth(pts: Pt[]) {
  const n = pts.length
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`
  }
  return d + 'Z'
}

// mirror right-side points (top to bottom) into a closed outline around x = cx
const mirrored = (cx: number, right: Pt[]): Pt[] => [
  ...right.map(([w, y]): Pt => [cx + w, y]),
  ...right.slice().reverse().map(([w, y]): Pt => [cx - w, y]),
]

function Figure({ hw, fill, stroke }: { hw: Record<string, number>; fill: string; stroke: string }) {
  const cx = 60
  const torso = smooth(mirrored(cx, [
    [hw.neck, 33], [hw.neck, 44], [hw.shoulders * 0.75, 50], [hw.shoulders, 58], [hw.chest, 80],
    [hw.waist, 112], [hw.hips, 136], [hw.hips * 0.92, 150], [2, 152],
  ]))
  const legX = Math.max(hw.hips * 0.5, hw.thighs + 1)
  const leg = (dir: number) => smooth(mirrored(cx + dir * legX, [
    [hw.thighs, 146], [hw.thighs, 165], [hw.thighs * 0.6, 200], [hw.calves, 218], [hw.calves * 0.55, 244], [hw.calves * 0.5, 248],
  ]))
  // arms hang slightly away from the body, so the waist stays visible
  const arm = (dir: number) => {
    const line: [number, number, number][] = [ // [width, y, centre offset from the body's middle]
      [hw.arms * 0.9, 56, hw.shoulders - hw.arms * 0.35], [hw.arms, 80, hw.shoulders + 1], [hw.arms * 0.75, 108, hw.shoulders + 4],
      [hw.arms * 0.8, 120, hw.shoulders + 5], [hw.arms * 0.55, 146, hw.shoulders + 7], [hw.arms * 0.5, 152, hw.shoulders + 7],
    ]
    const right: Pt[] = line.map(([w, y, c]) => [cx + dir * c + w, y])
    const left: Pt[] = line.slice().reverse().map(([w, y, c]) => [cx + dir * c - w, y])
    return smooth([...right, ...left])
  }
  return (
    <g fill={fill} stroke={stroke} strokeWidth="1.5" strokeLinejoin="round">
      <path d={arm(1)} />
      <path d={arm(-1)} />
      <path d={leg(1)} />
      <path d={leg(-1)} />
      <path d={torso} />
      <ellipse cx={cx} cy={18} rx={11.5} ry={14.5} />
    </g>
  )
}

// box: classes for a wrapper (Progress shows it as its own card); nothing is drawn without measurements
// empty: a line to show instead of nothing when there are no measurements (the Home widget)
export default function BodyShape({ rows, goal, box = '', empty }: { rows: MRow[]; goal?: string | null; box?: string; empty?: string }) {
  // rows: newest first. For each part: its first and latest real value (typos are left out, so the
  // chips match the drawing)
  const firstLast = (key: string) => {
    const vals = rows.map((r) => valueOf(r, key)).filter((v): v is number => v != null && isReal(key, v))
    return vals.length ? { first: vals[vals.length - 1], last: vals[0], count: vals.length } : null
  }
  const day = (ymd?: string) => (ymd ? fmtDate(parseLocalDate(ymd), { month: 'short', day: 'numeric' }) : '')
  // numbers left out, e.g. "Shoulders 12 cm (Nov 1)"
  const typos = rows.flatMap((r) => SHAPE_KEYS.flatMap((k) => {
    const v = valueOf(r, k)
    return v != null && !isReal(k, v) ? [`${labelOf(k)} ${v} ${unitOf(k)} (${day(r.measured_on)})`] : []
  }))
  const parts = SHAPE_KEYS.map((k) => ({ k, v: firstLast(k) })).filter((p) => p.v)
  const changed = parts.filter((p) => p.v!.count > 1)
  if (parts.length === 0) return empty ? <p className={`${box} text-sm text-mut`}>{empty}</p> : null
  if (changed.length === 0) {
    return <p className={`${box} text-sm text-mut`}>{t('After 2 check-ins with measurements, the body shape shows the change here.')}</p>
  }

  const start: Record<string, number> = {}
  const now: Record<string, number> = {}
  const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
  for (const k of SHAPE_KEYS) {
    const [cm, w] = BASE[k]
    // only real-looking values shape the drawing
    const vals = rows.map((r) => valueOf(r, k)).filter((v): v is number => v != null && isReal(k, v))
    const first = vals[vals.length - 1], last = vals[0]
    const r0 = vals.length ? clamp(first / cm, 0.8, 1.3) : 1
    const r1 = vals.length > 1 ? clamp(r0 * (1 + EXAGGERATE * (last / first - 1)), Math.max(0.7, r0 * 0.75), Math.min(1.45, r0 * 1.3)) : r0
    start[k] = w * r0
    now[k] = w * r1
  }
  proportion(start)
  proportion(now)
  const withParts = rows.filter((r) => SHAPE_KEYS.some((k) => valueOf(r, k) != null))

  return (
    <div className={`${box} flex flex-col gap-3`}>
      <div className="grid grid-cols-2 gap-2">
        {[
          { title: t('Start'), date: day(withParts[withParts.length - 1]?.measured_on), hw: start, fill: 'var(--color-field)', stroke: 'var(--color-mut)' },
          { title: t('Now'), date: day(withParts[0]?.measured_on), hw: now, fill: 'var(--color-sec-soft)', stroke: 'var(--color-sec)' },
        ].map((f) => (
          <div key={f.title} className="flex flex-col items-center rounded-[14px] bg-card">
            <svg viewBox="-8 0 136 252" className="h-72 w-full" role="img" aria-label={`${f.title} ${f.date}`}>
              <Figure hw={f.hw} fill={f.fill} stroke={f.stroke} />
            </svg>
            <p className="text-sm font-extrabold">{f.title}</p>
            <p className="text-xs text-mut">{f.date}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {changed.map(({ k, v }) => {
          const diff = v!.last - v!.first
          const txt = `${labelOf(k)} ${Math.abs(diff) < 0.05 ? '±0' : `${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)}`} ${unitOf(k)}`
          return <Chip key={k} tone={changeTone(goal, k, diff)}>{txt}</Chip>
        })}
      </div>
      {typos.length > 0 && (
        <p className="text-xs font-bold text-warn-ink">{t('Left out, looks like a typo: {list}', { list: typos.join(', ') })}</p>
      )}
      <p className="text-xs text-mut">{t('Changes are drawn twice as big, so small ones are easy to see.')}</p>
    </div>
  )
}
