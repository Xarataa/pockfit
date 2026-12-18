import { type ReactNode, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { keyFor, PARTS } from './lib/measure'
import { pillOff, pillOn } from './styles'
import { lang, loc, setLang, t } from './lib/i18n'
import { useRussianOption } from './lib/features'
import { getTheme, setTheme, THEMES, type ThemeId } from './lib/theme'
import { fmtDate } from './lib/date'

// Small shared building blocks for the Sunset Pulse look

const paths: Record<string, ReactNode> = {
  // where an exercise is done (lib/place.ts): free weights, gym machine, at home
  dumbbell: <path d="M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" />,
  machine: (
    <>
      <rect x="4" y="3" width="9" height="18" rx="1.5" />
      <path d="M4 12h9M4 15h9M4 18h9M17 3v9M15 12h4" />
    </>
  ),
  home: (
    <>
      <path d="M3 11 12 4l9 7" />
      <path d="M5 10v10h14V10" />
      <path d="M10 20v-6h4v6" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  clipboard: (
    <>
      <rect x="8" y="2" width="8" height="4" rx="1" />
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  message: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  leaf: (
    <>
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </>
  ),
  trend: (
    <>
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <polyline points="16 7 22 7 22 13" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  back: <path d="m15 18-6-6 6-6" />,
  next: <path d="m9 18 6-6-6-6" />,
  down: <path d="m6 9 6 6 6-6" />,
  up: <path d="m18 15-6-6-6 6" />,
  check: <path d="M20 6 9 17l-5-5" />,
  search: (
    <>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </>
  ),
  send: (
    <>
      <path d="m22 2-7 20-4-9-9-4Z" />
      <path d="M22 2 11 13" />
    </>
  ),
  x: <path d="M18 6 6 18M6 6l12 12" />,
  barcode: <path d="M4 6v12M7 6v12M10.5 6v12M14 6v12M17 6v12M20 6v12" />,
  pencil: <path d="M4 20h4L19 9l-4-4L4 16z" />,
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.4 3.3M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M2 2l20 20" />
    </>
  ),
  bolt: <path d="M13 2 3 14h9l-1 8 10-12h-9z" />,
  link: (
    <>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </>
  ),
  pen: (
    <>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </>
  ),
  pause: <path d="M10 5v14M14 5v14" />,
  // rest day (123)
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  leave: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </>
  ),
  trash: <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />,
  camera: (
    <>
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
      <circle cx="12" cy="13" r="3" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </>
  ),
  // the iPhone Share button (box with an arrow up), for "Add to Home Screen"
  share: (
    <>
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M6 11H5v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9h-1" />
    </>
  ),
}

export function Icon({ name, className = 'h-5 w-5', strokeWidth = 2 }: { name: string; className?: string; strokeWidth?: number }) {
  if (name === 'play') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <polygon points="7 4 20 12 7 20 7 4" />
      </svg>
    )
  }
  if (name === 'dots') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <circle cx="5" cy="12" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="19" cy="12" r="2" />
      </svg>
    )
  }
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  )
}

const tones = [
  'bg-pri-soft text-pri-ink',
  'bg-sec-soft text-sec-ink',
  'bg-ok-soft text-ok-ink',
  'bg-warn-soft text-warn-ink',
]

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  // capitals only for Latin letters: Georgian has no capitals in everyday writing
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).replace(/[a-z]/g, (c) => c.toUpperCase())
}

// same name always gets the same colour; shows the photo instead when there is one
export function Avatar({ name, size = 40, dark = false, src }: { name: string; size?: number; dark?: boolean; src?: string | null }) {
  if (src) {
    return (
      <img
        src={src}
        alt=""
        className="flex-none border border-line bg-field object-cover"
        style={{ width: size, height: size, borderRadius: Math.round(size * 0.32) }}
      />
    )
  }
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const tone = dark ? 'bg-hero text-white' : tones[h % tones.length]
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center font-bold ${tone}`}
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.32), fontSize: Math.round(size * 0.36) }}
    >
      {initials(name)}
    </span>
  )
}

const chipTones = {
  ok: 'bg-ok-soft text-ok-ink',
  warn: 'bg-warn-soft text-warn-ink',
  neutral: 'bg-field text-mut',
  pri: 'bg-pri-soft text-pri-ink',
  sec: 'bg-sec-soft text-sec-ink',
  danger: 'bg-pri-soft text-danger',
}

export function Chip({ tone = 'neutral', children }: { tone?: keyof typeof chipTones; children: ReactNode }) {
  return <span className={`sk-chip whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-extrabold ${chipTones[tone]}`}>{children}</span>
}

// redesign 3 (V3) screen frame: a dark top part (hero colour of the palette) with the title, big numbers and
// main buttons, then the content on a light sheet with rounded top corners. Fills the page edge to edge.
export function Screen({ top, children }: { top: ReactNode; children: ReactNode }) {
  return (
    <div className="sk-screen -mx-4 -mb-6 -mt-5 flex flex-1 flex-col bg-hero">
      <header className="sk-top px-5 pb-5 pt-4 text-white">{top}</header>
      <div className="sk-sheet flex flex-1 flex-col gap-3 rounded-t-[20px] bg-page px-4 pb-6 pt-4">{children}</div>
    </div>
  )
}

// start screens (log in, sign up, invite, new password, waiting, blocked): dark top with the title, light sheet below
export function AuthScreen({ top, children }: { top: ReactNode; children: ReactNode }) {
  return (
    <div className="sk-screen mx-auto flex min-h-dvh max-w-md flex-col bg-hero">
      <header className="sk-top px-6 pb-7 pt-8 text-white">{top}</header>
      <div className="sk-sheet flex flex-1 flex-col rounded-t-[24px] bg-page px-5 pb-8 pt-6">{children}</div>
    </div>
  )
}

// top row of the dark top part on screens opened from another screen: back arrow left, optional buttons right
export function TopBack({ to, title, right }: { to: string; title?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex h-12 items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-3">
        <Link to={to} aria-label={t('Back')} className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] bg-white/10 text-white">
          <Icon name="back" className="h-5 w-5" />
        </Link>
        {title && <h1 className="big truncate text-[19px]">{title}</h1>}
      </div>
      {right}
    </div>
  )
}

// a form that slides up from the bottom over a darkened screen (add client, new session, add food...).
// Tap the dark part, the X or Escape to close.
export function BottomSheet({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  // iPhone keyboard (Giorgi, 2026-11-22: typing "milk" pushed the search box out of view): while the
  // keyboard is open, the sheet sits exactly in the part of the screen above it and scrolls inside.
  const [kb, setKb] = useState<{ top: number; h: number } | null>(null)
  useEffect(() => {
    const v = window.visualViewport
    if (!v) return
    const fit = () => {
      const open = document.documentElement.clientHeight - v.height > 120
      setKb(open ? { top: v.offsetTop, h: v.height } : null)
    }
    fit()
    v.addEventListener('resize', fit)
    v.addEventListener('scroll', fit)
    return () => {
      v.removeEventListener('resize', fit)
      v.removeEventListener('scroll', fit)
    }
  }, [])
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center" style={kb ? { top: kb.top, height: kb.h, bottom: 'auto' } : undefined}>
      <button type="button" aria-label={t('Close')} tabIndex={-1} onClick={onClose} className="sheet-fade absolute inset-0 cursor-default bg-hero/55" />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="sheet-in relative max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] bg-card px-5 pt-2.5"
        style={{ paddingBottom: kb ? '16px' : 'max(28px, env(safe-area-inset-bottom))', ...(kb ? { maxHeight: kb.h - 8 } : {}) }}
      >
        <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-line2" />
        <div className="mb-4 mt-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="big text-[22px]">{title}</h2>
            {sub && <p className="mt-1 text-sm text-mut">{sub}</p>}
          </div>
          <button type="button" aria-label={t('Close')} onClick={onClose} className="-mr-1 flex h-11 w-11 flex-none items-center justify-center rounded-full bg-field text-ink">
            <Icon name="x" className="h-[18px] w-[18px]" />
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}

// numbers on the dark top part that are also the filter buttons (Clients); the open one is underlined
export function TopTabs<T extends string>({ items, value, onChange, label }: {
  items: { value: T; count?: number; label: string; accent?: boolean }[]
  value: T
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="group" aria-label={label} className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((it) => {
        const on = it.value === value
        return (
          <button
            key={it.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(it.value)}
            className={`pb-3.5 text-left ${on ? 'text-white shadow-[inset_0_-3px_0_var(--color-pri)]' : 'text-hero-mut shadow-[inset_0_-1px_0_rgb(255_255_255_/_0.14)]'}`}
          >
            {it.count != null && <span className={`big block text-[26px] ${it.accent ? 'text-pri' : 'text-white'}`}>{it.count}</span>}
            <span className={`mt-1.5 block text-[13px] ${on ? 'font-bold' : 'font-medium'}`}>{it.label}</span>
          </button>
        )
      })}
    </div>
  )
}

// big title on the dark top part of a tab screen, with an optional line under it and buttons on the right
export function TopTitle({ children, sub, right }: { children: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-2 flex min-h-12 items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="big text-[32px]">{children}</h1>
        {sub && <p className="mt-1.5 text-sm text-hero-mut">{sub}</p>}
      </div>
      {right && <div className="flex flex-none items-center gap-2">{right}</div>}
    </div>
  )
}

// big title with an optional action on the right (tab screens)
export function PageTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h1 className="big text-[34px]">{children}</h1>
      {right && <div className="flex items-center gap-2">{right}</div>}
    </div>
  )
}

// back arrow + title (screens opened from another screen)
export function BackHeader({ to, title, right }: { to: string; title?: string; right?: ReactNode }) {
  return (
    <div className="-ml-2 flex items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <Link to={to} aria-label={t('Back')} className="flex h-11 w-11 items-center justify-center rounded-full">
          <Icon name="back" className="h-6 w-6" />
        </Link>
        {title && <h1 className="big text-[22px]">{title}</h1>}
      </div>
      {right}
    </div>
  )
}

export function RoundButton({ label, onClick, icon = 'plus' }: { label: string; onClick: () => void; icon?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-pri text-on-pri"
    >
      <Icon name={icon} className="h-5 w-5" strokeWidth={2.5} />
    </button>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="sk-seg grid gap-1 rounded-[14px] bg-field p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-10 min-h-0 rounded-[11px] text-sm font-bold transition-[background-color,color,box-shadow] duration-150 ease-out ${value === o.value ? 'bg-card text-ink shadow-sm' : 'text-mut'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// Programs and Exercise library share one place in the Programs tab
export function LibraryTabs({ active }: { active: 'programs' | 'exercises' }) {
  // sits on the dark top part: the open one is underlined in the main colour
  const tab = (on: boolean) =>
    `flex h-12 items-center text-[15px] ${on ? 'font-bold text-white shadow-[inset_0_-3px_0_var(--color-pri)]' : 'font-medium text-hero-mut shadow-[inset_0_-1px_0_rgb(255_255_255_/_0.14)]'}`
  return (
    <nav aria-label={t('Programs section')} className="grid grid-cols-2">
      <Link to="/coach/programs" aria-current={active === 'programs' ? 'page' : undefined} className={tab(active === 'programs')}>{t('Programs')}</Link>
      <Link to="/coach/exercises" aria-current={active === 'exercises' ? 'page' : undefined} className={tab(active === 'exercises')}>{t('Exercise library')}</Link>
    </nav>
  )
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="flex h-11 w-12 flex-none items-center"
    >
      {/* the track sits inside a 44 px tap area (buttons are at least 44 px tall, which stretched the old track) */}
      <span className={`relative h-7 w-12 rounded-full transition-colors ${on ? 'bg-pri' : 'bg-line2'}`}>
        {/* the knob slides with transform (smooth on phones; moving `left` made the browser redo the layout) */}
        <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-card shadow transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${on ? 'translate-x-5' : 'translate-x-0'}`} />
      </span>
    </button>
  )
}

// a tick box with its text; the text can hold links (Sign up: age and terms, Log in: "Remember me")
export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm leading-snug text-mut">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 flex-none accent-pri" />
      <span>{children}</span>
    </label>
  )
}

// part (0 to 1): how much is done so far; the ring fills green around the circle until it is all done
export function CheckCircle({ done, size = 32, part = 0 }: { done: boolean; size?: number; part?: number }) {
  if (!done && part > 0) {
    const r = (size - 3) / 2
    const len = 2 * Math.PI * r
    return (
      <svg aria-hidden="true" width={size} height={size} className="flex-none -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={3} className="stroke-line2" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={3} strokeLinecap="round" className="stroke-ok" strokeDasharray={len} strokeDashoffset={len * (1 - Math.min(part, 1))} />
      </svg>
    )
  }
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center rounded-full ${done ? 'bg-ok text-white' : 'border-2 border-line2'}`}
      style={{ width: size, height: size }}
    >
      {done && <Icon name="check" className="h-4 w-4" strokeWidth={3} />}
    </span>
  )
}

// onDark: inside the dark panel (light track; the ink fill becomes light too)
export function Bar({ pct, tone = 'sec', thick = false, onDark = false }: { pct: number; tone?: 'sec' | 'pri' | 'ink' | 'ok' | 'danger'; thick?: boolean; onDark?: boolean }) {
  const fill = { sec: 'bg-sec', pri: 'bg-pri', ink: onDark ? 'bg-hero-mut' : 'bg-ink', ok: 'bg-ok', danger: 'bg-danger' }[tone]
  return (
    <div className={`sk-bar ${thick ? 'h-2.5' : 'h-2'} overflow-hidden rounded-full ${onDark ? 'bg-white/15' : 'bg-field'}`}>
      <div className={`h-full rounded-full ${fill}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  )
}

// weight line chart: points spaced by real time, filled area, highlighted last point
// goalKg: the coach's target weight, drawn as a dashed line. dark: drawn inside the dark panel
export function WeightChart({ points, goalKg, dark = false }: { points: { t: number; kg: number }[]; goalKg?: number | null; dark?: boolean }) {
  if (points.length < 2) return <p className={`text-sm ${dark ? 'text-hero-mut' : 'text-mut'}`}>{t('Log 2 or more weights to see the line.')}</p>
  const W = 320, H = 110, P = 10
  const all = goalKg ? [...points.map((p) => p.kg), Number(goalKg)] : points.map((p) => p.kg)
  const min = Math.min(...all), max = Math.max(...all)
  const span = max - min || 1
  const t0 = points[0].t, t1 = points[points.length - 1].t
  const x = (p: { t: number }, i: number) => P + (t1 > t0 ? (p.t - t0) / (t1 - t0) : i / (points.length - 1)) * (W - P * 2)
  const y = (kg: number) => H - P - ((kg - min) / span) * (H - P * 2)
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p, i)},${y(p.kg)}`).join(' ')
  const lastX = x(points[points.length - 1], points.length - 1)
  const area = `${line} L${lastX},${H} L${x(points[0], 0)},${H} Z`
  const last = points[points.length - 1]
  const fmt = (t: number) => fmtDate(new Date(t), { month: 'short', day: 'numeric' })
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Weight from ${points[0].kg} to ${last.kg} kg`}>
        <path d={`M0,${H * 0.25} H${W} M0,${H * 0.55} H${W} M0,${H * 0.85} H${W}`} stroke={dark ? 'rgb(255 255 255 / 0.12)' : 'var(--color-line)'} strokeWidth="1" />
        {!dark && <path d={area} fill="var(--color-sec-soft)" />}
        <path d={line} fill="none" stroke={dark ? 'var(--color-pri)' : 'var(--color-sec)'} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={lastX} cy={y(last.kg)} r="5.5" fill={dark ? 'var(--color-hero)' : 'var(--color-card)'} stroke={dark ? 'var(--color-pri)' : 'var(--color-sec)'} strokeWidth="3" />
        {goalKg ? (
          <g>
            <path d={`M0,${y(Number(goalKg))} H${W}`} stroke="var(--color-ok)" strokeWidth="2" strokeDasharray="6 5" />
            <text x={W - 4} y={y(Number(goalKg)) - 5} textAnchor="end" fontSize="11" fontWeight="800" fill={dark ? 'var(--color-ok)' : 'var(--color-ok-ink)'}>{t('Target {kg} kg', { kg: Number(goalKg) })}</text>
          </g>
        ) : null}
      </svg>
      <div className={`mt-1 flex justify-between text-xs ${dark ? 'text-hero-mut' : 'text-mut'}`}>
        <span>{fmt(t0)}</span>
        {fmt(t1) !== fmt(t0) && <span>{fmt(t1)}</span>}
      </div>
    </div>
  )
}

type ChatMsg = { id: string; sender_id: string; body: string }

// message bubbles: mine on the right in dark, theirs on the left in white
export function ChatThread({ msgs, uid, intro }: { msgs: ChatMsg[]; uid: string | null; intro?: ReactNode }) {
  // open at the newest message (Giorgi: chats started at the top), and follow new ones as they come
  const lastId = msgs.length ? msgs[msgs.length - 1].id : ''
  useEffect(() => {
    if (!lastId) return
    const id = requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight }))
    return () => cancelAnimationFrame(id)
  }, [lastId])
  return (
    <div className="flex flex-1 flex-col gap-2">
      {intro}
      {msgs.length === 0 && <p className="py-8 text-center text-sm text-mut">{t('No messages yet. Say hi!')}</p>}
      {msgs.map((m) => {
        const mine = m.sender_id === uid
        return (
          <div
            key={m.id}
            className={`max-w-[82%] whitespace-pre-wrap break-words rounded-[18px] px-3.5 py-2.5 text-[15px] ${
              mine ? 'self-end rounded-br-[6px] bg-hero text-white' : 'self-start rounded-bl-[6px] bg-card'
            }`}
          >
            {m.body}
          </div>
        )
      })}
    </div>
  )
}

export function ChatComposer({ text, setText, onSend }: { text: string; setText: (v: string) => void; onSend: (e: React.FormEvent) => void }) {
  return (
    <form onSubmit={onSend} className="sticky bottom-[84px] flex items-center gap-2 rounded-full border-[1.5px] border-line bg-card p-1.5 pl-4">
      <label htmlFor="chat-input" className="sr-only">{t('Message')}</label>
      <input
        id="chat-input"
        className="h-11 min-w-0 flex-1 bg-transparent placeholder:text-mut focus:outline-none"
        placeholder={t('Message')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={2000}
      />
      <button aria-label={t('Send')} className="flex h-11 min-h-0 w-11 flex-none items-center justify-center rounded-full bg-pri text-on-pri">
        <Icon name="send" className="h-[18px] w-[18px]" />
      </button>
    </form>
  )
}

// while a screen loads: a 20 kg plate turns slowly while a coral line runs around it (option B, Giorgi
// 2026-11-19); the words stay for screen readers. A real message (an error, "No workouts yet") still shows as text.
// exercise picture in lists (A2, Giorgi 2026-11-19): where it's done (colour + icon), and a small coral
// play badge on the corner when the exercise has a video. No place set: a plain soft square.
const THUMB: Record<string, [string, string]> = { free: ['bg-pri-soft text-pri-ink', 'dumbbell'], machine: ['bg-sec-soft text-sec-ink', 'machine'], home: ['bg-ok-soft text-ok-ink', 'home'] }
export function ExThumb({ place, video, small }: { place?: string | null; video?: boolean; small?: boolean }) {
  const look = place ? THUMB[place] : undefined
  return (
    <span className={`relative flex flex-none items-center justify-center ${small ? 'h-10 w-10 rounded-[12px]' : 'h-12 w-12 rounded-[13px]'} ${look ? look[0] : 'bg-field text-mut'}`}>
      {look && <Icon name={look[1]} className="h-6 w-6" />}
      {video && (
        <span role="img" aria-label={t('Video')} className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-pri text-white">
          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
        </span>
      )}
    </span>
  )
}

export function PlateLoader({ className = '' }: { className?: string }) {
  return (
    <div role="status" className={`flex justify-center py-2 ${className}`}>
      <span className="sr-only">{t('Loading…')}</span>
      <svg aria-hidden="true" viewBox="0 0 80 80" className="h-14 w-14">
        <g className="plate-spin">
          <circle cx="40" cy="40" r="31" className="fill-ink" />
          <circle cx="40" cy="40" r="22" fill="none" strokeWidth="1.5" className="stroke-mut" />
          {[0, 120, 240].map((r) => (
            <rect key={r} x="37" y="14" width="6" height="11" rx="3" className="fill-page" transform={`rotate(${r} 40 40)`} />
          ))}
          <circle cx="40" cy="40" r="6" className="fill-page" />
        </g>
        <circle cx="40" cy="40" r="37" fill="none" strokeWidth="4" strokeLinecap="round" strokeDasharray="58 175" className="plate-arc stroke-pri" />
      </svg>
    </div>
  )
}

export function Loading({ text }: { text?: string }) {
  if (!text || text === t('Loading…'))
    return (
      <div className="rounded-[18px] border border-line bg-card p-6">
        <PlateLoader />
      </div>
    )
  return <p className="rounded-[18px] border border-line bg-card p-6 text-center text-sm text-mut">{text}</p>
}

// choose which body measurements to track: ready-made parts plus your own names
export function MeasurePicker({ value, onSave, onCancel }: { value: string[]; onSave: (list: string[]) => Promise<string | null>; onCancel: () => void }) {
  const [list, setList] = useState<string[]>(value)
  const [custom, setCustom] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const known = new Set(PARTS.map((p) => p.key))
  const toggle = (k: string) => setList((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]))
  const addCustom = () => {
    const k = keyFor(custom)
    if (!k) return
    if (!list.includes(k)) setList([...list, k])
    setCustom('')
  }
  const save = async () => {
    if (list.length > 15) return setErr(t('Pick 15 or fewer.'))
    setBusy(true)
    setErr('')
    const e = await onSave(list)
    setBusy(false)
    if (e) setErr(e)
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-mut">{t('Weight is always tracked. Pick the rest:')}</p>
      <div className="flex flex-wrap gap-2">
        {PARTS.map((p) => (
          <button key={p.key} type="button" aria-pressed={list.includes(p.key)} onClick={() => toggle(p.key)} className={list.includes(p.key) ? pillOn : pillOff}>
            {list.includes(p.key) && <Icon name="check" className="-ml-1 mr-1 h-4 w-4" strokeWidth={3} />}
            {t(p.label)}
          </button>
        ))}
        {list.filter((k) => !known.has(k)).map((k) => (
          <button key={k} type="button" onClick={() => toggle(k)} aria-label={`Remove ${k}`} className={pillOn}>
            {k}
            <Icon name="x" className="-mr-1 ml-1 h-4 w-4" />
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor="mp-custom" className="sr-only">{t('Add your own')}</label>
        <input
          id="mp-custom"
          className="h-11 min-w-0 flex-1 rounded-[14px] border border-line bg-field px-4 font-medium placeholder:text-mut/80 focus:outline-none"
          placeholder={t('Add your own, e.g. Left arm')}
          maxLength={40}
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addCustom()
            }
          }}
        />
        <button type="button" onClick={addCustom} className="inline-flex h-11 items-center rounded-[13px] bg-field px-4 text-sm font-extrabold">{t('Add')}</button>
      </div>
      {err && <p className="rounded-[14px] bg-pri-soft px-4 py-3 text-sm font-semibold text-pri-ink">{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className="flex h-11 items-center justify-center rounded-[14px] border border-line bg-card font-bold">{t('Cancel')}</button>
        <button type="button" disabled={busy} onClick={save} className="flex h-11 items-center justify-center rounded-[14px] bg-pri font-extrabold text-on-pri disabled:bg-field disabled:text-mut">
          {busy ? t('Saving…') : t('Save')}
        </button>
      </div>
    </div>
  )
}

// English / Georgian / Russian switch (log-in, sign-up, join pages and Profile)
export function LangSwitch() {
  const ruOn = useRussianOption()
  const opt = (l: 'en' | 'ka' | 'ru', label: string) => (
    <button
      type="button"
      lang={l}
      aria-pressed={lang === l}
      onClick={() => lang !== l && setLang(l)}
      className={`h-9 min-h-0 rounded-full px-3 text-sm font-bold ${lang === l ? 'bg-ink text-white' : 'text-mut'}`}
    >
      {label}
    </button>
  )
  return (
    <div className="flex items-center justify-center gap-1" role="group" aria-label="Language / ენა">
      {opt('en', 'English')}
      {opt('ka', 'ქართული')}
      {(ruOn || lang === 'ru') && opt('ru', 'Русский')}
    </div>
  )
}

// Profile → Colours: five palettes, the chosen one has a ring
export function ThemePicker() {
  const [current, setCurrent] = useState<ThemeId>(getTheme())
  return (
    <div className="grid grid-cols-6 gap-1" role="group" aria-label={t('Colours')}>
      {THEMES.map((x) => (
        <button
          key={x.id}
          type="button"
          aria-pressed={current === x.id}
          onClick={() => { setTheme(x.id); setCurrent(x.id) }}
          className="flex flex-col items-center gap-1 rounded-[12px] py-1 text-xs font-bold"
        >
          <span
            className={`h-9 w-9 rounded-full ${current === x.id ? 'ring-2 ring-ink ring-offset-2 ring-offset-card' : 'border border-line'}`}
            style={{ background: `linear-gradient(135deg, ${x.a} 50%, ${x.b} 50%)` }}
          />
          <span className={`text-center leading-tight ${current === x.id ? 'text-ink' : 'text-mut'}`}>{t(x.name)}</span>
        </button>
      ))}
    </div>
  )
}

export type Macros ={ kcal: number; protein_g: number; carbs_g: number; fat_g: number }

// eaten today vs the coach's targets; anything over the target shows in red (client Nutrition and coach's client page)
// dark: shown inside the dark panel (client Nutrition); "over" stays red as a solid chip there
export function IntakeSummary({ eaten, target, dark = false }: { eaten: Macros; target: Macros; dark?: boolean }) {
  const pct = (v: number, total: number) => (total ? (v / total) * 100 : 0)
  const over = eaten.kcal - target.kcal
  const mut = dark ? 'text-hero-mut' : 'text-mut'
  const overText = dark ? '' : 'text-danger'
  const macro = (name: string, v: number, total: number, tone: 'pri' | 'sec' | 'ink') => {
    const isOver = total > 0 && v > total
    return (
      <div className="min-w-0">
        <p className={`truncate text-xs ${mut}`}>{t(name)}</p>
        <p className={`mb-1.5 font-extrabold tabular-nums ${isOver ? overText : ''}`}>{v} / {total} {t('g')}</p>
        <Bar pct={pct(v, total)} tone={isOver ? 'danger' : tone} onDark={dark} />
      </div>
    )
  }
  return (
    <>
      <div className={`flex items-end justify-between gap-2 ${dark ? 'mb-3' : ''}`}>
        <p>
          <span className={`big ${dark ? 'text-[52px]' : 'text-[32px]'} ${over > 0 ? overText : ''}`}>{eaten.kcal.toLocaleString(loc)}</span>
          <span className={`text-sm ${mut}`}> / {target.kcal.toLocaleString(loc)} {t('kcal')}</span>
        </p>
        {over > 0
          ? (dark
            ? <span className="whitespace-nowrap rounded-full bg-danger px-2.5 py-1 text-xs font-extrabold text-white">{t('{n} over', { n: over.toLocaleString(loc) })}</span>
            : <Chip tone="danger">{t('{n} over', { n: over.toLocaleString(loc) })}</Chip>)
          : (dark
            ? <span className="whitespace-nowrap rounded-full bg-pri px-2.5 py-1 text-xs font-extrabold text-on-pri">{t('{n} left', { n: (target.kcal - eaten.kcal).toLocaleString(loc) })}</span>
            : <Chip tone="pri">{t('{n} left', { n: (target.kcal - eaten.kcal).toLocaleString(loc) })}</Chip>)}
      </div>
      <Bar pct={pct(eaten.kcal, target.kcal)} tone={over > 0 ? 'danger' : 'pri'} thick onDark={dark} />
      <div className={`grid grid-cols-3 gap-3 text-sm ${dark ? 'mt-3' : ''}`}>
        {macro('Protein', eaten.protein_g, target.protein_g, 'pri')}
        {macro('Carbs', eaten.carbs_g, target.carbs_g, 'sec')}
        {macro('Fat', eaten.fat_g, target.fat_g, 'ink')}
      </div>
    </>
  )
}
