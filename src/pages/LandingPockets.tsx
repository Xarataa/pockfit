import { useEffect, useRef, useState } from 'react'
import { lang, t } from '../lib/i18n'
import './landing-pockets.css'

// Landing top (Giorgi's idea, 2026-11-19; mock-up https://claude.ai/artifact/9x6Fr8RZKgtuVucd8z3nwA):
// a coach pocket and a trainee pocket on the sides, the app slide show in the middle. The object that belongs
// to the slide on screen pops out of its pocket and its line to the phone lights up; tapping an object opens
// its slide. Slides move on by themselves every 4.5 s (not with "reduce motion"; the first tap stops them for good).
// Slides are the same real app screens the landing always had (public/landing, /dev/landing).

type Item = 'phone' | 'clipboard' | 'calendar' | 'barbell' | 'notepad' | 'chart'
// [picture, title, line, the object that pops]
const SLIDES: [string, string, string, Item][] = [
  ['clients', 'See who needs you', 'Who trained, who went quiet, who hit a goal. No more guessing.', 'phone'],
  ['client', 'Everything about a client', 'Days trained, weight, the program and today’s workout. Mark a gym session done in one tap.', 'phone'],
  ['program', 'Programs in minutes', 'Build a program once, give it to many clients. Your own exercise videos.', 'clipboard'],
  ['calendar', 'Calendar and session packs', 'Sessions, packs that count themselves, missed sessions.', 'calendar'],
  ['inbox', 'Chat and reminders', 'One chat per client and automatic nudges, so nobody falls off.', 'phone'],
  ['today', "Today's workout", 'Set by set, exactly what your coach planned.', 'barbell'],
  ['food', 'Log food in seconds', 'Calories and macros, a Georgian food database, barcode scan.', 'notepad'],
  ['progress', 'See your progress', 'Weight, measurements, photos and goals.', 'chart'],
]
const POCKETS: { side: 'coach' | 'trainee'; items: Item[] }[] = [
  { side: 'coach', items: ['phone', 'clipboard', 'calendar'] },
  { side: 'trainee', items: ['barbell', 'notepad', 'chart'] },
]
// names for screen readers
const NAME: Record<Item, string> = {
  phone: 'Clients and chat', clipboard: 'Programs', calendar: 'Calendar', barbell: "Today's workout", notepad: 'Nutrition', chart: 'Progress',
}
const TILT: Record<Item, string> = { phone: '-4deg', clipboard: '3deg', calendar: '-2deg', barbell: '0deg', notepad: '3deg', chart: '-3deg' }

// The objects are drawings, so they use their materials' own shades (wood, metal, rubber, paper, an apple),
// like the card logos in CardLogos.tsx; app colours come from the Sunset palette. Fixed strings, no user text.
const ink = '#1E1633', pri = '#FF5A3C'
const OBJ: Record<Item, string> = {
  phone: `<defs>
      <linearGradient id="lpPhB" x1="0" x2="1"><stop offset="0" stop-color="#4A4360"/><stop offset=".08" stop-color="#2A2340"/><stop offset=".92" stop-color="#1A1428"/><stop offset="1" stop-color="#3B3450"/></linearGradient>
      <linearGradient id="lpPhG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <rect x="3" y="1" width="58" height="122" rx="13" fill="url(#lpPhB)"/>
    <rect x="6" y="4" width="52" height="116" rx="10" fill="#FFF6F1"/>
    <path d="M6 14a10 10 0 0 1 10-10h32a10 10 0 0 1 10 10v20H6z" fill="${ink}"/>
    <rect x="25" y="7" width="14" height="4" rx="2" fill="#000"/>
    <rect x="11" y="16" width="22" height="4" rx="2" fill="#fff"/><rect x="11" y="24" width="13" height="3" rx="1.5" fill="#CFC7E2"/>
    <rect x="42" y="16" width="11" height="6" rx="3" fill="${pri}"/>
    ${[0, 1, 2, 3, 4].map((i) => `<rect x="10" y="${40 + i * 15}" width="44" height="12" rx="3" fill="#fff"/><rect x="12" y="${42 + i * 15}" width="8" height="8" rx="2.5" fill="${['#ECE7FF', '#FFE3D9', '#DCF7EC', '#FFF0C7', '#ECE7FF'][i]}"/><rect x="23" y="${43 + i * 15}" width="${[18, 14, 20, 12, 16][i]}" height="2.5" rx="1.2" fill="${ink}"/><rect x="23" y="${47 + i * 15}" width="${[12, 16, 10, 14, 9][i]}" height="2" rx="1" fill="#D9C9C1"/>`).join('')}
    <rect x="24" y="115" width="16" height="2" rx="1" fill="${ink}" opacity=".5"/>
    <rect x="3" y="1" width="58" height="122" rx="13" fill="url(#lpPhG)"/>`,
  clipboard: `<defs>
      <linearGradient id="lpCbB" x1="0" x2="1"><stop offset="0" stop-color="#C99567"/><stop offset=".5" stop-color="#B07A4B"/><stop offset="1" stop-color="#9A663A"/></linearGradient>
      <linearGradient id="lpCbC" x1="0" x2="0" y2="1"><stop offset="0" stop-color="#F1F1F4"/><stop offset=".5" stop-color="#A9A9B5"/><stop offset="1" stop-color="#7C7C88"/></linearGradient></defs>
    <rect x="2" y="6" width="60" height="117" rx="6" fill="url(#lpCbB)"/>
    <rect x="7" y="16" width="50" height="102" rx="1.5" fill="#FFFDF8"/>
    <rect x="12" y="25" width="26" height="4" rx="1.5" fill="${ink}"/>
    ${[0, 1, 2, 3, 4].map((i) => `<rect x="12" y="${36 + i * 13}" width="${[18, 21, 15, 20, 17][i]}" height="2.6" rx="1.3" fill="#6B6280"/><text x="51" y="${39 + i * 13}" text-anchor="end" font-family="Onest,sans-serif" font-size="6.5" font-weight="800" fill="#5236D6">${['3×10', '3×8', '4×6', '3×12', '3×40'][i]}</text>`).join('')}
    <path d="M13 106l4 4 8-8" stroke="#12B886" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="18" y="1" width="28" height="15" rx="4" fill="url(#lpCbC)"/><rect x="26" y="4" width="12" height="4" rx="2" fill="#5E5E6A"/>`,
  calendar: `<defs><linearGradient id="lpCaR" x1="0" x2="1"><stop offset="0" stop-color="#E9E9EE"/><stop offset=".5" stop-color="#9C9CA8"/><stop offset="1" stop-color="#EDEDF2"/></linearGradient>
      <linearGradient id="lpCaP" x1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#F3ECE8"/></linearGradient></defs>
    <rect x="2" y="10" width="60" height="113" rx="7" fill="#C9BDB6"/>
    <rect x="2" y="8" width="60" height="111" rx="7" fill="url(#lpCaP)"/>
    <path d="M2 15a7 7 0 0 1 7-7h46a7 7 0 0 1 7 7v19H2z" fill="${pri}"/>
    <text x="32" y="74" text-anchor="middle" font-family="Onest,sans-serif" font-size="34" font-weight="900" fill="${ink}" letter-spacing="-1.5">20</text>
    ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle cx="${11 + i * 7}" cy="92" r="1.8" fill="${i === 3 ? pri : '#D9C9C1'}"/><circle cx="${11 + i * 7}" cy="101" r="1.8" fill="${i === 1 || i === 5 ? '#6C4DF6' : '#D9C9C1'}"/>`).join('')}
    ${[14, 26, 38, 50].map((x) => `<rect x="${x - 2}" y="1" width="4" height="13" rx="2" fill="url(#lpCaR)"/>`).join('')}`,
  barbell: `<defs>
      <linearGradient id="lpBbM" x1="0" x2="1"><stop offset="0" stop-color="#8E8E99"/><stop offset=".35" stop-color="#F4F4F7"/><stop offset=".6" stop-color="#B9B9C3"/><stop offset="1" stop-color="#6E6E78"/></linearGradient>
      <linearGradient id="lpBbP" x1="0" x2="1"><stop offset="0" stop-color="#3A3A42"/><stop offset=".4" stop-color="#1A1A1F"/><stop offset=".85" stop-color="#0E0E12"/><stop offset="1" stop-color="#2C2C33"/></linearGradient></defs>
    <rect x="29" y="0" width="6" height="124" rx="2" fill="url(#lpBbM)"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<path d="M29 ${50 + i * 3}h6" stroke="#6E6E78" stroke-width=".6"/>`).join('')}
    <rect x="3" y="12" width="58" height="13" rx="3" fill="url(#lpBbP)"/><rect x="8" y="26" width="48" height="10" rx="2.5" fill="url(#lpBbP)"/>
    <rect x="3" y="12" width="58" height="2" rx="1" fill="#fff" opacity=".12"/>
    <rect x="22" y="37" width="20" height="5" rx="1.5" fill="url(#lpBbM)"/>
    <rect x="22" y="82" width="20" height="5" rx="1.5" fill="url(#lpBbM)"/>
    <rect x="8" y="88" width="48" height="10" rx="2.5" fill="url(#lpBbP)"/><rect x="3" y="99" width="58" height="13" rx="3" fill="url(#lpBbP)"/>
    <rect x="3" y="99" width="58" height="2" rx="1" fill="#fff" opacity=".12"/>
    <rect x="9" y="15" width="14" height="2" rx="1" fill="${pri}"/><rect x="9" y="102" width="14" height="2" rx="1" fill="${pri}"/>`,
  notepad: `<defs><linearGradient id="lpNpP" x1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFDF5"/><stop offset="1" stop-color="#F6F0E2"/></linearGradient>
      <radialGradient id="lpNpA" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#FF8A70"/><stop offset=".6" stop-color="#E5412A"/><stop offset="1" stop-color="#B42318"/></radialGradient></defs>
    <rect x="3" y="7" width="58" height="116" rx="4" fill="#E6DFD0"/>
    <rect x="3" y="5" width="58" height="114" rx="4" fill="url(#lpNpP)"/>
    ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M5 ${26 + i * 12}h54" stroke="#BFD3EE" stroke-width=".9"/>`).join('')}
    <path d="M14 7v112" stroke="#F2A8A0" stroke-width="1"/>
    ${[10, 19, 28, 37, 46, 55].map((x) => `<rect x="${x}" y="0" width="3" height="11" rx="1.5" fill="#8C8C98"/>`).join('')}
    <path d="M18 23q3-4 6 0t6 0 6 0 6-1" stroke="#3C3552" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M18 35q3-4 6 0t6 0 6 0" stroke="#3C3552" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M18 47q3-4 6 0t6 0" stroke="#3C3552" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <text x="54" y="48" text-anchor="end" font-family="Onest,sans-serif" font-size="7" font-weight="800" fill="#C2361C">450</text>
    <path d="M18 59q3-4 6 0t6 0 6 0" stroke="#3C3552" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M17 66h38" stroke="#3C3552" stroke-width="1"/>
    <text x="54" y="76" text-anchor="end" font-family="Onest,sans-serif" font-size="8" font-weight="900" fill="${ink}">1450</text>
    <circle cx="42" cy="101" r="11" fill="url(#lpNpA)"/><path d="M42 90q1-5 5-6" stroke="#5B3A1E" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M44 89q6-4 9 1q-6 3-9-1z" fill="#3FA34D"/><ellipse cx="38" cy="97" rx="3" ry="2" fill="#fff" opacity=".35"/>`,
  chart: `<defs><linearGradient id="lpChP" x1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#F1EBE7"/></linearGradient>
      <linearGradient id="lpChF" x1="0" x2="0" y2="1"><stop offset="0" stop-color="${pri}" stop-opacity=".35"/><stop offset="1" stop-color="${pri}" stop-opacity="0"/></linearGradient>
      <linearGradient id="lpChC" x1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A3A42"/><stop offset="1" stop-color="#121216"/></linearGradient></defs>
    <path d="M4 8h56v115H4z" fill="#D8CEC8"/>
    <path d="M4 6h56v112l-8 4H4z" fill="url(#lpChP)"/><path d="M52 118l8-4v4z" fill="#E4DAD4"/>
    ${[0, 1, 2, 3, 4].map((i) => `<path d="M10 ${40 + i * 14}h44" stroke="#EFE6E1" stroke-width="1"/>`).join('')}
    <path d="M10 98V36M10 98h44" stroke="#B9AEA8" stroke-width="1.2"/>
    <path d="M12 46 L20 52 L28 50 L35 63 L42 70 L48 79 L53 84 L53 96 L12 96 Z" fill="url(#lpChF)"/>
    <path d="M12 46 L20 52 L28 50 L35 63 L42 70 L48 79 L53 84" stroke="${pri}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="53" cy="84" r="3" fill="${pri}" stroke="#fff" stroke-width="1.4"/>
    <text x="12" y="28" font-family="Onest,sans-serif" font-size="9" font-weight="900" fill="${ink}">78.4</text><text x="36" y="28" font-family="Onest,sans-serif" font-size="6" font-weight="800" fill="#0B7A55">−3.6</text>
    <path d="M22 0h20l-2 12H24z" fill="url(#lpChC)"/><path d="M26 0v-4h12v4" stroke="#9C9CA8" stroke-width="2" fill="none"/>`,
}

// a pocket front: canvas/denim with twill, double stitching, copper rivets and a hem
function pocketSvg(side: 'coach' | 'trainee') {
  const coach = side === 'coach'
  const base = coach ? ['#4A3F66', '#2E2545'] : ['#FF7458', '#E8452A']
  const stitch = coach ? '#FF8A70' : ink
  const shape = 'M0 8 Q110 24 220 8 V128 Q220 160 188 165 L110 170 L32 165 Q0 160 0 128 Z'
  return `<svg viewBox="0 0 220 170" preserveAspectRatio="none" aria-hidden="true"><defs>
    <linearGradient id="lpG${side}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${base[0]}"/><stop offset="1" stop-color="${base[1]}"/></linearGradient>
    <pattern id="lpT${side}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0v5" stroke="#fff" stroke-opacity="${coach ? 0.06 : 0.08}" stroke-width="1.6"/></pattern>
    <linearGradient id="lpS${side}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".18" stop-color="#000" stop-opacity="0"/></linearGradient>
    <radialGradient id="lpR${side}" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#F6C08F"/><stop offset=".55" stop-color="#C4793F"/><stop offset="1" stop-color="#7E4520"/></radialGradient></defs>
    <path d="${shape}" fill="url(#lpG${side})"/><path d="${shape}" fill="url(#lpT${side})"/>
    <path d="M0 8 Q110 24 220 8 V28 Q110 44 0 28 Z" fill="#000" opacity=".14"/>
    <path d="${shape}" fill="url(#lpS${side})"/>
    <path d="M6 22 Q110 38 214 22" fill="none" stroke="${stitch}" stroke-width="1.6" stroke-dasharray="5 4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <path d="M12 38 Q110 52 208 38 V124 Q208 150 182 154 L110 159 L38 154 Q12 150 12 124 Z" fill="none" stroke="${stitch}" stroke-width="1.8" stroke-dasharray="6 5" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <path d="M18 42 Q110 56 202 42 V122 Q202 144 179 148 L110 153 L41 148 Q18 144 18 122 Z" fill="none" stroke="${stitch}" stroke-opacity=".7" stroke-width="1.4" stroke-dasharray="6 5" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <ellipse cx="12" cy="18" rx="5" ry="4" fill="url(#lpR${side})"/><ellipse cx="208" cy="18" rx="5" ry="4" fill="url(#lpR${side})"/></svg>`
}

function reduceMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export default function PocketBoard() {
  const [at, setAt] = useState(0)
  const [wires, setWires] = useState('')
  const [drawing, setDrawing] = useState(true)
  const pausedUntil = useRef(0)
  const board = useRef<HTMLDivElement>(null)
  const shot = useRef<HTMLImageElement>(null)
  const cur = SLIDES[at]
  const curItem = cur[3]
  const coachSlide = POCKETS[0].items.includes(curItem)

  // move on by itself
  useEffect(() => {
    if (reduceMotion()) return
    const id = window.setInterval(() => {
      if (Date.now() > pausedUntil.current && !document.hidden) setAt((a) => (a + 1) % SLIDES.length)
    }, 4500)
    return () => window.clearInterval(id)
  }, [])

  // the lines: from the resting top of each object to the phone's side, measured on the page so they fit every screen
  useEffect(() => {
    const B = board.current
    const P = shot.current
    if (!B || !P) return
    const draw = () => {
      const b = B.getBoundingClientRect()
      const p = P.getBoundingClientRect()
      if (!p.width) return
      let out = ''
      B.querySelectorAll<HTMLButtonElement>('[data-item]').forEach((el, i) => {
        const row = el.parentElement!.getBoundingClientRect()
        const coach = el.dataset.side === 'coach'
        const n = Number(el.dataset.n)
        const x1 = row.left + el.offsetLeft + el.offsetWidth / 2 - b.left
        const y1 = row.bottom - el.offsetHeight - b.top + 8
        const x2 = (coach ? p.left : p.right) - b.left
        const y2 = p.top - b.top + p.height * (0.3 + n * 0.14)
        const c = Math.max(24, Math.abs(x2 - x1) * 0.6)
        const d = `M${x1},${y1} C${x1},${y1 - c * 0.8} ${x2 + (coach ? -c : c)},${y2} ${x2},${y2}`
        out += `<path class="base" data-k="${el.dataset.item}" d="${d}" style="animation-delay:${i * 90}ms"/><path class="flow" data-k="${el.dataset.item}" d="${d}"/><circle data-k="${el.dataset.item}" cx="${x2}" cy="${y2}" r="3.5"/>`
      })
      setWires(out)
    }
    const ro = new ResizeObserver(draw)
    ro.observe(B)
    ro.observe(P)
    draw()
    const done = window.setTimeout(() => setDrawing(false), 1800)
    return () => {
      ro.disconnect()
      window.clearTimeout(done)
    }
  }, [])

  // light up the lines that belong to the slide on screen (the drawn SVG is plain markup, so mark it here)
  const svgRef = useRef<SVGSVGElement>(null)
  useEffect(() => {
    svgRef.current?.querySelectorAll<SVGElement>('[data-k]').forEach((el) => el.classList.toggle('on', el.dataset.k === curItem))
  }, [curItem, wires])

  const go = (i: number) => {
    pausedUntil.current = Infinity // a tap stops the auto play for good (Giorgi, 2026-11-20)
    setAt((i + SLIDES.length) % SLIDES.length)
  }
  const pickItem = (k: Item) => go(SLIDES.findIndex((s) => s[3] === k))
  // swipe the phone picture
  const startX = useRef<number | null>(null)

  return (
    <div ref={board} role="group" aria-roledescription="carousel" aria-label="PockFit" className="lp-board relative min-w-0 overflow-hidden rounded-[24px] border border-white/10 px-3 pb-5 pt-9 md:px-8 md:pt-10">
      <svg ref={svgRef} className={`lp-wires pointer-events-none absolute inset-0 h-full w-full ${drawing ? 'lp-draw' : ''}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: wires }} />
      {/* phone: the app screen big on top, the two pockets side by side under it; computer: pocket · screen · pocket */}
      <div className="relative flex flex-wrap items-end justify-around gap-x-2 gap-y-7 md:flex-nowrap md:justify-center md:gap-12">
        {POCKETS.map(({ side, items }, pi) => {
          const pocket = (
            <div key={side} className="flex flex-col items-center gap-2">
              <div className="lp-pocket">
                <div className="lp-items">
                  {items.map((k, n) => (
                    <button
                      key={k}
                      type="button"
                      data-item={k}
                      data-side={side}
                      data-n={n}
                      aria-label={t(NAME[k])}
                      aria-pressed={k === curItem}
                      onClick={() => pickItem(k)}
                      className={`lp-item ${k === curItem ? 'on' : ''}`}
                      style={{ left: `calc(${n} * (var(--pw) - var(--iw)) / 2)`, ['--tilt' as string]: TILT[k] }}
                    >
                      <svg viewBox="0 0 64 124" aria-hidden="true" dangerouslySetInnerHTML={{ __html: OBJ[k] }} />
                    </button>
                  ))}
                </div>
                <span className="lp-front" dangerouslySetInnerHTML={{ __html: pocketSvg(side) }} />
              </div>
              <b className="w-[84px] text-center text-[12px] leading-tight text-white md:hidden">{t(side === 'coach' ? 'Coach' : 'Trainee')}</b>
              <b className="hidden text-center text-[15px] leading-tight text-white md:block">{t(side === 'coach' ? 'For coaches' : 'For trainees')}</b>
              {/* the old coach / trainee sections' lines, kept under each pocket on a computer */}
              <span className="hidden max-w-[172px] text-center text-[12px] leading-snug text-hero-mut md:block">
                {t(side === 'coach' ? 'Everything you do for a client, in one place.' : 'Free. With a coach or on your own.')}
              </span>
            </div>
          )
          // the phone stands between the two pockets
          return pi === 0 ? pocket : [
            <div key="phone" className="order-first flex min-w-0 basis-full flex-col items-center self-start md:order-none md:max-w-[230px] md:flex-none md:basis-auto">
              <img
                ref={shot}
                src={`/landing/${cur[0]}-${lang}.png`}
                alt={t(cur[1])}
                width={244}
                height={450}
                decoding="async"
                onPointerDown={(e) => (startX.current = e.clientX)}
                onPointerUp={(e) => {
                  if (startX.current == null) return
                  const dx = e.clientX - startX.current
                  startX.current = null
                  if (Math.abs(dx) > 40) go(at + (dx < 0 ? 1 : -1))
                }}
                className="relative z-[1] aspect-[488/900] h-auto w-full max-w-[220px] rounded-[26px] border-4 border-[#0f0b1c] bg-card object-cover object-top shadow-[0_24px_50px_-16px_rgb(0_0_0/0.7)] ring-1 ring-white/15 md:max-w-[230px] md:rounded-[30px] md:border-[6px]"
              />
            </div>,
            pocket,
          ]
        })}
      </div>
      <div aria-live="polite" className="relative mx-auto mt-6 max-w-md rounded-[16px] border border-white/10 bg-white/6 px-4 py-3 text-center text-white backdrop-blur-sm">
        <p className="text-[12px] font-bold text-pri">{t(coachSlide ? 'For coaches' : 'For trainees')}</p>
        <b className="mt-0.5 block text-[19px] font-extrabold md:text-[22px]">{t(cur[1])}</b>
        <p className="mt-1 min-h-[40px] text-sm leading-snug text-hero-mut">{t(cur[2])}</p>
      </div>
      <div className="relative mt-2 flex items-center justify-center gap-0.5">
        {SLIDES.map((s, i) => (
          <button key={s[0]} type="button" aria-label={t('Slide {n}', { n: i + 1 })} aria-current={i === at} onClick={() => go(i)} className="flex h-6 w-6 items-center justify-center">
            <span className={`block rounded-full ${i === at ? 'h-2 w-2 bg-pri' : 'h-1.5 w-1.5 bg-white/30'}`} />
          </button>
        ))}
      </div>
    </div>
  )
}
