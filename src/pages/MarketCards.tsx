import { t } from '../lib/i18n'
import { LANGUAGES, type Listing, MODES, type Result, SPECIALTIES, priceText, resultUrl } from '../lib/market'
import { card, hint } from '../styles'

// Marketplace parts of a coach's page (Update 3): the listing details and the swipeable before & afters.
// Used on the coach's own preview now, and on the page clients open from Find a coach (part 2).

export function ListingInfo({ l }: { l: Listing }) {
  const mode = MODES.find((m) => m.value === l.mode)
  const langs = l.languages.map((k) => t(LANGUAGES.find((x) => x.key === k)?.label ?? k))
  return (
    <div className={`${card} flex flex-col gap-2.5`}>
      <div className="flex flex-wrap gap-1.5">
        {l.city && <span className="rounded-full bg-field px-2.5 py-1 text-xs font-extrabold text-mut">📍 {l.city}</span>}
        {mode && <span className="rounded-full bg-field px-2.5 py-1 text-xs font-extrabold text-mut">{t(mode.value === 'both' ? 'Online and in person' : mode.label)}</span>}
        {langs.length > 0 && <span className="rounded-full bg-field px-2.5 py-1 text-xs font-extrabold text-mut">💬 {langs.join(', ')}</span>}
      </div>
      {l.specialties.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {l.specialties.map((k) => <span key={k} className="rounded-full bg-pri-soft px-2.5 py-1 text-xs font-extrabold text-pri-ink">{t(SPECIALTIES.find((x) => x.key === k)?.label ?? k)}</span>)}
        </div>
      )}
      {(l.price || l.price_from) && <p className="text-sm font-bold">💰 {priceText(l.price_from, l.price, t('from {n} GEL/month'))}</p>}
    </div>
  )
}

export function ResultsStrip({ results, coachFirst }: { results: Result[]; coachFirst: string }) {
  const shown = results.filter((r) => !r.hidden)
  if (shown.length === 0) return null
  return (
    <div className={`${card} flex flex-col gap-2.5`}>
      <p className="big text-[19px]">{t('Results')}</p>
      <div className="-mx-1 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-1 pb-1">
        {shown.map((r) => (
          <figure key={r.id} className="m-0 flex w-[78%] flex-none snap-start flex-col gap-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              {[[r.before_path, 'Before'], [r.after_path, 'After']].map(([p, l]) => (
                <span key={l} className="relative block aspect-[3/4] overflow-hidden rounded-[12px] bg-field">
                  <img src={resultUrl(p)} alt={t(l)} loading="lazy" className="h-full w-full object-cover" />
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-hero/75 px-2 py-0.5 text-[11px] font-extrabold text-white">{t(l)}</span>
                </span>
              ))}
            </div>
            <figcaption className="text-sm font-extrabold">{r.caption}<span className="block text-xs font-semibold text-mut">{r.client_name || t('Client')}</span></figcaption>
          </figure>
        ))}
      </div>
      <p className={hint}>{t('Posted by {name} with each client\'s permission.', { name: coachFirst })}</p>
    </div>
  )
}
