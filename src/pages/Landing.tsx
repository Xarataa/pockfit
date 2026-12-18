import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { lang, setLang, t } from '../lib/i18n'
import { useRussianOption } from '../lib/features'
import { LEGAL, PRICE_LEVELS } from '../lib/legal'
import { supabase } from '../lib/supabase'
import { btn, btnSecondary } from '../styles'
import { Icon } from '../ui'
import { BusinessDetails, CardLogos } from '../CardLogos'
import PocketBoard from './LandingPockets'
import LandingFlow from './LandingFlow'
import { PlateRow } from './AppRating'
import { IN_STORE_APP } from '../lib/native'
import OpenInBrowser from './OpenInBrowser'

// The public landing page at "/". Top (Giorgi, 2026-11-19; mock-up https://claude.ai/artifact/9x6Fr8RZKgtuVucd8z3nwA):
// words + Create account / Log in on the left, and on the right a coach pocket and a trainee pocket with the app
// slide show between them (LandingPockets.tsx; it replaced the separate coach and trainee swipe sections). Then
// price cards you swipe (little dots under them, arrows on a computer), Start today, questions that open on tap,
// and the footer. Only what is live now (no update features). Pictures: real app screens with made-up people
// (/dev/landing, src/pages/DevLandingShots.tsx). The waitlist is closed (SQL 108).
// 2026-11-20 (mock-up https://claude.ai/artifact/U3fiuGiot9dFCcZwFHLKMh v7): short top text and only Create account;
// then 01 How it works, 02 Instead of chaos (LandingFlow.tsx), 03 Everything included, 04 Prices, Start today,
// 05 Questions in groups. No video; the yearly switch shows only how much you save.
// Only for a visitor in a normal browser who is not logged in: the installed app (Home Screen) and anyone
// logged in on this device go straight to /login, which forwards a remembered account to its home.

const gel = (n: number) => `${n.toFixed(2)} ₾`

const PERKS = ['Everything included', 'Your trainees use it free', '{days} days free to try']
// questions in groups (Giorgi, 2026-11-20); the trainee group first (2026-11-21)
const FAQ: [string, [string, string][]][] = [
  ['For trainees', [
    ["I don't have a coach. Can I use it?", 'Yes, for free. Log your workouts, food and progress. If you get a coach later, open their invite link to connect.'],
    ['I have a coach. How do I join?', "Ask your coach for their PockFit invite link and open it. Your coach then sees your workouts, food and progress."],
  ]],
  ['App', [
    ['Is it free for my clients?', 'Yes. The app is free for trainees; trainees without a coach can optionally buy a ready program.'],
    ['Do I need to install anything?', 'No. PockFit works in the browser. On iPhone you can also download it from the App Store; on Android, add it to the phone screen like an app.'],
    ['I use Excel now. Is it hard to switch?', 'No. Add your clients, build a program once and give it to everyone. It takes minutes.'],
    ['Which languages is it in?', 'Georgian and English. More languages will come later.'],
  ]],
  ['Safety', [
    ['Is the data safe?', "Yes. A client's data is seen only by you and that client. Card details are kept by Flitt (TBC Bank), not by PockFit."],
  ]],
  ['Price', [
    ['What happens after the trial?', 'You choose a level and pay by card in the app. Trainees stay free.'],
    ['Can I cancel any time?', 'Yes, in Settings. Your plan works until the end of the period you paid for.'],
  ]],
]
// 01 How it works: [title, line, number colour]
const STEPS: [string, string, string][] = [
  ['Create an account', '1 minute. {days} days free, no card needed.', 'bg-pri text-on-pri'],
  ['Send your clients the link', 'On WhatsApp or Instagram. It is free for them.', 'bg-sec text-white'],
  ['They train, you see everything', 'Workouts, food, weight and chat in one place.', 'bg-ok text-white'],
]
// For trainees (2026-11-21): only what a trainee has live today. [emoji, title, line, tile colour]
const TRAINEE: [string, string, string, string][] = [
  ['🏋️', 'Workout log', 'Weight and reps for every workout', 'bg-pri-soft'],
  ['🥗', 'Nutrition', 'Georgian foods, barcode scan', 'bg-ok-soft'],
  ['🧮', 'Calorie calculator', 'How much you need, in 1 minute', 'bg-sec-soft'],
  ['📈', 'Progress', 'Weight, measurements, photos', 'bg-pri-soft'],
  ['📚', 'Library of exercises', 'Gym, machines, home', 'bg-ok-soft'],
  ['🤝', 'Have a coach?', 'Ask for their link and join', 'bg-sec-soft'],
]

// "Who are you?": the trainee card opens sign-up with the trainee form, the coach card the coach form
function WhoCards({ dark = false }: { dark?: boolean }) {
  return (
    <div className="grid gap-2">
      <Link to="/signup?as=client" className="flex items-center gap-3 rounded-[16px] bg-pri p-3.5 text-on-pri">
        <span aria-hidden="true" className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] bg-white/25 text-xl">🏋️</span>
        <span className="min-w-0 flex-1"><b className="block text-[16px]">{t("I'm a trainee")}</b><span className="text-[13px] font-semibold">{t('Free. With or without a coach.')}</span></span>
        <Icon name="next" className="h-5 w-5 flex-none" />
      </Link>
      <Link to="/signup?as=coach" className={`flex items-center gap-3 rounded-[16px] border-[1.5px] p-3.5 ${dark ? 'border-white/20 text-white' : 'border-line bg-card'}`}>
        <span aria-hidden="true" className={`flex h-11 w-11 flex-none items-center justify-center rounded-[12px] text-xl ${dark ? 'bg-white/10' : 'bg-field'}`}>📋</span>
        <span className="min-w-0 flex-1"><b className="block text-[16px]">{t("I'm a coach")}</b><span className={`text-[13px] ${dark ? 'text-hero-mut' : 'text-mut'}`}>{t('{days} days free, no card needed.', { days: LEGAL.trialDays })}</span></span>
        <Icon name="next" className="h-5 w-5 flex-none" />
      </Link>
    </div>
  )
}

// 03 Everything included: [icon, title, line, tile colour]
const FEATURES: [string, string, string, string][] = [
  ['clipboard', 'Programs', 'With your own videos', 'bg-pri-soft text-pri-ink'],
  ['leaf', 'Nutrition', 'Calories, barcode', 'bg-ok-soft text-ok-ink'],
  ['trend', 'Progress', 'Weight, measurements, photos', 'bg-sec-soft text-sec-ink'],
  ['calendar', 'Calendar', 'Sessions and packs', 'bg-pri-soft text-pri-ink'],
  ['message', 'Chat', '+ automatic reminders', 'bg-sec-soft text-sec-ink'],
  ['bolt', 'Notifications', 'On your phone', 'bg-ok-soft text-ok-ink'],
]

// PockFit ratings (109_app_rating.sql): nothing until the admin turns 'app_rating_site' On. The average
// is from all ratings; the cards are only from people who allowed the website (first name only).
type PublicRating = { average: number; total: number; role: 'coach' | 'client' | null; first_name: string | null; stars: number | null; comment: string | null }

// a stack of cards (Giorgi's "tinder" idea): swipe left = the top card flies away and the next one is
// under it; swipe right = the previous card comes back onto the top. ← → buttons do the same; after the
// last card it starts again. Two cards peek out behind the top one.
function RatingStack({ list, who }: { list: PublicRating[]; who: string }) {
  const n = list.length
  const [i, setI] = useState(0)
  const [dx, setDx] = useState(0)
  const [drag, setDrag] = useState(false)
  const [away, setAway] = useState<number | null>(null) // the card flying out to the left
  const [enter, setEnter] = useState<number | null>(null) // the card waiting off screen to come back
  const x0 = useRef<number | null>(null)

  const next = () => {
    if (n < 2) return
    setAway(i)
    setI((i + 1) % n)
    setTimeout(() => setAway(null), 320)
  }
  const prev = () => {
    if (n < 2) return
    const j = (i - 1 + n) % n
    setEnter(j)
    requestAnimationFrame(() => requestAnimationFrame(() => {
      setI(j)
      setEnter(null)
    }))
  }

  return (
    <div>
      <div
        className="relative h-[170px] touch-pan-y select-none"
        onPointerDown={(e) => {
          if (n < 2) return
          x0.current = e.clientX
          setDrag(true)
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => x0.current !== null && setDx(e.clientX - x0.current)}
        onPointerUp={() => {
          if (x0.current === null) return
          x0.current = null
          setDrag(false)
          if (dx < -60) next()
          else if (dx > 60) prev()
          setDx(0)
        }}
        onPointerCancel={() => {
          x0.current = null
          setDrag(false)
          setDx(0)
        }}
      >
        {list.map((r, k) => {
          const pos = (k - i + n) % n
          const top = pos === 0
          let transform = `translateY(${Math.min(pos, 2) * 10}px) scale(${1 - Math.min(pos, 2) * 0.05})`
          let opacity = pos > 2 ? 0 : 1
          let z = 100 - pos
          let anim = true
          if (k === away) {
            transform = 'translateX(-130%) rotate(-14deg)'
            opacity = 0
            z = 150
          } else if (k === enter) {
            transform = 'translateX(-130%) rotate(-14deg)'
            z = 200
            anim = false
          } else if (top && drag && dx < 0) {
            transform = `translateX(${dx}px) rotate(${dx / 20}deg)`
            anim = false
          }
          return (
            <figure
              key={k}
              aria-hidden={!top}
              className={`sk-card absolute inset-0 rounded-[16px] border-[1.5px] border-line bg-card p-4 shadow-[0_10px_24px_-14px_rgb(30_22_51/0.35)] ${anim ? 'transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none' : ''}`}
              style={{ transform, opacity, zIndex: z, pointerEvents: top ? 'auto' : 'none' }}
            >
              <PlateRow n={r.stars ?? 0} />
              <blockquote className="mt-2 line-clamp-4 text-[15px] leading-snug">„{r.comment}“</blockquote>
              <figcaption className="mt-2 text-[12px] font-extrabold text-mut">{r.first_name || '—'} · {who}</figcaption>
            </figure>
          )
        })}
      </div>
      {n > 1 && (
        <div className="mt-4 flex items-center justify-center gap-4">
          <button type="button" onClick={prev} aria-label={t('Previous')} className="flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-line bg-card">
            <Icon name="back" className="h-5 w-5" />
          </button>
          <span className="min-w-[44px] text-center text-[13px] font-extrabold tabular-nums text-mut" aria-live="polite">{i + 1} / {n}</span>
          <button type="button" onClick={next} aria-label={t('Next')} className="flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-line bg-card">
            <Icon name="next" className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  )
}

function Ratings({ h2, lbl }: { h2: string; lbl: string }) {
  const [rows, setRows] = useState<PublicRating[]>([])
  useEffect(() => {
    supabase.rpc('public_app_ratings').then(({ data }) => setRows((data as PublicRating[] | null) ?? []))
  }, [])
  if (!rows.length) return null
  const { average, total } = rows[0]
  const cards = rows.filter((r) => r.role && r.comment)
  const col = (role: 'coach' | 'client', title: string) => {
    const list = cards.filter((r) => r.role === role)
    if (!list.length) return null
    return (
      <div className="flex min-w-0 flex-col gap-3">
        <p className="text-[15px] font-black">{t(title)}</p>
        <RatingStack list={list} who={role === 'coach' ? t('Coach') : t('Trainee')} />
      </div>
    )
  }
  return (
    <section aria-labelledby="h-ratings" className="flex flex-col gap-3 px-4 md:px-0">
      <span className={lbl}>{t('Ratings')}</span>
      <h2 id="h-ratings" className={h2}>{t('What people say about PockFit')}</h2>
      <div className="flex flex-wrap items-center gap-2">
        <PlateRow n={Math.round(Number(average))} />
        <b className="text-[18px] tabular-nums">{Number(average).toFixed(1)} / 5</b>
        <span className="text-[14px] text-mut">· {total === 1 ? t('1 rating') : t('{n} ratings', { n: total })}</span>
      </div>
      {cards.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {col('coach', 'Coaches')}
          {col('client', 'Trainees')}
        </div>
      )}
      <p className="text-[12px] text-mut">{t('The average is from all ratings. Only ratings whose authors allowed it are shown.')}</p>
    </section>
  )
}

function installedApp() {
  // the App Store / Google Play app goes straight to log in (no prices inside the app)
  if (IN_STORE_APP) return true
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true
  } catch {
    return false
  }
}

// a row you swipe (phone) or move with the arrows (computer), with the little dots under it. When everything
// fits (a wide screen), the dots and arrows hide.
function Swipe({ label: name, count, dark = false, children }: { label: string; count: number; dark?: boolean; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const [scrolls, setScrolls] = useState(true)
  const step = () => {
    const el = track.current
    const first = el?.children[0] as HTMLElement | undefined
    const second = el?.children[1] as HTMLElement | undefined
    return first && second ? second.offsetLeft - first.offsetLeft : el?.clientWidth || 1
  }
  useEffect(() => {
    const el = track.current
    if (!el) return
    const check = () => setScrolls(el.scrollWidth > el.clientWidth + 4)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const onScroll = () => {
    const el = track.current
    if (!el) return
    // at the very end, the last dot (the last card may not reach the left edge)
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4
    setAt(end ? count - 1 : Math.round(el.scrollLeft / step()))
  }
  const go = (i: number) => {
    const n = Math.max(0, Math.min(count - 1, i))
    track.current?.scrollTo({ left: n * step(), behavior: 'smooth' })
  }
  const arrow = `absolute top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full shadow-lg disabled:opacity-0 md:flex ${dark ? 'bg-white text-ink' : 'bg-ink text-white'}`
  return (
    <div role="group" aria-roledescription="carousel" aria-label={name}>
      <div className="relative">
        <div ref={track} onScroll={onScroll} className="flex [scrollbar-width:none] [&::-webkit-scrollbar]:hidden snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth px-4 pb-1 md:gap-5 md:px-0">
          {children}
        </div>
        {scrolls && (
          <>
            <button type="button" aria-label={t('Previous')} disabled={at === 0} onClick={() => go(at - 1)} className={`${arrow} -left-5`}>
              <Icon name="back" className="h-5 w-5" />
            </button>
            <button type="button" aria-label={t('Next')} disabled={at === count - 1} onClick={() => go(at + 1)} className={`${arrow} -right-5`}>
              <Icon name="next" className="h-5 w-5" />
            </button>
          </>
        )}
      </div>
      {scrolls && (
        <div className="mt-2 flex justify-center">
          {Array.from({ length: count }, (_, i) => (
            <button key={i} type="button" aria-label={t('Slide {n}', { n: i + 1 })} aria-current={i === at} onClick={() => go(i)} className="flex h-6 w-6 items-center justify-center">
              <span className={`block rounded-full transition-all ${i === at ? 'h-2 w-2 bg-pri' : `h-1.5 w-1.5 ${dark ? 'bg-white/30' : 'bg-line2'}`}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}


export default function Landing() {
  const ruOn = useRussianOption()
  // undefined = still checking (the dark top colour shows, never a flash of the landing page)
  const [skip, setSkip] = useState<boolean | undefined>(() => (installedApp() ? true : undefined))
  const [yearly, setYearly] = useState(false)
  useEffect(() => {
    if (skip !== undefined) return
    supabase.auth.getSession().then(({ data }) => setSkip(!!data.session)).catch(() => setSkip(false))
  }, [skip])
  if (skip) return <Navigate to="/login" replace />
  if (skip === undefined) return <div className="min-h-dvh bg-hero" />

  const h2 = 'big text-[26px] leading-tight md:text-[32px]'
  const lbl = 'text-[12px] font-extrabold tracking-[.08em] text-pri-ink'
  return (
    <div className="min-h-dvh bg-hero">
      <OpenInBrowser kind="bar" />
      <header className="lp-top text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 pt-4">
          <div role="img" aria-label="PockFit" className="flex items-center gap-2">
            <img src="/icon-192.png" alt="" aria-hidden="true" width={36} height={36} className="h-9 w-9 rounded-[10px]" />
            <span aria-hidden="true" className="big text-[22px]">Pock<span className="text-pri">Fit</span></span>
          </div>
          <div className="flex items-center gap-3">
            {/* language, top right: ქარ. | ENG. | РУС. (Giorgi, 2026-11-13; Russian 2026-11-23) */}
            <div role="group" aria-label="ენა / Language" className="flex items-center text-sm font-bold">
              <button type="button" lang="ka" aria-pressed={lang === 'ka'} onClick={() => lang !== 'ka' && setLang('ka')} className={`h-10 px-1.5 ${lang === 'ka' ? 'text-white' : 'text-hero-mut'}`}>ქარ.</button>
              <span aria-hidden="true" className="text-hero-mut">|</span>
              <button type="button" lang="en" aria-pressed={lang === 'en'} onClick={() => lang !== 'en' && setLang('en')} className={`h-10 px-1.5 ${lang === 'en' ? 'text-white' : 'text-hero-mut'}`}>ENG.</button>
              {(ruOn || lang === 'ru') && <span aria-hidden="true" className="text-hero-mut">|</span>}
              {(ruOn || lang === 'ru') && <button type="button" lang="ru" aria-pressed={lang === 'ru'} onClick={() => lang !== 'ru' && setLang('ru')} className={`h-10 px-1.5 ${lang === 'ru' ? 'text-white' : 'text-hero-mut'}`}>РУС.</button>}
            </div>
            <Link to="/login" className="flex h-10 items-center rounded-[10px] bg-white/10 px-3.5 text-sm font-bold">{t('Log in')}</Link>
          </div>
        </div>
        {/* words on the left, the two pockets with the slide show on the right (on a phone: words, then pockets) */}
        <div className="mx-auto grid max-w-6xl gap-8 px-5 pb-12 pt-8 lg:grid-cols-[minmax(0,390px)_minmax(0,1fr)] lg:items-center lg:gap-10 lg:pb-16 lg:pt-12">
          <div className="min-w-0">
            <h1 className="big text-[38px] font-black leading-[1.06] md:text-[56px]">{t('Whole fitness in your pocket.')}</h1>
            <p className="mt-4 max-w-md text-[16px] leading-relaxed text-hero-mut md:text-[18px]">
              {t('Food, programs, progress and everything for fitness in one space.')}
            </p>
            {/* no buttons at the top (Giorgi, 2026-11-21): sign-up is in the trainee section and Start today;
                Log in is top right */}
          </div>
          <PocketBoard />
        </div>
      </header>

      <main className="rounded-t-[20px] bg-page">
        <div className="mx-auto flex max-w-5xl flex-col gap-9 pb-8 pt-7 md:gap-16 md:px-8 md:pt-12">
          <section aria-labelledby="h-trainee" className="flex flex-col gap-3 px-4 md:px-0">
            <span className={lbl}>{t('For trainees')}</span>
            <h2 id="h-trainee" className={h2}>{t('You train? PockFit is free for you.')}</h2>
            <p className="-mt-1 text-sm text-mut md:text-base">{t("No coach? That's fine. Everything works for you too.")}</p>
            <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
              {TRAINEE.map(([ic, title, line, tone]) => (
                <li key={title} className="sk-card rounded-[16px] bg-card p-3 md:p-4">
                  <span aria-hidden="true" className={`flex h-10 w-10 items-center justify-center rounded-[12px] text-lg ${tone}`}>{ic}</span>
                  <b className="mt-2 block text-[14px]">{t(title)}</b>
                  <span className="text-[12px] text-mut">{t(line)}</span>
                </li>
              ))}
            </ul>
            <Link to="/signup?as=client" className={`${btn} h-[52px] text-[16px] md:w-auto md:self-start md:px-8`}>{t('Start for free')}</Link>
            <p className="-mt-1 text-center text-[12px] text-mut md:text-left">{t('Free for trainees. No card needed.')}</p>
          </section>

          <section aria-labelledby="h-how" className="flex flex-col gap-3 px-4 md:px-0">
            <span className={lbl}>01 · {t('How it works')}</span>
            <h2 id="h-how" className={h2}>{t('For coaches: 3 steps.')}</h2>
            <ol className="grid gap-3 md:grid-cols-3">
              {STEPS.map(([title, line, tone], i) => (
                <li key={title} className="sk-card flex gap-3 rounded-[16px] bg-card p-4">
                  <span aria-hidden="true" className={`flex h-10 w-10 flex-none items-center justify-center rounded-full font-black ${tone}`}>{i + 1}</span>
                  <span>
                    <b className="block">{t(title)}</b>
                    <span className="text-sm text-mut">{t(line, { days: LEGAL.trialDays })}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="h-chaos" className="flex flex-col gap-3 px-4 md:px-0">
            <span className={lbl}>02 · {t('Instead of chaos')}</span>
            <h2 id="h-chaos" className={h2}>{t('One space. Less mess.')}</h2>
            <LandingFlow />
          </section>

          <section aria-labelledby="h-all" className="flex flex-col gap-3 px-4 md:px-0">
            <span className={lbl}>03 · {t('Everything included')}</span>
            <h2 id="h-all" className={h2}>{t('Everything in one space.')}</h2>
            <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
              {FEATURES.map(([icon, title, line, tone]) => (
                <li key={title} className="sk-card rounded-[16px] bg-card p-3 md:p-4">
                  <span aria-hidden="true" className={`flex h-10 w-10 items-center justify-center rounded-[12px] ${tone}`}><Icon name={icon} className="h-5 w-5" /></span>
                  <b className="mt-2 block text-[14px]">{t(title)}</b>
                  <span className="text-[12px] text-mut">{t(line)}</span>
                </li>
              ))}
            </ul>
          </section>

          <Ratings h2={h2} lbl={lbl} />

          <section id="prices" aria-labelledby="h-prices" className="flex scroll-mt-4 flex-col gap-3">
            <div className="flex flex-col gap-3 px-5 md:flex-row md:items-end md:justify-between md:px-0">
              <div>
                <span className={lbl}>04 · {t('Prices')}</span>
                <h2 id="h-prices" className={h2}>{t('Simple prices for coaches')}</h2>
                <p className="max-w-xl text-sm text-mut md:text-base">{t('The price follows your number of active clients. Everything is included on every level.')}</p>
                <p className="mt-1 text-sm font-bold text-ok-ink">{t('✓ For trainees PockFit is free.')}</p>
              </div>
              <div role="group" aria-label={t('Prices')} className="flex flex-none self-start rounded-full bg-field p-1 md:self-auto">
                <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)} className={`h-10 rounded-full px-4 text-[13px] font-extrabold ${!yearly ? 'bg-ink text-white' : 'text-mut'}`}>{t('Monthly')}</button>
                <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)} className={`h-10 rounded-full px-4 text-[13px] font-extrabold ${yearly ? 'bg-ink text-white' : 'text-mut'}`}>{t('Yearly')}</button>
              </div>
            </div>
            <Swipe label={t('Prices')} count={PRICE_LEVELS.length}>
              {PRICE_LEVELS.map((p) => (
                <div key={p.level} className="sk-card flex w-[82%] max-w-[300px] flex-none snap-center flex-col gap-1.5 rounded-[20px] border border-line bg-card p-5 md:w-[calc(25%-15px)] md:max-w-none">
                  <span className="text-[13px] font-extrabold text-mut">{t('Level {n}', { n: p.level })}</span>
                  <b className="big text-[22px]">{t('{n} clients', { n: p.clients.replace('-', '–') })}</b>
                  <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                    <span className="big text-[32px] tabular-nums">{gel(yearly ? p.yearly : p.monthly)}</span>
                    <span className="text-sm font-bold text-mut">{yearly ? t('/ year') : t('/ month')}</span>
                  </p>
                  <span className="min-h-[18px] text-[13px] font-bold text-ok-ink">{yearly ? t('You save {price}', { price: gel(p.monthly * 12 - p.yearly) }) : ''}</span>
                  <ul className="mt-1 flex flex-col gap-2 border-t border-line pt-3">
                    {PERKS.map((k) => (
                      <li key={k} className="flex items-center gap-2 text-sm">
                        <span aria-hidden="true" className="flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full bg-ok text-white"><Icon name="check" className="h-3 w-3" strokeWidth={3.5} /></span>
                        {t(k, { days: LEGAL.trialDays })}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </Swipe>
            <p className="mx-5 rounded-[12px] bg-ok-soft px-3 py-2.5 text-sm font-semibold text-ok-ink md:mx-0">{t('{days} days free. No card needed to start.', { days: LEGAL.trialDays })}</p>
          </section>

          <div className="grid gap-9 px-4 md:grid-cols-2 md:gap-10 md:px-0">
            <section id="start" aria-labelledby="h-start" className="flex scroll-mt-4 flex-col gap-3">
              <div className="px-1">
                <h2 id="h-start" className={h2}>{t('Start today')}</h2>
                <p className="text-sm text-mut">{t('Coaches: {days} days free, no card needed. Trainees: free.', { days: LEGAL.trialDays })}</p>
              </div>
              <WhoCards />
              <Link to="/login" className={`${btnSecondary} h-[52px] text-[16px]`}>{t('Already have an account? Log in')}</Link>
            </section>

            <section aria-labelledby="h-faq" className="flex flex-col gap-2">
              <span className={`${lbl} px-1`}>05 · {t('Questions')}</span>
              <h2 id="h-faq" className={`${h2} px-1`}>{t('Questions and answers')}</h2>
              {FAQ.map(([group, qs]) => (
                <div key={group} className="flex flex-col gap-2">
                  <h3 className="mt-2 px-1 text-[12px] font-extrabold text-mut">{t(group)}</h3>
                  {qs.map(([q, a]) => (
                    <details key={q} className="sk-card group rounded-[16px] bg-card">
                      <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-extrabold [&::-webkit-details-marker]:hidden">
                        {t(q)}
                        <Icon name="down" className="h-5 w-5 flex-none text-mut transition-transform group-open:rotate-180" />
                      </summary>
                      <p className="px-4 pb-4 text-sm text-mut">{t(ruOn && a === 'Georgian and English. More languages will come later.' ? 'Georgian, English and Russian. More languages will come later.' : a)}</p>
                    </details>
                  ))}
                </div>
              ))}
            </section>
          </div>

          <footer className="mx-4 flex flex-col items-center gap-3 border-t border-line pt-6 text-center text-[13px] text-mut md:mx-0">
            <span className="font-extrabold text-ink">PockFit</span>
            <BusinessDetails className="leading-relaxed" />
            <CardLogos />
            <nav aria-label={t('Legal')} className="flex flex-wrap justify-center gap-x-3 gap-y-1">
              {[['/terms', 'Terms'], ['/privacy', 'Privacy'], ['/refund', 'Refunds'], ['/cookies', 'Cookies'], ['/prices', 'Prices']].map(([to, l]) => (
                <Link key={to} to={to} className="underline">{t(l)}</Link>
              ))}
            </nav>
          </footer>
        </div>
      </main>
    </div>
  )
}
