// Draws a share card (src/lib/brag.ts) as a 1080 × 1920 picture, the size of an Instagram story.
// Colours come from the app's colour tokens (index.css), so a card follows the chosen theme.
import { FOOD_MILESTONES, groups, type BragData, type CardKind } from './brag'
import { fmtDate, localDate, parseLocalDate } from './date'
import { t } from './i18n'

export type CardStyle = 'glow' | 'sticker' | 'light' | 'ring'
export type Accent = 'pri' | 'sec' | 'ok'
export type DrawOpts = { kind: CardKind; style: CardStyle; accent: Accent; showCoach: boolean; weeks: number }

export const W = 1080
export const H = 1920
const PAD = 96
const FONT = '"Onest Variable", "Noto Sans Georgian Variable", system-ui, sans-serif'
const f = (weight: number, px: number) => `${weight} ${px}px ${FONT}`

// the ring only makes sense for a number that grows toward a goal
export const stylesFor = (kind: CardKind): CardStyle[] => (kind === 'food' || kind === 'workouts' ? ['glow', 'sticker', 'light', 'ring'] : ['glow', 'sticker', 'light'])

export async function fontsReady() {
  try {
    await Promise.all([500, 600, 700, 800, 900].map((w) => document.fonts.load(f(w, 60), 'აბგ PockFit 0123')))
  } catch { /* the system font draws it then */ }
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim() || '#000'
function rgba(hex: string, a: number) {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

type Pal = { bg: string; ink: string; mut: string; accent: string; on: string; soft: string; line: string }

let logo: HTMLImageElement | null = null
function loadLogo(): Promise<HTMLImageElement | null> {
  if (logo) return Promise.resolve(logo)
  return new Promise((res) => {
    const img = new Image()
    img.onload = () => res((logo = img))
    img.onerror = () => res(null)
    img.src = '/icon-192.png'
  })
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

// text broken into lines that fit the width
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (ctx.measureText(next).width > width && cur) {
      lines.push(cur)
      cur = w
    } else cur = next
  }
  if (cur) lines.push(cur)
  return lines
}

// the parts of a card, top to bottom
type Part =
  | { t: 'tag'; text: string }
  | { t: 'pre'; text: string }
  | { t: 'big'; text: string; unit?: string }
  | { t: 'post'; text: string }
  | { t: 'pill'; hi: string; rest: string }
  | { t: 'note'; text: string }
  | { t: 'bars'; values: number[] }
  | { t: 'stats'; items: { n: string; label: string }[] }
  | { t: 'lines'; items: { label: string; sub: string; value: string }[] }

const dayText = (ymd: string) => fmtDate(parseLocalDate(ymd), { day: 'numeric', month: 'long' })

export type Built = { parts: Part[]; ring?: { value: number; goal: number; small: string; post: string; note?: string } }

export function buildCard(d: BragData, kind: CardKind, weeks: number): Built | null {
  if (kind === 'record' && d.record) {
    const r = d.record
    return { parts: [
      { t: 'tag', text: `🏆 ${t('NEW RECORD')}` },
      { t: 'pre', text: r.ex },
      { t: 'big', text: r.kg % 1 !== 0 ? String(r.kg) : groups(r.kg), unit: t('kg') },
      { t: 'pill', hi: `+${r.plus} ${t('kg')}`, rest: t('on my last record') },
      { t: 'note', text: [r.reps ? t('{n} reps', { n: r.reps }) : '', dayText(r.day)].filter(Boolean).join(' · ') },
    ] }
  }
  if (kind === 'workout' && d.workout) {
    const w = d.workout
    const isToday = w.day === localDate()
    const note = [w.name, dayText(w.day)].filter(Boolean).join(' · ')
    if (w.kg <= 0) {
      return { parts: [
        { t: 'tag', text: `${t('WORKOUT DONE')} ✓` },
        { t: 'big', text: String(w.sets), unit: t('sets') },
        { t: 'stats', items: [{ n: String(w.exercises), label: t('exercises') }] },
        { t: 'note', text: note },
      ] }
    }
    return { parts: [
      { t: 'tag', text: `${t('WORKOUT DONE')} ✓` },
      { t: 'pre', text: isToday ? t('Lifted in total today') : t('Lifted in total') },
      { t: 'big', text: groups(w.kg), unit: t('kg') },
      { t: 'stats', items: [{ n: String(w.exercises), label: t('exercises') }, { n: String(w.sets), label: t('sets') }] },
      { t: 'note', text: note },
    ] }
  }
  if (kind === 'food' && d.food) {
    const fd = d.food
    const post = fd.planned ? t('days I kept to my food plan') : t('days in a row I logged my food')
    const goal = FOOD_MILESTONES.find((m) => m > fd.days) ?? fd.days
    return {
      parts: [
        { t: 'tag', text: `🔥 ${t('FOOD STREAK')}` },
        { t: 'big', text: String(fd.days) },
        { t: 'post', text: post },
        { t: 'bars', values: fd.last7.map((x) => (x ? 1 : 0)) },
        { t: 'note', text: t('Last 7 days') },
      ],
      ring: { value: fd.days, goal, small: t('/ {n} days', { n: goal }), post, note: goal > fd.days ? t('Next goal: {n} days', { n: goal }) : undefined },
    }
  }
  if (kind === 'workouts' && d.workouts) {
    const all = d.workouts.byWeek
    const list = weeks > 0 ? all.slice(-weeks) : all
    const total = list.reduce((a, b) => a + b, 0)
    if (total === 0) return null
    const n = list.length
    const avg = Math.round((total / n) * 10) / 10
    const post = t('workouts in {n} weeks', { n })
    const goal = Math.max(10, Math.ceil((total + 1) / 10) * 10)
    return {
      parts: [
        { t: 'tag', text: `💪 ${t('WORKOUTS')}` },
        { t: 'pre', text: t('I did') },
        { t: 'big', text: String(total) },
        { t: 'post', text: post },
        { t: 'bars', values: list.slice(-16) },
        { t: 'note', text: t('{n} a week on average', { n: avg }) },
      ],
      ring: { value: total, goal, small: t('/ {n} workouts', { n: goal }), post },
    }
  }
  if (kind === 'progress' && d.progress) {
    const p = d.progress
    return { parts: [
      { t: 'tag', text: `📉 ${t('MY PROGRESS')}` },
      { t: 'big', text: String(p.weeks), unit: t('weeks') },
      { t: 'lines', items: p.lines.map((l) => ({ label: l.label, sub: `${l.from} → ${l.to}`, value: l.change })) },
    ] }
  }
  return null
}

// how tall a part is, and drawing it at y (top). Returns the height.
function part(ctx: CanvasRenderingContext2D, p: Part, x: number, y: number, width: number, pal: Pal, style: CardStyle, draw: boolean): number {
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  switch (p.t) {
    case 'tag': {
      ctx.font = f(800, 34)
      const w = ctx.measureText(p.text).width + 56
      if (draw) {
        rr(ctx, x, y, w, 72, 36)
        ctx.fillStyle = style === 'light' ? pal.soft : style === 'sticker' ? 'rgba(0,0,0,0)' : 'rgba(255,255,255,0.15)'
        ctx.fill()
        ctx.fillStyle = style === 'light' ? pal.accent : pal.ink
        ctx.fillText(p.text, x + (style === 'sticker' ? 0 : 28), y + 20)
      }
      return 72
    }
    case 'pre': {
      ctx.font = f(700, 48)
      const lines = wrap(ctx, p.text, width)
      if (draw) {
        ctx.fillStyle = style === 'sticker' ? pal.ink : pal.mut
        lines.forEach((l, i) => ctx.fillText(l, x, y + i * 60))
      }
      return lines.length * 60 - 8
    }
    case 'big': {
      let size = 330
      ctx.font = f(900, size)
      const unitW = () => (p.unit ? (ctx.font = f(800, Math.round(size * 0.3)), ctx.measureText(p.unit).width + 24) : 0)
      // shrink a long number until it fits
      for (;;) {
        ctx.font = f(900, size)
        const w = ctx.measureText(p.text).width + unitW()
        if (w <= width || size < 120) break
        size -= 10
      }
      const h = Math.round(size * 0.9)
      if (draw) {
        ctx.font = f(900, size)
        ctx.fillStyle = style === 'light' ? pal.accent : pal.ink
        ctx.textBaseline = 'alphabetic'
        ctx.fillText(p.text, x - size * 0.03, y + h)
        if (p.unit) {
          const nw = ctx.measureText(p.text).width
          ctx.font = f(800, Math.round(size * 0.3))
          ctx.fillStyle = pal.ink
          ctx.fillText(p.unit, x + nw + 8, y + h)
        }
        ctx.textBaseline = 'top'
      }
      return h
    }
    case 'post': {
      ctx.font = f(800, 66)
      const lines = wrap(ctx, p.text, width)
      if (draw) {
        ctx.fillStyle = pal.ink
        lines.forEach((l, i) => ctx.fillText(l, x, y + i * 80))
      }
      return lines.length * 80 - 10
    }
    case 'pill': {
      ctx.font = f(800, 48)
      const hw = ctx.measureText(p.hi).width + 32
      if (draw) {
        rr(ctx, x, y - 6, hw, 70, 14)
        ctx.fillStyle = pal.accent
        ctx.fill()
        ctx.fillStyle = pal.on
        ctx.fillText(p.hi, x + 16, y + 6)
        ctx.font = f(700, 48)
        ctx.fillStyle = pal.ink
        ctx.fillText(p.rest, x + hw + 20, y + 6)
      }
      return 60
    }
    case 'note': {
      ctx.font = f(500, 38)
      if (draw) {
        ctx.fillStyle = style === 'sticker' ? pal.ink : pal.mut
        ctx.fillText(p.text, x, y)
      }
      return 44
    }
    case 'bars': {
      const n = p.values.length
      const gap = n > 10 ? 10 : 16
      const bw = (width - gap * (n - 1)) / n
      const max = Math.max(1, ...p.values)
      const H0 = 120
      if (draw) {
        p.values.forEach((v, i) => {
          const h = v === 0 ? 18 : Math.max(36, (v / max) * H0)
          rr(ctx, x + i * (bw + gap), y + H0 - h, bw, h, 12)
          ctx.fillStyle = v === 0 ? (style === 'glow' || style === 'ring' ? 'rgba(255,255,255,0.14)' : pal.line) : pal.accent
          ctx.fill()
        })
      }
      return H0
    }
    case 'stats': {
      const n = p.items.length
      const gap = 20
      const bw = (width - gap * (n - 1)) / n
      if (draw) {
        p.items.forEach((s, i) => {
          const bx = x + i * (bw + gap)
          rr(ctx, bx, y, bw, 170, 28)
          ctx.fillStyle = style === 'glow' || style === 'ring' ? 'rgba(255,255,255,0.10)' : pal.soft
          ctx.fill()
          ctx.textAlign = 'center'
          ctx.font = f(900, 72)
          ctx.fillStyle = pal.ink
          ctx.fillText(s.n, bx + bw / 2, y + 26)
          ctx.font = f(600, 34)
          ctx.fillStyle = style === 'sticker' ? pal.ink : pal.mut
          ctx.fillText(s.label, bx + bw / 2, y + 112)
          ctx.textAlign = 'left'
        })
      }
      return 170
    }
    case 'lines': {
      const rowH = 150
      if (draw) {
        p.items.forEach((l, i) => {
          const ry = y + i * rowH
          ctx.font = f(800, 50)
          ctx.fillStyle = pal.ink
          ctx.fillText(l.label, x, ry + 14)
          ctx.font = f(500, 36)
          ctx.fillStyle = style === 'sticker' ? pal.ink : pal.mut
          ctx.fillText(l.sub, x, ry + 80)
          ctx.font = f(900, 72)
          ctx.fillStyle = style === 'light' ? pal.accent : pal.ink
          ctx.textAlign = 'right'
          ctx.fillText(l.value, x + width, ry + 26)
          ctx.textAlign = 'left'
          if (i < p.items.length - 1) {
            ctx.fillStyle = style === 'glow' ? 'rgba(255,255,255,0.15)' : pal.line
            ctx.fillRect(x, ry + rowH - 4, width, 3)
          }
        })
      }
      return p.items.length * rowH - 10
    }
  }
}

const GAP = 30

export async function drawCard(canvas: HTMLCanvasElement, d: BragData, o: DrawOpts): Promise<boolean> {
  const built = buildCard(d, o.kind, o.weeks)
  if (!built) return false
  await fontsReady()
  const img = await loadLogo()
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const style: CardStyle = o.style === 'ring' && !built.ring ? 'glow' : o.style
  const hero = css('hero')
  const accent = css(o.accent)
  const dark: Pal = { bg: hero, ink: '#FFFFFF', mut: css('hero-mut'), accent, on: o.accent === 'pri' ? css('on-pri') : '#FFFFFF', soft: 'rgba(255,255,255,0.12)', line: 'rgba(255,255,255,0.15)' }
  const pal: Pal = style === 'sticker'
    ? { bg: css('page'), ink: css('ink'), mut: css('mut'), accent: css('ink'), on: css('page'), soft: css('field'), line: css('line2') }
    : style === 'light'
      ? { bg: css('page'), ink: css('ink'), mut: css('mut'), accent: css('pri'), on: css('on-pri'), soft: css('pri-soft'), line: css('line2') }
      : dark

  // background
  ctx.clearRect(0, 0, W, H)
  if (style === 'glow' || style === 'ring') {
    ctx.fillStyle = hero
    ctx.fillRect(0, 0, W, H)
    const other = css(o.accent === 'ok' ? 'pri' : o.accent === 'sec' ? 'water' : 'sec')
    const g1 = ctx.createRadialGradient(W * 0.9, 0, 0, W * 0.9, 0, W * 1.2)
    g1.addColorStop(0, rgba(accent, 0.6))
    g1.addColorStop(1, rgba(accent, 0))
    ctx.fillStyle = g1
    ctx.fillRect(0, 0, W, H)
    const g2 = ctx.createRadialGradient(0, H, 0, 0, H, W * 1.1)
    g2.addColorStop(0, rgba(other, 0.45))
    g2.addColorStop(1, rgba(other, 0))
    ctx.fillStyle = g2
    ctx.fillRect(0, 0, W, H)
  } else if (style === 'sticker') {
    ctx.fillStyle = css('pri')
    ctx.fillRect(0, 0, W, H)
    ctx.save()
    ctx.strokeStyle = rgba(css('ink'), 0.08)
    ctx.lineWidth = 40
    for (let i = -H; i < W + H; i += 80) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i + H, H)
      ctx.stroke()
    }
    ctx.restore()
  } else {
    ctx.fillStyle = css('page')
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = rgba(css('ink'), 0.1)
    for (let yy = 20; yy < H; yy += 48) for (let xx = 20; xx < W; xx += 48) {
      ctx.beginPath()
      ctx.arc(xx, yy, 4, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // logo + name (Instagram covers the top ~200 px with the profile line, so it starts lower)
  const topY = 230
  if (img) {
    ctx.save()
    rr(ctx, PAD, topY, 84, 84, 22)
    ctx.clip()
    ctx.drawImage(img, PAD, topY, 84, 84)
    ctx.restore()
  }
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.font = f(800, 48)
  ctx.fillStyle = style === 'glow' || style === 'ring' ? '#FFFFFF' : css('ink')
  ctx.fillText('PockFit', PAD + 108, topY + 44)
  if (style === 'light') {
    ctx.font = f(500, 36)
    ctx.fillStyle = css('mut')
    ctx.textAlign = 'right'
    ctx.fillText(fmtDate(new Date(), { day: 'numeric', month: 'short' }), W - PAD, topY + 44)
    ctx.textAlign = 'left'
  }

  // footer: coach's name, or the slogan when there is no coach (or the name is switched off)
  const footY = 1660
  const footInk = style === 'glow' || style === 'ring' ? css('hero-mut') : style === 'sticker' ? css('ink') : css('mut')
  const footStrong = style === 'glow' || style === 'ring' ? '#FFFFFF' : css('ink')
  if (style !== 'sticker') {
    ctx.fillStyle = style === 'light' ? css('line2') : 'rgba(255,255,255,0.18)'
    ctx.fillRect(PAD, footY - 40, W - PAD * 2, 3)
  }
  ctx.textBaseline = 'top'
  const pieces: [string, boolean][] = d.coach && o.showCoach
    ? [[`${t('Coach')}: `, false], [d.coach, true], [' · pockfit.ge', false]]
    : [[`${t('Whole fitness in your pocket')} · `, false], ['pockfit.ge', true]]
  let fx = PAD
  for (const [text, strong] of pieces) {
    ctx.font = f(strong ? 800 : 500, 38)
    ctx.fillStyle = strong ? footStrong : footInk
    ctx.fillText(text, fx, footY)
    fx += ctx.measureText(text).width
  }

  const width = W - PAD * 2
  if (style === 'ring' && built.ring) {
    const r = built.ring
    const cx = W / 2
    const cy = 860
    const R = 300
    ctx.lineCap = 'round'
    ctx.lineWidth = 60
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = accent
    ctx.beginPath()
    ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, r.value / r.goal))
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.font = f(900, 230)
    ctx.fillStyle = '#FFFFFF'
    ctx.fillText(String(r.value), cx, cy + 70)
    ctx.font = f(600, 40)
    ctx.fillStyle = css('hero-mut')
    ctx.fillText(r.small, cx, cy + 140)
    ctx.textBaseline = 'top'
    ctx.font = f(800, 66)
    ctx.fillStyle = '#FFFFFF'
    const lines = wrap(ctx, r.post, width)
    lines.forEach((l, i) => ctx.fillText(l, cx, cy + R + 90 + i * 80))
    if (r.note) {
      ctx.font = f(500, 40)
      ctx.fillStyle = css('hero-mut')
      ctx.fillText(r.note, cx, cy + R + 90 + lines.length * 80 + 24)
    }
    ctx.textAlign = 'left'
    return true
  }

  // the stack of parts, standing on the footer
  const inner = style === 'sticker' ? 56 : 0
  const pw = width - inner * 2
  const heights = built.parts.map((p) => part(ctx, p, 0, 0, pw, pal, style, false))
  const total = heights.reduce((a, b) => a + b, 0) + GAP * (heights.length - 1)
  const bottom = style === 'sticker' ? footY - 90 : footY - 110
  let y = bottom - total - inner
  if (style === 'sticker') {
    const bx = PAD
    const by = y - inner
    const bw = width
    const bh = total + inner * 2
    rr(ctx, bx + 22, by + 22, bw, bh, 44)
    ctx.fillStyle = css('ink')
    ctx.fill()
    rr(ctx, bx, by, bw, bh, 44)
    ctx.fillStyle = css('page')
    ctx.fill()
    ctx.lineWidth = 10
    ctx.strokeStyle = css('ink')
    ctx.stroke()
  }
  built.parts.forEach((p, i) => {
    part(ctx, p, PAD + inner, y, pw, pal, style, true)
    y += heights[i] + GAP
  })
  return true
}

export function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((res) => canvas.toBlob((b) => res(b), 'image/png'))
}
