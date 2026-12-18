import { themeIcon } from '../lib/theme'
import { type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LEVELS, type Billing } from '../lib/billing'
import { t } from '../lib/i18n'
import { LEGAL } from '../lib/legal'
import { disablePush } from '../lib/push'
import { supabase } from '../lib/supabase'
import { fmtDate } from '../lib/date'
import { btnSecondary, card, list, row } from '../styles'
import { AuthScreen, Chip } from '../ui'

// The App Store / Google Play app (IN_STORE_APP, src/lib/native.ts): Apple and Google don't allow
// prices, pay buttons or "pay on the website" inside the app (mock-up https://claude.ai/artifact/J8GDNJ3K3fTDbLX7UhqPNz).
// So the store app only SHOWS the plan's state; paying happens on www.pockfit.ge, reached through our
// emails. Billing.tsx uses these instead of its normal parts when IN_STORE_APP is on. The website never does.

const day = (iso: string | null) => (iso ? fmtDate(new Date(iso), { day: 'numeric', month: 'long' }) : '—')

// the banner on the Clients screen: the state only, no buttons
export function StoreBanner({ b }: { b: Billing }) {
  const box = 'mt-4 flex items-center gap-3 rounded-[14px] bg-white/10 p-3'
  const line = (icon: string, title: string, sub: string, danger = false) => (
    <div className={danger ? 'mt-4 flex items-center gap-3 rounded-[14px] bg-pri-soft p-3 text-ink' : box}>
      <span aria-hidden="true" className="text-xl">{icon}</span>
      <span className="min-w-0 flex-1 text-sm"><b className={`block ${danger ? 'text-danger' : ''}`}>{title}</b><span className={danger ? '' : 'text-hero-mut'}>{sub}</span></span>
    </div>
  )
  if (b.state === 'trial') {
    const n = b.daysLeft ?? 0
    return line(n <= 3 ? '⏳' : '🎁', n === 1 ? t('1 day left in your free trial') : t('{n} days left in your free trial', { n }), t('Everything is open.'))
  }
  if (b.state === 'past_due') return line('💳', t('Your card payment failed'), t('We emailed you the details.'), true)
  if (b.state === 'cancelled') return line('📅', t('Your plan ends on {date}', { date: day(b.endsAt) }), t('After that the coach screens lock. Nothing is deleted.'))
  if (b.state === 'free' && b.endsAt) return line('🎁', t('Free until {date}', { date: day(b.endsAt) }), t('A gift from PockFit.'))
  return null
}

// Settings → My plan: status rows only. The card (change, remove) and cancelling live only on the website
// (Settings → Billing), reached through the payment emails (Giorgi, 2026-11-21).
function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className={`${row} justify-between text-sm`}>
      <span className="text-mut">{k}</span>
      <span className="text-right font-semibold tabular-nums">{v}</span>
    </div>
  )
}

export function StoreBillingView({ b }: { b: Billing }) {
  const lvl = b.paidLevel ?? b.level
  const levelName = t('Level {n}', { n: Math.min(LEVELS.length, Math.max(1, lvl)) })
  const cycle = (b.nextPlan ?? b.plan) === 'yearly' ? t('Yearly') : t('Monthly')

  let title = ''
  let chip: ReactNode = null
  let rows: ReactNode = null
  if (b.state === 'trial') {
    title = t('{n} days left in your free trial', { n: b.daysLeft ?? 0 })
    chip = <Chip tone="sec">{t('Free trial')}</Chip>
    rows = <>
      <Row k={t('Trial ends')} v={day(b.endsAt)} />
      <Row k={t('Active clients')} v={b.activeClients} />
    </>
  } else if (b.state === 'active') {
    title = `PockFit Coach · ${levelName}`
    chip = <Chip tone="ok">{t('Active')}</Chip>
    rows = <>
      <Row k={t('Plan')} v={cycle} />
      <Row k={t('Next payment')} v={day(b.endsAt)} />
      <Row k={t('Active clients')} v={b.activeClients} />
    </>
  } else if (b.state === 'cancelled') {
    title = t('Your plan ends on {date}', { date: day(b.endsAt) })
    chip = <Chip tone="warn">{t('Cancelled')}</Chip>
    rows = <>
      <Row k={t('Paid until')} v={day(b.endsAt)} />
      <Row k={t('After that')} v={t('Coach screens lock, nothing is deleted')} />
    </>
  } else if (b.state === 'past_due') {
    title = t('We could not charge your card')
    chip = <Chip tone="danger">{t('Card failed')}</Chip>
    rows = <>
      <Row k={t('Locks on')} v={t('{date} (in {n} days)', { date: day(b.endsAt), n: b.daysLeft ?? 0 })} />
    </>
  } else if (b.state === 'locked') {
    title = t("Your plan isn't active right now")
    chip = <Chip tone="warn">{t('Not active')}</Chip>
    rows = <Row k={t('Active clients')} v={b.activeClients} />
  } else {
    title = b.endsAt ? t('Free until {date}', { date: day(b.endsAt) }) : t('Free forever')
    chip = <Chip tone="ok">{t('Free')}</Chip>
    rows = <>
      <Row k={t('Why')} v={t('Gift from PockFit')} />
      <Row k={t('Active clients')} v={b.activeClients} />
    </>
  }
  return (
    <>
      <section className={`${card} flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[17px] font-extrabold">{title}</h2>
          {chip}
        </div>
        <div className={`${list} -mx-1 bg-transparent`}>{rows}</div>
      </section>
      {b.state === 'active' && <p className="px-1 text-[13px] leading-snug text-mut">{t('We email you a few days before each payment.')}</p>}
    </>
  )
}

// shown instead of the coach screens when the plan isn't active: calm, no pay buttons
export function StoreLocked() {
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
          <h1 className="big mt-6 text-[30px] leading-tight">{t("Your plan isn't active right now")}</h1>
          <p className="mt-1.5 text-sm text-hero-mut">{t('Your clients and all their data are safe. Nothing is deleted.')}</p>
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
        <div className="grid grid-cols-2 gap-2">
          <Link to="/coach/programs" className={btnSecondary}>{t('My library')}</Link>
          <Link to="/coach/settings" className={btnSecondary}>{t('My profile')}</Link>
        </div>
        <div className={`${card} text-sm`}>
          <b className="block">{t('Have a question?')}</b>
          <span className="text-mut">{t('Write to us:')} </span>
          <a href={`mailto:${LEGAL.email}`} className="font-bold text-ink">{LEGAL.email}</a>
        </div>
        <button type="button" onClick={logout} className="h-11 font-bold text-mut">{t('Log out')}</button>
      </div>
    </AuthScreen>
  )
}
