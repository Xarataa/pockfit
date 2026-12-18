import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { lang, t } from '../lib/i18n'
import { LEGAL, type LegalDoc } from '../lib/legal'
import { fmtDate, parseLocalDate } from '../lib/date'
import { list } from '../styles'
import { Icon } from '../ui'
import { BusinessDetails, CardLogos } from '../CardLogos'
import { IN_STORE_APP } from '../lib/native'

// The public legal pages (/terms, /privacy, /refund, /cookies, /prices) in the app's language. They are
// open without logging in (payment companies and visitors read them). The texts live in src/legal/*.ts.
const ALL_LINKS: [string, string][] = [['/terms', 'Terms'], ['/privacy', 'Privacy'], ['/refund', 'Refunds'], ['/cookies', 'Cookies'], ['/prices', 'Prices']]
const LINKS = ALL_LINKS.filter(([to]) => !(IN_STORE_APP && to === '/prices')) // the store app shows no prices

export function LegalShell({ title, children }: { title: string; children: ReactNode }) {
  const nav = useNavigate()
  const here = useLocation().pathname
  const updated = fmtDate(parseLocalDate(LEGAL.updated), { year: 'numeric', month: 'long', day: 'numeric' })
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-page px-4 pb-8 pt-4">
      <div className="-ml-2 flex items-center gap-1">
        <button type="button" onClick={() => nav(-1)} aria-label={t('Back')} className="flex h-11 w-11 items-center justify-center rounded-full">
          <Icon name="back" className="h-6 w-6" />
        </button>
        <h1 className="text-xl font-extrabold">{title}</h1>
      </div>
      {children}
      <p className="px-1 text-xs text-mut">{t('Last updated: {date}', { date: updated })}</p>
      {/* who sells and how to reach us, on every legal page */}
      <p className="px-1 text-xs leading-relaxed text-mut">
        <b>{LEGAL.appName}</b> · <BusinessDetails />
      </p>
      {!IN_STORE_APP && <CardLogos className="px-1" />}
      <p className="px-1 text-sm">
        {LINKS.filter(([to]) => to !== here).map(([to, label], i) => (
          <span key={to}>
            {i > 0 && <span className="text-mut"> · </span>}
            <Link to={to} className="text-mut underline">{t(label)}</Link>
          </span>
        ))}
      </p>
      <Link to="/login" className="px-1 text-sm text-mut underline">{t('Go to log in')}</Link>
    </div>
  )
}

export default function LegalPage({ en, ka, ru }: { en: LegalDoc; ka: LegalDoc; ru?: LegalDoc }) {
  const doc = lang === 'ka' ? ka : lang === 'ru' && ru ? ru : en
  return (
    <LegalShell title={doc.title}>
      {/* the Russian text is a translation, not lawyer-checked: the Georgian and English ones count */}
      {doc === ru && <p className="px-1 text-xs leading-relaxed text-mut">{t('This page is a translation for convenience. If it differs, the Georgian and English versions count.')}</p>}
      <p className="px-1 text-[15px] leading-relaxed text-mut">{doc.intro}</p>
      <div className={list}>
        {doc.sections.map((s) => (
          <section key={s.title} className="border-b border-line px-4 py-3.5 last:border-b-0">
            <h2 className="font-extrabold">{s.title}</h2>
            {s.text.map((p, i) => (
              <p key={i} className="mt-1.5 text-sm leading-relaxed text-mut">{p}</p>
            ))}
          </section>
        ))}
      </div>
    </LegalShell>
  )
}
