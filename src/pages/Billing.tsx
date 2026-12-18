import { themeIcon } from '../lib/theme'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { gel, LEVELS, myBilling, priceOf, refreshBillingIfOld, useBilling, type Billing, type Cycle } from '../lib/billing'
import { t } from '../lib/i18n'
import { LEGAL } from '../lib/legal'
import { disablePush } from '../lib/push'
import { supabase } from '../lib/supabase'
import { btn, btnSecondary, card, errorBox, hint, input, label, list, row } from '../styles'
import { AuthScreen, BottomSheet, Chip, Screen, Segmented, TopBack } from '../ui'
import { fmtDate } from '../lib/date'
import { openFlitt } from '../lib/pay'
import { CardLogos } from '../CardLogos'
import { IN_STORE_APP } from '../lib/native'
import { StoreBanner, StoreBillingView, StoreLocked } from './StoreBilling'

// Billing step 2 (docs/BILLING_PLAN.md, mock-up https://claude.ai/artifact/BfSryT6SorFdAS2mSFkpYv):
// the banner on the coach's Clients screen, the plans page and the locked screen. Shown only when the
// 'billing' switch is on for the coach (my_access() says 'off' otherwise). Paying comes with Flitt (step 7).

const day = (iso: string | null) => (iso ? fmtDate(new Date(iso), { day: 'numeric', month: 'short' }) : '')
const rangeOf = (clients: string) => t('{n} clients', { n: clients.replace('-', '–') })

// --- the banner at the top of the Clients screen ---------------------------------------------------

function dismissed(key: string) {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

export function BillingBanner() {
  return <BannerView b={useBilling()} />
}

export function BannerView({ b }: { b: Billing | null | undefined }) {
  const [, setTick] = useState(0)
  if (!b) return null
  // store app: the state only, no buttons or prices (StoreBilling.tsx)
  if (IN_STORE_APP) return <StoreBanner b={b} />
  const box = 'mt-4 flex items-center gap-3 rounded-[14px] p-3'
  const seePlans = (dark: boolean) => (
    <Link to="/coach/plans" className={`flex h-10 flex-none items-center rounded-[10px] px-3 text-[13px] font-bold ${dark ? 'bg-hero text-white' : 'bg-pri text-on-pri'}`}>
      {t('See plans')}
    </Link>
  )

  if (b.state === 'trial') {
    const n = b.daysLeft ?? 0
    const left = n === 1 ? t('1 day left in your free trial') : t('{n} days left in your free trial', { n })
    if (n <= 3)
      return (
        <div className={`${box} bg-pri text-on-pri`}>
          <span aria-hidden="true" className="text-xl">⏳</span>
          <span className="min-w-0 flex-1 text-sm"><b className="block">{left}</b>{t('Choose a plan to keep going.')}</span>
          {seePlans(true)}
        </div>
      )
    return (
      <div className={`${box} bg-white/10`}>
        <span aria-hidden="true" className="text-xl">🎁</span>
        <span className="min-w-0 flex-1 text-sm"><b className="block">{left}</b><span className="text-hero-mut">{t('Everything is open. No card needed yet.')}</span></span>
        {seePlans(false)}
      </div>
    )
  }

  if (b.state === 'past_due')
    return (
      <div className={`${box} bg-pri-soft text-ink`}>
        <span aria-hidden="true" className="text-xl">💳</span>
        <span className="min-w-0 flex-1 text-sm">
          <b className="block text-danger">{t('Your card payment failed')}</b>
          {t('Update your card within {n} days to keep using PockFit.', { n: b.daysLeft ?? 0 })}
        </span>
        <Link to="/coach/plans" className="flex h-10 flex-none items-center rounded-[10px] bg-danger px-3 text-[13px] font-bold text-white">{t('Update card')}</Link>
      </div>
    )

  if (b.state === 'cancelled')
    return (
      <div className={`${box} bg-white/10`}>
        <span aria-hidden="true" className="text-xl">📅</span>
        <span className="min-w-0 flex-1 text-sm"><b className="block">{t('Your plan ends on {date}', { date: day(b.endsAt) })}</b><span className="text-hero-mut">{t('After that the coach screens lock. Nothing is deleted.')}</span></span>
        {seePlans(false)}
      </div>
    )

  if (b.state === 'free' && b.endsAt)
    return (
      <div className={`${box} bg-white/10`}>
        <span aria-hidden="true" className="text-xl">🎁</span>
        <span className="min-w-0 flex-1 text-sm"><b className="block">{t('Free until {date}', { date: day(b.endsAt) })}</b><span className="text-hero-mut">{t('A gift from PockFit. No charge until then.')}</span></span>
      </div>
    )

  // paying coach whose client count moved into another level: it changes at the next payment, never mid-month
  if (b.state === 'active' && b.paidLevel && b.nextLevel !== b.paidLevel) {
    const key = `billnote.${b.paidLevel}.${b.nextLevel}.${b.endsAt ?? ''}`
    if (dismissed(key)) return null
    const up = b.nextLevel > b.paidLevel
    const close = () => {
      try {
        localStorage.setItem(key, '1')
      } catch {
        /* storage blocked: it just shows again next time */
      }
      setTick((x) => x + 1)
    }
    const paid = gel(priceOf(b.paidLevel, 'monthly', b.founding))
    const next = gel(priceOf(b.nextLevel, 'monthly', b.founding))
    return (
      <div className="mt-4 flex items-start gap-3 rounded-[14px] bg-white/10 p-3">
        <span aria-hidden="true" className="text-xl">{up ? '📈' : '📉'}</span>
        <span className="min-w-0 flex-1 text-sm">
          <b className="block">{t('You have {n} clients now', { n: b.activeClients })}</b>
          <span className="text-hero-mut">
            {up
              ? t('This month stays {paid}. From your next payment ({date}) your plan is {next} ({range}). Nothing changes until then.', { paid, next, date: day(b.endsAt), range: rangeOf(LEVELS[b.nextLevel - 1].clients) })
              : t('This month you already paid {paid}, so nothing changes now. If you still have {max} or fewer on your next payment day ({date}), you pay {next} from then.', { paid, next, date: day(b.endsAt), max: LEVELS[b.nextLevel - 1].clients.split('-')[1] ?? '' })}
          </span>
        </span>
        <button type="button" onClick={close} aria-label={t('Close')} className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-white/10">✕</button>
      </div>
    )
  }
  return null
}

// --- the plans block (plans page and locked screen) ----------------------------------------------

const INCLUDED = [
  'Free app for all your clients',
  'Programs and exercise library with your own videos',
  'Workout logging and history for every client',
  'Nutrition: food log, targets, food database and barcode scan',
  'Progress: weight, measurements, photos, goals',
  'Calendar, session packs, missed sessions',
  'Chat, automatic nudges and phone notifications',
  'Your coach page, English and Georgian',
]

function Tick() {
  return <span aria-hidden="true" className="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-ok text-[11px] font-black text-white">✓</span>
}

// "every month on day 16" / "every year on 16 Nov" (Flitt: the amount and how often must be said plainly)
function payWhen(cycle: Cycle, d: Date, big: boolean) {
  if (cycle === 'yearly') return t(big ? 'Every year on {date}' : 'every year on {date}', { date: fmtDate(d, { day: 'numeric', month: 'short' }) })
  return t(big ? 'Every month on day {d}' : 'every month on day {d}', { d: d.getDate() })
}

function addCycle(d: Date, cycle: Cycle) {
  const x = new Date(d)
  if (cycle === 'yearly') x.setFullYear(x.getFullYear() + 1)
  else x.setMonth(x.getMonth() + 1)
  return x
}

function ChargeBox({ price, cycle, now }: { price: string; cycle: Cycle; now: Date }) {
  const short = (d: Date) => fmtDate(d, { day: 'numeric', month: 'short' })
  return (
    <div className="flex flex-col gap-1.5 rounded-[14px] bg-field p-3 text-[13.5px]">
      <b className="text-sm">{t('How you will be charged')}</b>
      <div className="flex justify-between gap-3"><span className="text-mut">{t('Amount')}</span><b className="tabular-nums">{cycle === 'yearly' ? t('{price} a year', { price }) : t('{price} a month', { price })}</b></div>
      <div className="flex justify-between gap-3"><span className="text-mut">{t('When')}</span><b className="text-right">{payWhen(cycle, now, true)}</b></div>
      <div className="flex justify-between gap-3"><span className="text-mut">{t('First payment')}</span><b>{t('Today, {date}', { date: short(now) })}</b></div>
      <div className="flex justify-between gap-3"><span className="text-mut">{t('Then')}</span><b>{short(addCycle(now, cycle))}</b></div>
    </div>
  )
}

// paying automatically already: plan and level of the NEXT payment (105 + 106). Nothing is charged now.
function NextPayment({ b, cycle, lvl }: { b: Billing; cycle: Cycle; lvl: number }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const nowPlan: Cycle = b.plan ?? 'monthly'
  const savedPlan: Cycle = b.nextPlan ?? nowPlan
  const savedLvl = Math.max(b.nextLevelChoice ?? 0, b.nextLevel)
  const changed = savedPlan !== nowPlan || (b.nextLevelChoice ?? 0) > b.nextLevel
  const dirty = cycle !== savedPlan || lvl !== savedLvl
  const save = async (plan: Cycle, level: number | null) => {
    setBusy(true)
    setErr('')
    const { error } = await supabase.rpc('set_next_payment', { p_plan: plan, p_level: level })
    setBusy(false)
    if (error) return setErr(t(error.message))
    myBilling(true)
  }
  const name = (c: Cycle) => (c === 'yearly' ? t('Yearly') : t('Monthly'))
  return (
    <div className="flex flex-col gap-2 rounded-[14px] bg-field p-3">
      <p className="font-extrabold">{t('Your next payment')}</p>
      <p className="text-sm">{t('{date}: level {n} · {plan} · {price}', { date: day(b.endsAt), n: savedLvl, plan: name(savedPlan), price: gel(priceOf(savedLvl, savedPlan, b.founding)) })}</p>
      {dirty && (
        <button type="button" disabled={busy} onClick={() => save(cycle, lvl)} className={btn}>
          {t('Use level {n} · {plan} from {date} · {price}', { n: lvl, plan: name(cycle), date: day(b.endsAt), price: gel(priceOf(lvl, cycle, b.founding)) })}
        </button>
      )}
      {!dirty && changed && (
        <button type="button" disabled={busy} onClick={() => save(nowPlan, null)} className={btnSecondary}>{t('Undo the change')}</button>
      )}
      <p className="text-[12px] text-mut">{t('Choose above, then save. Nothing is charged now; the time you already paid for stays. A chosen higher level counts for that one payment. We email you before the payment with the amount.')}</p>
      {err && <p className={errorBox}>{err}</p>}
    </div>
  )
}

export function PlansBlock({ b }: { b: Billing }) {
  // already paying automatically: the choices are for the next payment
  const paying_ = b.state === 'active' && !!b.card
  const [cycle, setCycle] = useState<Cycle>(paying_ ? (b.nextPlan ?? b.plan ?? 'monthly') : 'monthly')
  // the level to pay for: never lower than the clients need, higher if the coach wants (106_choose_level.sql)
  const minLvl = paying_ ? b.nextLevel : b.level
  const [pick, setPick] = useState(paying_ ? Math.max(b.nextLevelChoice ?? 0, b.nextLevel) : b.level)
  const lvl = Math.max(pick, minLvl)
  const [agree, setAgree] = useState(false)
  const [now] = useState(() => new Date())
  const [paying, setPaying] = useState(false)
  const [payErr, setPayErr] = useState('')
  // Flitt's payment page (api/flitt.js): the server works out the amount again; the price here is for reading
  const pay = async () => {
    setPaying(true)
    setPayErr('')
    const e = await openFlitt('checkout', cycle, lvl)
    if (e) {
      setPayErr(e)
      setPaying(false)
    }
  }
  const mine = b.level
  const per = cycle === 'monthly' ? t('/ month') : t('/ year')
  return (
    <>
      <section className={`${card} flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[17px] font-extrabold">{t('PockFit Coach')}</h2>
          {b.founding ? <Chip tone="sec">{t('Founding coach · 30% off for life')}</Chip> : <Chip tone="pri">{t('Everything included')}</Chip>}
        </div>
        <Segmented
          value={cycle}
          onChange={setCycle}
          options={[
            { value: 'monthly', label: t('Monthly') },
            { value: 'yearly', label: t('Yearly') },
          ]}
        />
        <p className={hint}>{t('The price follows your number of active clients. Everything is included on every level.')} {t('You can also choose a higher level, for example if you expect more clients soon. It counts for one payment.')}</p>
        <div className="flex flex-col gap-2">
          {LEVELS.map((l) => {
            const on = l.level === mine
            const chosen = l.level === lvl
            const blocked = l.level < minLvl
            return (
              <button key={l.level} type="button" role="radio" aria-checked={chosen} disabled={blocked} onClick={() => setPick(l.level)}
                className={`flex items-center gap-3 rounded-[14px] border-[1.5px] p-3 text-left ${chosen ? 'border-ink bg-card' : 'border-line bg-field/60'} ${blocked ? 'opacity-50' : ''}`}>
                <span aria-hidden="true" className={`h-5 w-5 flex-none rounded-full ${chosen ? 'border-[6px] border-ink' : 'border-2 border-line2'}`} />
                <span className="min-w-0 flex-1">
                  <b className="block text-[15px]">{rangeOf(l.clients)}</b>
                  {on
                    ? <span className="text-[12px] font-bold text-ok-ink">{t('Your level · you have {n} clients', { n: b.activeClients })}</span>
                    : <span className="text-[12px] text-mut">{t('Level {n}', { n: l.level })}</span>}
                  {l.level >= 2 && <span className="mt-0.5 block text-[11.5px] font-semibold text-sec-ink">{t('⚡ Early access · 💬 Priority support')}</span>}
                </span>
                <span className="flex-none text-right tabular-nums">
                  <b className="block text-[17px]">{gel(priceOf(l.level, cycle, b.founding))}</b>
                  <span className="text-[11px] text-mut">
                    {per}
                    {b.founding && <> · <s>{gel(l[cycle])}</s></>}
                  </span>
                  {cycle === 'yearly' && <span className="block text-[11px] font-bold text-ok-ink">{t('You save {price}', { price: gel(priceOf(l.level, 'monthly', b.founding) * 12 - priceOf(l.level, 'yearly', b.founding)) })}</span>}
                </span>
              </button>
            )
          })}
        </div>
        <p className="rounded-[12px] bg-sec-soft px-3 py-2.5 text-[13px] text-sec-ink">
          <b>{t('From 11 clients:')}</b> {t('new updates 1 week before everyone, for you and your clients, and priority support (we answer you first, within 24 hours).')}
        </p>
        {cycle === 'yearly' && (
          <p className="text-sm font-semibold tabular-nums text-ok-ink">
            {t('Yearly: pay 10 months, get 12. On your level you save {amount}.', { amount: gel(priceOf(lvl, 'monthly', b.founding) * 2) })}
          </p>
        )}
        {/* already paying automatically: choose the next payment instead of paying again */}
        {paying_ ? <NextPayment b={b} cycle={cycle} lvl={lvl} /> : (<>
        <ChargeBox price={gel(priceOf(lvl, cycle, b.founding))} cycle={cycle} now={now} />
        {/* the one-time agreement to save the card for automatic payments (Flitt's MIT rules) */}
        <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-snug">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-5 w-5 flex-none accent-ok outline-none" />
          <span>
            {t('I agree that my card is saved at Flitt (TBC Bank) and the price of my level (now {price}) is charged automatically {when}, until I cancel. If the price changes, you tell me first. Cancel or remove the card any time in Settings → Billing.', {
              price: gel(priceOf(lvl, cycle, b.founding)),
              when: payWhen(cycle, now, false),
            })}
          </span>
        </label>
        <button type="button" disabled={!agree || paying} onClick={pay} className={`${btn} ${agree ? '' : 'opacity-50'}`}>
          {paying ? t('Opening the payment page…') : t('Continue to payment · {price}', { price: gel(priceOf(lvl, cycle, b.founding)) })}
        </button>
        {payErr && <p className={errorBox}>{payErr}</p>}
        {!agree && <p className="text-center text-[12px] text-mut">{t('Tick the agreement first')}</p>}
        <p className="text-center text-[12px] text-mut">{t('🔒 Secure payment page by Flitt (TBC Bank). Card, Apple Pay or Google Pay. We never see your card.')}</p>
        <CardLogos className="self-center" />
        </>)}
      </section>
      <RedeemCode />
      <section className={`${card} flex flex-col gap-3`}>
        <h2 className="font-extrabold">{t("What's included")}</h2>
        <div className="flex flex-col gap-2">
          {INCLUDED.map((x) => (
            <div key={x} className="flex items-start gap-2.5 text-sm"><Tick /><span>{t(x)}</span></div>
          ))}
        </div>
      </section>
      <p className="px-1 text-[12px] leading-snug text-mut">
        {t('If your clients go up or down, your plan changes at the next payment, never in the middle of a month: fewer clients on payment day = the lower price; if you went above your level during the month, the next month is the higher level. Your first payment is refunded if you ask within 14 days. Later payments are not refunded. Cancel any time.')}{' '}
        <Link to="/refund" className="font-bold underline">{t('Refund policy')}</Link>
      </p>
    </>
  )
}

// --- the plans page (/coach/plans) -----------------------------------------------------------------

export default function Plans() {
  const b = useBilling()
  // store app: no plans page (Apple/Google rules); its status lives in Settings → My plan
  if (IN_STORE_APP) return <Navigate to="/coach/settings/billing" replace />
  const sub = !b ? '' : b.founding
    ? t('Welcome, founding coach! Your special price is below.')
    : b.state === 'trial'
      ? t('{n} days left in your free trial. Nothing changes until you pay.', { n: b.daysLeft ?? 0 })
      : ''
  return (
    <Screen
      top={
        <>
          <TopBack to="/coach" />
          <h1 className="big mt-3 text-[30px] leading-tight">{t('Choose your plan')}</h1>
          {sub && <p className="mt-1 text-sm text-hero-mut">{sub}</p>}
        </>
      }
    >
      {b === undefined && <p className={hint}>{t('Loading…')}</p>}
      {b === null && <p className={hint}>{t('Paid plans start soon. Until then, PockFit is free.')}</p>}
      {b && <PlansBlock b={b} />}
    </Screen>
  )
}

// --- the locked screen: shown instead of the coach screens when the trial or paid time ended ----------

export function Locked({ b }: { b: Billing }) {
  const nav = useNavigate()
  const logout = async () => {
    await disablePush()
    await supabase.auth.signOut()
    nav('/login')
  }
  return (
    <AuthScreen
      top={
        <>
          <div role="img" aria-label="PockFit" className="flex items-center gap-2.5">
            <img src={themeIcon()} alt="" aria-hidden="true" width={40} height={40} className="h-10 w-10 rounded-[11px]" />
            <span aria-hidden="true" className="big text-[26px] text-white">Pock<span className="text-pri">Fit</span></span>
          </div>
          <h1 className="big mt-6 text-[30px] leading-tight">{b.paidLevel ? t('Your plan has ended') : t('Your free trial has ended')}</h1>
          <p className="mt-1.5 text-sm text-hero-mut">{t('Your clients, programs and chats are safe. Choose a plan to open everything again, exactly as you left it.')}</p>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className={`${card} flex items-start gap-3 bg-sec-soft`}>
          <span aria-hidden="true" className="text-xl">🛟</span>
          <span className="text-sm">
            <b className="block">{t('Your clients can still use PockFit')}</b>
            {t("They keep logging workouts and food and see their program. Automatic nudges are paused until you're back.")}
          </span>
        </div>
        {/* the library and profile stay open to look at (Giorgi, 2026-11-13; 85_locked_coach.sql) */}
        <div className="grid grid-cols-2 gap-2">
          <Link to="/coach/programs" className={btnSecondary}>{t('My library')}</Link>
          <Link to="/coach/settings" className={btnSecondary}>{t('My profile')}</Link>
        </div>
        <PlansBlock b={b} />
        <div className="flex items-center justify-between gap-3 px-1 text-sm">
          <button type="button" onClick={logout} className="h-11 font-bold text-mut">{t('Log out')}</button>
          <span className="text-mut">{t('Questions?')} <a href={`mailto:${LEGAL.email}`} className="font-bold text-ink">{LEGAL.email}</a></span>
        </div>
      </div>
    </AuthScreen>
  )
}

// wraps the coach screens: a locked coach sees only the locked screen
// wraps the coach screens: a locked coach sees the locked screen, except the library (to look at) and the
// profile (Giorgi, 2026-11-13). The database (85_locked_coach.sql) makes the library read-only.
const OPEN_WHEN_LOCKED = ['/coach/programs', '/coach/exercises', '/coach/settings', '/coach/plans']

export function BillingGate({ children }: { children: ReactNode }) {
  const b = useBilling()
  const { pathname } = useLocation()
  // every screen change asks again (at most every 30 s), so the lock and the unlock show right away
  useEffect(() => {
    refreshBillingIfOld()
  }, [pathname])
  if (b?.state !== 'locked') return <>{children}</>
  if (!OPEN_WHEN_LOCKED.some((p) => pathname.startsWith(p))) return IN_STORE_APP ? <StoreLocked /> : <Locked b={b} />
  if (IN_STORE_APP)
    return (
      <>
        {children}
        <div className="pointer-events-none fixed inset-x-0 z-20 flex justify-center px-4" style={{ bottom: 'calc(max(10px, env(safe-area-inset-bottom)) + 70px)' }}>
          <span className="flex max-w-md items-center gap-2 rounded-full bg-hero px-4 py-2.5 text-[13px] font-bold text-white shadow-lg">
            <span aria-hidden="true">🔒</span>
            <span>{t('Plan ended: look only, no changes.')}</span>
          </span>
        </div>
      </>
    )
  return (
    <>
      {children}
      <div className="pointer-events-none fixed inset-x-0 z-20 flex justify-center px-4" style={{ bottom: 'calc(max(10px, env(safe-area-inset-bottom)) + 70px)' }}>
        <Link to="/coach/plans" className="pointer-events-auto flex max-w-md items-center gap-2 rounded-full bg-hero px-4 py-2.5 text-[13px] font-bold text-white shadow-lg">
          <span aria-hidden="true">🔒</span>
          <span>{t('Plan ended: look only, no changes.')}</span>
          <span className="text-pri">{t('See plans')}</span>
        </Link>
      </div>
    </>
  )
}

// --- Profile → Billing (/coach/settings/billing): the coach's plan and state (billing step 3) --------

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className={`${row} justify-between text-sm`}>
      <span className="text-mut">{k}</span>
      <span className="text-right font-semibold tabular-nums">{v}</span>
    </div>
  )
}

// --- the saved card: change it, remove it, or cancel (Flitt asked to show how to remove the card) -----

function SavedCard({ b }: { b: Billing }) {
  const [ask, setAsk] = useState<'card' | 'plan' | null>(null)
  const [err, setErr] = useState('')
  const c = b.card!
  const [busy, setBusy] = useState(false)
  // remove the card or cancel: both stop the automatic payments and forget the card (100_flitt_payments.sql)
  const stop = async () => {
    setBusy(true)
    setErr('')
    const { error } = await supabase.rpc(ask === 'card' ? 'remove_card' : 'cancel_subscription')
    setBusy(false)
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    setAsk(null)
    myBilling(true)
  }
  const change = async () => {
    setErr('')
    const e = await openFlitt('card')
    if (e) setErr(e)
  }
  return (
    <>
      <section className={`${card} flex flex-col gap-3`}>
        <h2 className="font-extrabold">{t('Saved card')}</h2>
        <div className="flex items-center gap-3 rounded-[14px] bg-field p-3">
          <span className="flex h-[30px] w-11 flex-none items-center justify-center rounded-[6px] bg-hero text-[11px] font-black text-white">{c.brand}</span>
          <span className="min-w-0 flex-1">
            <b className="block tabular-nums">•••• {c.last4}</b>
            <span className="text-[12px] text-mut">{t('Automatic payment is on')}</span>
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={change} className={`${btnSecondary} px-2 text-[13.5px] whitespace-nowrap`}>{t('Change card')}</button>
          <button type="button" onClick={() => setAsk('card')} className={`${btnSecondary} px-2 text-[13.5px] whitespace-nowrap text-danger`}>{t('Remove card')}</button>
        </div>
        <p className="text-[12px] text-mut">{t('Flitt (TBC Bank) keeps the full card number, not PockFit. We only see the last 4 digits.')}</p>
        {err && !ask && <p className={errorBox}>{err}</p>}
      </section>
      <button type="button" onClick={() => setAsk('plan')} className="self-center text-sm font-bold text-mut underline">{t('Cancel subscription')}</button>
      {ask && (
        <BottomSheet title={ask === 'card' ? t('Remove card •••• {n}?', { n: c.last4 }) : t('Cancel subscription?')} onClose={() => { setAsk(null); setErr('') }}>
          <ul className="flex flex-col gap-2 text-sm">
            <li>✓ {ask === 'card' ? t('The card is removed from Flitt and automatic payment stops.') : t('No more automatic payments. The card is removed too.')}</li>
            <li>✓ {t('The time you paid for stays: PockFit works until {date}.', { date: day(b.endsAt) })}</li>
            <li>✓ {t('To continue later, add a new card from Plans.')}</li>
            <li>✓ {t('Your clients and programs are not deleted.')}</li>
          </ul>
          {err && <p className={errorBox}>{err}</p>}
          <button type="button" disabled={busy} onClick={stop} className="mt-2 flex h-[50px] w-full items-center justify-center rounded-[12px] bg-danger px-4 text-[15px] font-bold text-white">{ask === 'card' ? t('Remove card') : t('Cancel subscription')}</button>
          <button type="button" onClick={() => { setAsk(null); setErr('') }} className="h-11 w-full text-center text-sm font-bold text-mut">{t('Keep it')}</button>
        </BottomSheet>
      )}
    </>
  )
}

export function BillingView({ b }: { b: Billing }) {
  const cycle: Cycle = b.plan ?? 'monthly'
  const per = (level: number) => (cycle === 'yearly' ? t('{price} a year', { price: gel(priceOf(level, 'yearly', b.founding)) }) : t('{price} a month', { price: gel(priceOf(level, 'monthly', b.founding)) }))
  const levelName = (level: number) => t('Level {n} · {range}', { n: level, range: rangeOf(LEVELS[level - 1].clients) })
  const perks = <>
    {b.perks && <Row k={t('Your perks')} v={t('⚡ Early access · 💬 Priority support')} />}
    {b.discountPct && <Row k={t('Discount')} v={b.discountMonths ? t('{pct}% off for {n} months', { pct: b.discountPct, n: b.discountMonths }) : t('{pct}% off for life', { pct: b.discountPct })} />}
    {b.founding && <Row k={t('Price')} v={t('Founding coach · 30% off for life')} />}
  </>
  const toPlans = (label: string, main = true) => <Link to="/coach/plans" className={main ? btn : btnSecondary}>{label}</Link>
  const paid = b.paidLevel ?? b.level

  let title = ''
  let chip: ReactNode = null
  let rows: ReactNode = null
  let action: ReactNode = null
  if (b.state === 'trial') {
    title = t('Trial · {n} days left', { n: b.daysLeft ?? 0 })
    chip = <Chip tone="sec">{t('Free trial')}</Chip>
    rows = <>
      <Row k={t('Trial ends')} v={day(b.endsAt)} />
      <Row k={t('Active clients')} v={t('{n} → {price} a month', { n: b.activeClients, price: gel(priceOf(b.level, 'monthly', b.founding)) })} />
      <Row k={t('Plan')} v={t('Not chosen yet')} />
      {perks}
    </>
    action = toPlans(t('Choose a plan'))
  } else if (b.state === 'active') {
    title = levelName(paid)
    chip = <Chip tone="ok">{t('Active')}</Chip>
    rows = <>
      <Row k={t('Price')} v={per(paid)} />
      {b.endsAt && <Row k={t('When')} v={payWhen(cycle, new Date(b.endsAt), true)} />}
      <Row k={t('Active clients now')} v={b.activeClients} />
      <Row k={t('Most this period')} v={b.peakClients} />
      <Row k={t('Next payment')} v={`${day(b.endsAt)} · ${gel(priceOf(Math.max(b.nextLevel, b.nextLevelChoice ?? 0), b.nextPlan ?? cycle, b.founding))}`} />
      {(b.nextLevelChoice ?? 0) > b.nextLevel && <Row k={t('Chosen level')} v={t('Level {n}', { n: b.nextLevelChoice ?? 1 })} />}
      {b.nextPlan && <Row k={t('From {date}', { date: day(b.endsAt) })} v={b.nextPlan === 'yearly' ? t('Yearly') : t('Monthly')} />}
      {perks}
    </>
    action = toPlans(t('See plans'), false)
  } else if (b.state === 'cancelled') {
    title = t('Your plan ends on {date}', { date: day(b.endsAt) })
    chip = <Chip tone="warn">{t('Cancelled')}</Chip>
    rows = <>
      <Row k={t('Level')} v={per(paid)} />
      <Row k={t('Paid until')} v={day(b.endsAt)} />
      <Row k={t('After that')} v={t('Coach screens lock, nothing is deleted')} />
    </>
    action = toPlans(t('Restart plan'))
  } else if (b.state === 'past_due') {
    title = t('We could not charge your card')
    chip = <Chip tone="danger">{t('Card failed')}</Chip>
    rows = <>
      <Row k={t('Level')} v={per(paid)} />
      <Row k={t('Locks on')} v={t('{date} (in {n} days)', { date: day(b.endsAt), n: b.daysLeft ?? 0 })} />
    </>
    action = toPlans(t('Update card'))
  } else {
    title = b.endsAt ? t('Free until {date}', { date: day(b.endsAt) }) : t('Free forever')
    chip = <Chip tone="ok">{t('Free')}</Chip>
    rows = <>
      <Row k={t('Why')} v={t('Gift from PockFit')} />
      <Row k={t('Active clients')} v={b.activeClients} />
      {b.endsAt && <Row k={t('After that')} v={t('Choose a plan (no surprise charge)')} />}
      {perks}
    </>
    action = b.endsAt ? toPlans(t('See plans'), false) : null
  }
  return (
    <>
      <section className={`${card} flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[17px] font-extrabold">{title}</h2>
          {chip}
        </div>
        <div className={`${list} -mx-1 bg-transparent`}>{rows}</div>
        {action}
      </section>
      {b.card && b.state === 'active' && <SavedCard b={b} />}
      <RedeemCode />
      <p className="px-1 text-[12px] text-mut">{t('Invoices and card details are kept by the payment company, never in PockFit.')}</p>
    </>
  )
}

export function BillingPage() {
  const b = useBilling()
  // back from Flitt's payment page (api/flitt.js sends ?paid=1 or ?paid=0)
  const paid = new URLSearchParams(useLocation().search).get('paid')
  useEffect(() => {
    if (paid) myBilling(true)
  }, [paid])
  return (
    <Screen top={<TopBack to="/coach/settings" title={IN_STORE_APP ? t('My plan') : t('Billing')} />}>
      {paid === '1' && <p role="status" className="rounded-[14px] bg-ok-soft p-3 text-sm font-semibold text-ok-ink">{t('Thank you! Flitt confirmed it.')}</p>}
      {paid === '0' && <p role="alert" className={errorBox}>{t('The payment did not go through. Nothing was charged. Try again or use another card.')}</p>}
      {b === undefined && <p className={hint}>{t('Loading…')}</p>}
      {b === null && <p className={hint}>{t('Paid plans start soon. Until then, PockFit is free.')}</p>}
      {b && (IN_STORE_APP ? <StoreBillingView b={b} /> : <BillingView b={b} />)}
    </Screen>
  )
}

// --- "Have a code?" (billing step 4, 84_promo_codes.sql): free days, a longer trial, a discount or the founding price.
// Every rule is checked in the database; here only the box and the answer.

const CODE_ERRORS = [
  'This code does not exist. Check the spelling.',
  'This code has expired.',
  'This code has been used up.',
  'You already used this code.',
  "Your account is already free. You don't need a code.",
  'This code is only for coaches in their free trial.',
]

export function RedeemCode() {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [ok, setOk] = useState('')
  const [err, setErr] = useState('')
  const redeem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!code.trim()) return
    setBusy(true)
    setOk('')
    setErr('')
    const { data, error } = await supabase.rpc('redeem_code', { code_text: code })
    setBusy(false)
    if (error) {
      const known = CODE_ERRORS.find((m) => error.message.includes(m))
      return setErr(known ? t(known) : t('Could not redeem the code:') + ' ' + error.message)
    }
    const r = (data as { kind: string; value: number; months: number | null; ends_at: string | null }[] | null)?.[0]
    setOk(
      !r ? t('Code redeemed.')
        : r.kind === 'free_days' ? t('🎉 {n} days free added. Free until {date}.', { n: r.value, date: day(r.ends_at) })
        : r.kind === 'trial_days' ? t('🎉 Your free trial now ends on {date}.', { date: day(r.ends_at) })
        : r.kind === 'discount' ? (r.months ? t('🎉 {pct}% off for {n} months, from your first payment.', { pct: r.value, n: r.months }) : t('🎉 {pct}% off for life, from your first payment.', { pct: r.value }))
        : t('🎉 You have the founding price: 30% off for life.'),
    )
    setCode('')
    myBilling(true)
  }
  return (
    <form onSubmit={redeem} className={`${card} flex flex-col gap-3`}>
      <label htmlFor="promo-code" className={`${label} mb-0 text-[15px] font-extrabold`}>{t('Have a code?')}</label>
      <div className="flex gap-2">
        <input
          id="promo-code"
          className={`${input} min-w-0 flex-1 font-bold uppercase tracking-wide`}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 30))}
          placeholder={t('e.g. NOVEMBER30')}
          autoCapitalize="characters"
          autoComplete="off"
        />
        <button type="submit" disabled={busy || !code} className="h-[50px] flex-none rounded-[12px] bg-hero px-4 text-sm font-bold text-white disabled:opacity-60">
          {busy ? t('Checking…') : t('Redeem')}
        </button>
      </div>
      {ok && <p className="rounded-[12px] bg-ok-soft px-3 py-2.5 text-sm font-semibold text-ok-ink">{ok}</p>}
      {err && <p className={errorBox}>{err}</p>}
    </form>
  )
}
