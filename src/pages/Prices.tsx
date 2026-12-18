import { t } from '../lib/i18n'
import { LEGAL, PRICE_LEVELS } from '../lib/legal'
import { list } from '../styles'
import { LegalShell } from './LegalPage'

// Public price list for coaches (/prices), from docs/BILLING_PLAN.md section 2a. Payment companies ask
// to see prices on the website. Trainees never pay.
const gel = (n: number) => `${n.toFixed(2)} ₾`

export default function Prices() {
  return (
    <LegalShell title={t('Prices')}>
      <p className="px-1 text-[15px] leading-relaxed text-mut">
        {t('PockFit is free for trainees. Coaches pay by the number of active clients, after a {days}-day free trial. Prices are in lari and are final: nothing is added at checkout.', { days: LEGAL.trialDays })}
      </p>
      <div className={list}>
        {PRICE_LEVELS.map((p) => (
          <section key={p.level} className="border-b border-line px-4 py-3.5 last:border-b-0">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-extrabold">{t('{n} clients', { n: p.clients })}</h2>
              <p className="text-lg font-extrabold tabular-nums">{gel(p.monthly)} <span className="text-sm font-bold text-mut">{t('a month')}</span></p>
            </div>
            <p className="mt-1 text-sm text-mut">
              {t('Yearly: {price} (you save {save})', { price: gel(p.yearly), save: gel(p.monthly * 12 - p.yearly) })}
            </p>
          </section>
        ))}
      </div>
      <ul className="flex list-disc flex-col gap-1.5 pl-6 text-sm leading-relaxed text-mut">
        <li>{t('Active clients = active and paused clients. Exactly 10, 30 or 50 clients stay on the lower level.')}</li>
        <li>{t('Plans renew automatically until you cancel. Cancel any time in the app.')}</li>
        <li>{t('Your level changes only at the next payment, never in the middle of a month.')}</li>
        <li>{t('The {days}-day free trial starts when your coach account is approved, with no card. You pay by Visa or Mastercard through Flitt (TBC Bank) only when you choose a plan.', { days: LEGAL.trialDays })}</li>
      </ul>
    </LegalShell>
  )
}
