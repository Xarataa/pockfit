import { useEffect, useRef, useState } from 'react'
import { t } from '../lib/i18n'
import './landing-flow.css'

// Landing section 02 "Instead of chaos" (Giorgi, 2026-11-20; mock-up https://claude.ai/artifact/U3fiuGiot9dFCcZwFHLKMh v7).
// A coach (or trainee) tangled with 4 apps and 4 clients. The PockFit ball pops up, then the apps fly into it one by
// one, each taking its lines with it, until only clean lines are left: coach → PockFit → clients. Then the trainee
// version plays, and so on. It starts when the drawing scrolls into view. Tapping a tab plays that one and stops the
// automatic switching for good; "Replay" plays it again. With "reduce motion" the finished picture shows, no movement.
// The drawing is built with DOM calls (fixed strings and t() text only, set with textContent, never as HTML).

type Who = 'coach' | 'trainee'
type App = [number, number, string, string] // x, y, name, emoji
const CLIENTS = [[46, 345], [129, 345], [213, 345], [300, 345]]
const TOP = [180, 40]
const PF = [180, 250]
const ORBIT = [[-36, -32], [-14, -46], [14, -46], [36, -32]] // where the swallowed apps sit on the ball
const SET: Record<Who, { top: string; apps: App[]; ends: string[]; ticks: string[]; notes: [string, number, number, string][]; mess: string; clean: string }> = {
  coach: {
    top: 'Coach',
    apps: [[62, 150, 'WhatsApp', '💬'], [148, 178, 'Excel', '📊'], [226, 150, 'Notebook', '📒'], [292, 186, 'Calendar', '📅']],
    ends: ['Client', 'Client', 'Client', 'Client'],
    ticks: ['Workout', 'Nutrition', 'Progress', 'Chat'],
    notes: [['Lost in the chat?', 350, 100, 'end'], ['Who went quiet?', 14, 262, 'start']],
    mess: '4 apps, 16 tangled links. Who trained?',
    clean: 'One space. All your clients in one place.',
  },
  trainee: {
    top: 'Trainee',
    apps: [[62, 150, 'YouTube', '▶️'], [150, 178, 'Calories', '🍎'], [232, 150, 'Notebook', '📒'], [296, 186, 'Gallery', '🖼']],
    ends: ['Workout', 'Nutrition', 'Progress', 'Coach'],
    ticks: ['Daily plan', 'Macros', 'Weight, photos', 'Chat'],
    notes: [['Which exercises for this muscle?', 350, 100, 'end'], ['How much did I eat?', 14, 262, 'start']],
    mess: '4 apps, everything in different places. Where was my plan?',
    clean: 'One space: workouts, food, progress and your coach.',
  },
}

const NS = 'http://www.w3.org/2000/svg'
// colours come from the theme (CSS variables), so they go into style, not into SVG attributes
const PAINT = new Set(['fill', 'stroke'])
function el(parent: Element, tag: string, attrs: Record<string, string | number>, text?: string) {
  const e = document.createElementNS(NS, tag)
  for (const k in attrs) {
    if (PAINT.has(k)) e.style.setProperty(k, String(attrs[k]))
    else if (k === 'style') e.style.cssText += `;${attrs[k]}`
    else e.setAttribute(k, String(attrs[k]))
  }
  if (text) e.textContent = text
  parent.appendChild(e)
  return e
}
const WHITE_LINE = 'rgb(255 255 255 / .3)'
function pill(parent: Element, x: number, y: number, label: string, o: { fill?: string; stroke?: string; color?: string; w?: number; fs?: number } = {}) {
  const fs = o.fs ?? 12
  const w = o.w ?? Math.max(64, [...label].length * fs * 0.62 + 18)
  const r = el(parent, 'rect', { x: x - w / 2, y: y - 17, width: w, height: 34, rx: 17, fill: o.fill ?? 'rgb(255 255 255 / .08)', stroke: o.stroke ?? 'rgb(255 255 255 / .18)', 'stroke-width': 1.5 })
  const tx = el(parent, 'text', { x, y: y + 5, 'text-anchor': 'middle', 'font-size': fs, 'font-weight': 800, fill: o.color ?? 'white' }, label)
  return [r, tx] as const
}

function reduceMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export default function LandingFlow() {
  const [who, setWho] = useState<Who>('coach')
  const [run, setRun] = useState(0) // bumps to replay
  const [visible, setVisible] = useState(() => !('IntersectionObserver' in window))
  const [caption, setCaption] = useState('')
  const auto = useRef(true)
  const box = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const glow = useRef<HTMLDivElement>(null)

  // start when the drawing scrolls into view
  useEffect(() => {
    const b = box.current
    if (!b || visible) return
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        setVisible(true)
        io.disconnect()
      }
    }, { threshold: 0.35 })
    io.observe(b)
    return () => io.disconnect()
  }, [visible])

  useEffect(() => {
    const s = svg.current
    const g0 = glow.current
    if (!s || !g0 || !visible) return
    const still = reduceMotion()
    const timers: number[] = []
    const later = (ms: number, f: () => void) => (still ? f() : timers.push(window.setTimeout(f, ms)))
    const fade = (e: Element, o: number) => ((e as SVGElement).style.opacity = String(o))
    const C = SET[who]
    s.replaceChildren()
    s.classList.toggle('lf-still', still)
    g0.style.opacity = '0'
    setCaption(t(C.mess))

    const defs = el(s, 'defs', {})
    const cp = el(defs, 'clipPath', { id: 'lfClip' })
    el(cp, 'rect', { x: PF[0] - 23, y: PF[1] - 23, width: 46, height: 46, rx: 12 })
    const Lmess = el(s, 'g', {})
    const Lclean = el(s, 'g', {})
    const Lpf = el(s, 'g', {})
    const Lapps = el(s, 'g', {})
    const Lnodes = el(s, 'g', {})

    // the tangle: one group per app, so each app takes its own lines away
    const appLines = C.apps.map(([x, y], i) => {
      const g = el(Lmess, 'g', { class: 'lf-fade' })
      el(g, 'path', { d: `M${TOP[0]},${TOP[1] + 16} C${TOP[0]},${TOP[1] + 70} ${x},${y - 70} ${x},${y - 17}`, fill: 'none', stroke: 'rgb(255 255 255 / .35)', 'stroke-width': 2.2, class: 'lf-draw', style: `animation-delay:${i * 80}ms` })
      CLIENTS.forEach(([cx, cy], j) => {
        const k = i * 4 + j
        const wob = ((k % 3) - 1) * 38
        el(g, 'path', { d: `M${x},${y + 17} C${x + wob},${y + 110} ${cx - wob},${cy - 120} ${cx},${cy - 17}`, fill: 'none', stroke: k % 5 === 0 ? 'color-mix(in srgb, var(--color-pri) 75%, transparent)' : WHITE_LINE, 'stroke-width': 1.8, class: 'lf-draw', style: `animation-delay:${300 + k * 45}ms` })
      })
      return g
    })

    // the PockFit ball, hidden at first
    const pf = el(Lpf, 'g', { class: 'lf-pop', style: 'opacity:0;transform:scale(0)' })
    const ring = el(pf, 'circle', { cx: PF[0], cy: PF[1], r: 34, fill: 'var(--color-hero)', stroke: 'var(--color-pri)', 'stroke-width': 2.5 })
    el(pf, 'image', { href: '/icon-192.png', x: PF[0] - 23, y: PF[1] - 23, width: 46, height: 46, 'clip-path': 'url(#lfClip)' })
    el(pf, 'text', { x: PF[0] - 44, y: PF[1] + 6, 'text-anchor': 'end', 'font-size': 15, 'font-weight': 900, fill: 'white' }, 'PockFit')

    const appG = C.apps.map(([x, y, name, ic]) => {
      const g = el(Lapps, 'g', { class: 'lf-app' })
      pill(g, x, y, `${ic} ${t(name)}`)
      return g
    })
    pill(Lnodes, TOP[0], TOP[1], t(C.top), { fill: 'var(--color-pri)', stroke: 'var(--color-pri)', color: 'var(--color-on-pri)', fs: 13 })
    const ends = CLIENTS.map(([x, y], i) => pill(Lnodes, x, y, t(C.ends[i]), { w: 78, fs: 11 }))
    const notes = el(Lnodes, 'g', { class: 'lf-fade' })
    C.notes.forEach(([n, x, y, a]) => el(notes, 'text', { x, y, 'text-anchor': a, 'font-size': 11, 'font-weight': 800, fill: 'var(--color-pri)', stroke: 'var(--color-hero)', 'stroke-width': 3, 'paint-order': 'stroke' }, t(n)))
    const ticks = el(Lnodes, 'g', { class: 'lf-fade', style: 'opacity:0' })
    C.ticks.forEach((n, i) => el(ticks, 'text', { x: CLIENTS[i][0], y: 385, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: 'var(--color-hero-mut)' }, `✓ ${t(n)}`))

    // 1) the ball appears
    later(2400, () => {
      fade(notes, 0)
      pf.style.opacity = '1'
      pf.style.transform = 'scale(1)'
      setCaption(t('Here comes PockFit…'))
    })
    // 2) the apps fly into it one by one
    C.apps.forEach(([x, y, name, ic], i) => {
      const T = 3400 + i * 1200
      const [ox, oy] = ORBIT[i]
      later(T, () => {
        fade(appLines[i], 0)
        appG[i].style.transform = `translate(${PF[0] + ox - x}px,${PF[1] + oy - y}px) scale(.2)`
        appG[i].style.opacity = '0'
        setCaption(`${ic} ${t(name)} → PockFit`)
      })
      later(T + 700, () => {
        const b = el(Lpf, 'g', { class: 'lf-pop', style: 'opacity:0;transform:scale(0)' })
        el(b, 'circle', { cx: PF[0] + ox, cy: PF[1] + oy, r: 10, fill: 'var(--color-card)' })
        el(b, 'text', { x: PF[0] + ox, y: PF[1] + oy + 4, 'text-anchor': 'middle', 'font-size': 10 }, ic)
        b.getBoundingClientRect()
        requestAnimationFrame(() => requestAnimationFrame(() => {
          b.style.opacity = '1'
          b.style.transform = 'scale(1)'
        }))
        ring.classList.remove('lf-pulse')
        ring.getBoundingClientRect()
        ring.classList.add('lf-pulse')
        const line = { fill: 'none', stroke: 'var(--color-pri)', 'stroke-width': 3, 'stroke-linecap': 'round', class: 'lf-draw' }
        if (i === 0) CLIENTS.forEach(([cx, cy], j) => el(Lclean, 'path', { ...line, d: `M${PF[0]},${PF[1] + 34} C${PF[0]},${PF[1] + 70} ${cx},${cy - 60} ${cx},${cy - 17}`, style: `animation-delay:${j * 90}ms` }))
        if (i === 1) el(Lclean, 'path', { ...line, d: `M${TOP[0]},${TOP[1] + 17} L${PF[0]},${PF[1] - 34}` })
      })
    })
    // 3) all clean
    const E = 3400 + 4 * 1200 + 300
    later(E, () => {
      g0.style.opacity = '1'
      fade(ticks, 1)
      setCaption(t(C.clean))
      ends.forEach(([r, tx]) => {
        r.style.fill = 'var(--color-card)'
        r.style.stroke = 'var(--color-card)'
        tx.style.fill = 'var(--color-ink)'
      })
    })
    // 4) after a pause the other side plays, until someone taps
    if (!still) later(E + 3500, () => auto.current && !document.hidden && setWho((w) => (w === 'coach' ? 'trainee' : 'coach')))
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [who, run, visible])

  const pick = (w: Who) => {
    auto.current = false
    setWho(w)
    setRun((n) => n + 1)
  }
  const tab = (on: boolean) => `h-10 border-b-[3px] ${on ? 'border-pri' : 'border-transparent text-mut'}`
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={t('Instead of chaos')} className="flex gap-4 text-[14px] font-extrabold">
          <button type="button" aria-pressed={who === 'coach'} onClick={() => pick('coach')} className={tab(who === 'coach')}>{t('Coach')}</button>
          <button type="button" aria-pressed={who === 'trainee'} onClick={() => pick('trainee')} className={tab(who === 'trainee')}>{t('Trainee')}</button>
        </div>
        <button type="button" onClick={() => { auto.current = false; setRun((n) => n + 1) }} className="h-10 rounded-full bg-field px-4 text-[13px] font-extrabold">↻ {t('Replay')}</button>
      </div>
      <div ref={box} className="relative overflow-hidden rounded-[20px] bg-hero p-2">
        <div ref={glow} aria-hidden="true" className="absolute inset-0 transition-opacity duration-700" style={{ opacity: 0, background: 'radial-gradient(240px 200px at 50% 62%, color-mix(in srgb, var(--color-pri) 28%, transparent), transparent 70%)' }} />
        <svg ref={svg} viewBox="0 0 360 400" role="img" aria-label={t('Apps fly into PockFit one by one, and the tangled lines become one clean line.')} className="relative mx-auto block w-full max-w-[460px]" />
      </div>
      <p aria-live="polite" className="min-h-[20px] text-center text-sm font-semibold text-mut">{caption}</p>
    </div>
  )
}
