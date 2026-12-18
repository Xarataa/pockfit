import { type ReactNode, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, avatarUrl } from '../lib/supabase'
import { t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import { LANGUAGES, MODES, type Mode, SPECIALTIES, priceText } from '../lib/market'
import { btn, card, hint, input, pillOff, pillOn } from '../styles'
import { Avatar, BottomSheet, Icon, Loading, Screen, TopBack } from '../ui'
import { myMarketChats } from '../lib/marketChat'

// Find a coach (Update 3, 73 + 79): clients without a coach browse listed coaches. A search box for a
// name, a Filters sheet in groups (sort, location city → area, how they train, price per month,
// specialty, language, rating, woman / man coach) and the picked filters as chips that can be removed
// one by one (Giorgi, 2026-11-10: the old row of pills looked unprofessional). Tap a coach → their page.

export type MarketCoachRow = {
  coach_id: string; full_name: string; headline: string; avatar_path: string | null; city: string | null; mode: Mode | null
  specialties: string[]; languages: string[]; price: string | null; rating: number | null; reviews: number; results: number
  price_from?: number | null; gender?: 'woman' | 'man' | null; joined?: string | null
}

type Sort = 'best' | 'price' | 'reviews' | 'newest'
type Price = '' | 'u80' | '80-150' | '150-250' | '250+'
type Filters = {
  sort: Sort; city: string; area: string; mode: '' | 'online' | 'in_person' | 'both'; price: Price
  spec: string[]; lang: string[]; rating: '' | '4.5' | '4'; gender: '' | 'woman' | 'man'
}
const NONE: Filters = { sort: 'best', city: '', area: '', mode: '', price: '', spec: [], lang: [], rating: '', gender: '' }

const SORTS: [Sort, string][] = [['best', 'Best rated'], ['price', 'Lowest price'], ['reviews', 'Most reviews'], ['newest', 'Newest']]
const PRICES: [Price, string][] = [['u80', 'Under 80 GEL'], ['80-150', '80–150 GEL'], ['150-250', '150–250 GEL'], ['250+', '250+ GEL']]
const RATINGS: ['4.5' | '4', string][] = [['4.5', '4.5+ ★'], ['4', '4+ ★']]

// the coach writes "Tbilisi, Vake": city = before the comma, area = after it
const cityOf = (c: MarketCoachRow) => (c.city ?? '').split(',')[0].trim()
const areaOf = (c: MarketCoachRow) => (c.city ?? '').split(',').slice(1).join(',').trim()
const inPrice = (n: number | null | undefined, p: Price) =>
  !p || (n != null && (p === 'u80' ? n < 80 : p === '80-150' ? n >= 80 && n <= 150 : p === '150-250' ? n > 150 && n <= 250 : n > 250))
const specLabel = (k: string) => t(SPECIALTIES.find((s) => s.key === k)?.label ?? k)
const langLabel = (k: string) => t(LANGUAGES.find((s) => s.key === k)?.label ?? k)
const modeLabel = (m: string) => t(m === 'online' ? 'Online' : m === 'in_person' ? 'In person' : 'Online and in person')

function apply(rows: MarketCoachRow[], f: Filters, q: string) {
  const words = q.trim().toLowerCase()
  const out = rows.filter((c) =>
    (!words || `${c.full_name} ${c.headline}`.toLowerCase().includes(words)) &&
    (!f.city || cityOf(c).toLowerCase() === f.city.toLowerCase()) &&
    (!f.area || areaOf(c).toLowerCase() === f.area.toLowerCase()) &&
    (!f.mode || (f.mode === 'both' ? c.mode === 'both' : c.mode === f.mode || c.mode === 'both')) &&
    inPrice(c.price_from, f.price) &&
    f.spec.every((s) => c.specialties.includes(s)) &&
    (f.lang.length === 0 || f.lang.some((l) => c.languages.includes(l))) &&
    (!f.rating || (c.rating != null && Number(c.rating) >= Number(f.rating))) &&
    (!f.gender || c.gender === f.gender),
  )
  // "Best rated" keeps the server's order (rated first, then the most active)
  if (f.sort === 'price') out.sort((a, b) => (a.price_from ?? 1e9) - (b.price_from ?? 1e9))
  if (f.sort === 'reviews') out.sort((a, b) => b.reviews - a.reviews)
  if (f.sort === 'newest') out.sort((a, b) => (b.joined ?? '').localeCompare(a.joined ?? ''))
  return out
}

const countOn = (f: Filters) =>
  (f.city ? 1 : 0) + (f.area ? 1 : 0) + (f.mode ? 1 : 0) + (f.price ? 1 : 0) + f.spec.length + f.lang.length + (f.rating ? 1 : 0) + (f.gender ? 1 : 0)

export default function FindCoach() {
  const on = useFeature('marketplace')
  const [rows, setRows] = useState<MarketCoachRow[] | null>(null)
  const [f, setF] = useState<Filters>(NONE)
  const [q, setQ] = useState('')
  const [sheet, setSheet] = useState<Filters | null>(null)
  // the client's chats with coaches live in the Chat tab; here only how many, with a link
  const [chatCount, setChatCount] = useState(0)

  useEffect(() => {
    supabase.rpc('market_coaches').then(({ data }) => setRows((data as MarketCoachRow[] | null) ?? []))
    myMarketChats().then((all) => setChatCount(all.length))
  }, [])

  const top = (
    <>
      <TopBack to="/client" />
      <h1 className="big mt-2 text-[30px]">{t('Find a coach')}</h1>
      <p className="mt-1 text-sm text-hero-mut">{t('Coaches on PockFit who take new clients')}</p>
    </>
  )
  if (rows === null) return <Screen top={top}><Loading /></Screen>
  if (!on) return <Screen top={top}><p className={`${card} ${hint}`}>{t('The marketplace is not open yet.')}</p></Screen>

  const shown = apply(rows, f, q)
  const n = countOn(f)

  // the picked filters as removable chips
  const chips: [string, () => void][] = []
  if (f.city) chips.push([`📍 ${f.city}${f.area ? `, ${f.area}` : ''}`, () => setF({ ...f, city: '', area: '' })])
  if (f.mode) chips.push([modeLabel(f.mode), () => setF({ ...f, mode: '' })])
  if (f.price) chips.push([t(PRICES.find((p) => p[0] === f.price)?.[1] ?? ''), () => setF({ ...f, price: '' })])
  f.spec.forEach((s) => chips.push([specLabel(s), () => setF({ ...f, spec: f.spec.filter((x) => x !== s) })]))
  f.lang.forEach((s) => chips.push([langLabel(s), () => setF({ ...f, lang: f.lang.filter((x) => x !== s) })]))
  if (f.rating) chips.push([`${f.rating}+ ★`, () => setF({ ...f, rating: '' })])
  if (f.gender) chips.push([f.gender === 'woman' ? t('Woman coach') : t('Man coach'), () => setF({ ...f, gender: '' })])

  return (
    <Screen top={top}>
      {chatCount > 0 && (
        <Link to="/client/chat?tab=find" className="flex items-center gap-3 rounded-[14px] bg-sec-soft px-3.5 py-2.5 text-sm font-bold text-sec-ink">
          <span aria-hidden="true">💬</span>
          <span className="flex-1">{chatCount === 1 ? t('1 chat with a coach') : t('{n} chats with coaches', { n: chatCount })}</span>
          <span>{t('Open in Chat')} ›</span>
        </Link>
      )}

      {rows.length > 0 && (
        <div className="flex gap-2">
          <input className={`${input} min-w-0 flex-1`} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search by name')} aria-label={t('Search by name')} />
          <button type="button" onClick={() => setSheet(f)} className="flex h-[50px] flex-none items-center gap-2 rounded-[12px] bg-hero px-4 text-sm font-bold text-white">
            <Icon name="search" className="h-4 w-4" />
            {t('Filters')}
            {n > 0 && <span className="rounded-full bg-pri px-1.5 text-xs text-on-pri">{n}</span>}
          </button>
        </div>
      )}

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map(([l, rm]) => (
            <button key={l} type="button" onClick={rm} aria-label={t('Remove filter {name}', { name: l })} className="flex min-h-0 items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 text-[13px] font-bold text-white">
              {l}
              <Icon name="x" className="h-3.5 w-3.5 text-hero-mut" />
            </button>
          ))}
          <button type="button" onClick={() => setF({ ...NONE, sort: f.sort })} className="min-h-0 px-2 py-1.5 text-[13px] font-bold text-pri-ink">{t('Clear all')}</button>
        </div>
      )}

      {rows.length > 0 && (
        <div className="flex items-center justify-between px-1 text-sm">
          <b>{shown.length === 1 ? t('1 coach') : t('{n} coaches', { n: shown.length })}</b>
          <span className="text-mut">{t('Sorted: {how}', { how: t(SORTS.find((s) => s[0] === f.sort)?.[1] ?? '') })}</span>
        </div>
      )}

      {rows.length === 0 && <p className={`${card} ${hint}`}>{t('No coaches are listed yet. Check again soon.')}</p>}
      {rows.length > 0 && shown.length === 0 && <p className={`${card} ${hint}`}>{t('No coaches match. Try another filter.')}</p>}
      {shown.map((c) => {
        const mode = MODES.find((m) => m.value === c.mode)
        const price = priceText(c.price_from, c.price, t('from {n} GEL/month'))
        return (
          <Link key={c.coach_id} to={`/client/find/${c.coach_id}`} className={`${card} flex flex-col gap-2.5`}>
            <div className="flex items-center gap-3">
              <Avatar name={c.full_name || '?'} size={52} src={avatarUrl(c.avatar_path)} />
              <div className="min-w-0 flex-1">
                <b className="block truncate text-[16px]">{c.full_name}</b>
                {c.headline && <span className="block truncate text-sm text-mut">{c.headline}</span>}
              </div>
              {c.rating != null ? (
                <span className="flex-none text-sm font-extrabold text-pri-ink">★ {Number(c.rating).toFixed(1)} <span className="font-semibold text-mut">· {c.reviews}</span></span>
              ) : (
                <span className="flex-none rounded-full bg-sec-soft px-2.5 py-1 text-xs font-extrabold text-sec-ink">{t('New')}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {c.city && <span className="rounded-full bg-field px-2.5 py-1 text-xs font-extrabold text-mut">📍 {c.city}</span>}
              {mode && <span className="rounded-full bg-field px-2.5 py-1 text-xs font-extrabold text-mut">{modeLabel(mode.value)}</span>}
              {c.specialties.slice(0, 3).map((k) => <span key={k} className="rounded-full bg-pri-soft px-2.5 py-1 text-xs font-extrabold text-pri-ink">{specLabel(k)}</span>)}
            </div>
            {(price || c.results > 0) && (
              <p className="text-sm font-bold">
                {price && <>💰 {price}</>}
                {price && c.results > 0 && ' · '}
                {c.results > 0 && <span className="text-mut">{c.results === 1 ? t('1 before & after') : t('{n} before & afters', { n: c.results })}</span>}
              </p>
            )}
          </Link>
        )
      })}

      {sheet && <FilterSheet rows={rows} q={q} start={sheet} onApply={(x) => { setF(x); setSheet(null) }} onClose={() => setSheet(null)} />}
    </Screen>
  )
}

// the Filters sheet: changes stay here until "Show N coaches"
export function FilterSheet({ rows, q, start, onApply, onClose }: { rows: MarketCoachRow[]; q: string; start: Filters; onApply: (f: Filters) => void; onClose: () => void }) {
  const [d, setD] = useState<Filters>(start)
  const count = apply(rows, d, q).length
  // choices from what the listed coaches really have
  const cities = [...new Set(rows.map(cityOf).filter(Boolean))].sort()
  const areas = d.city ? [...new Set(rows.filter((c) => cityOf(c).toLowerCase() === d.city.toLowerCase()).map(areaOf).filter(Boolean))].sort() : []
  const specs = SPECIALTIES.filter((s) => rows.some((r) => r.specialties.includes(s.key)))
  const langs = LANGUAGES.filter((s) => rows.some((r) => r.languages.includes(s.key)))
  const hasGender = rows.some((r) => r.gender)

  const pill = (on: boolean, l: string, act: () => void) => (
    <button key={l} type="button" aria-pressed={on} onClick={act} className={`${on ? pillOn : pillOff}`}>{l}</button>
  )
  const group = (title: string, sub: string, body: ReactNode) => (
    <div className="flex flex-col gap-2.5 border-b border-line pb-4 last:border-b-0">
      <div>
        <p className="text-[16px] font-bold">{title}</p>
        {sub && <p className="text-[13px] text-mut">{sub}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{body}</div>
    </div>
  )
  const toggle = (key: 'spec' | 'lang', v: string) => setD({ ...d, [key]: d[key].includes(v) ? d[key].filter((x) => x !== v) : [...d[key], v] })

  return (
    <BottomSheet title={t('Filters')} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {group(t('Sort by'), '', SORTS.map(([v, l]) => pill(d.sort === v, t(l), () => setD({ ...d, sort: v }))))}
        {cities.length > 0 && group(t('Location'), t('City, then area'), (
          <>
            {cities.map((c) => pill(d.city === c, c, () => setD({ ...d, city: d.city === c ? '' : c, area: '' })))}
            {areas.length > 0 && <div className="flex w-full flex-wrap gap-2 border-l-2 border-line pl-3">{areas.map((a) => pill(d.area === a, a, () => setD({ ...d, area: d.area === a ? '' : a })))}</div>}
          </>
        ))}
        {group(t('How they train'), '', (['online', 'in_person', 'both'] as const).map((m) => pill(d.mode === m, modeLabel(m), () => setD({ ...d, mode: d.mode === m ? '' : m }))))}
        {group(t('Price per month'), t('From the coach\'s "from" price'), PRICES.map(([v, l]) => pill(d.price === v, t(l), () => setD({ ...d, price: d.price === v ? '' : v }))))}
        {specs.length > 0 && group(t('Specialty'), t('Pick one or more'), specs.map((s) => pill(d.spec.includes(s.key), t(s.label), () => toggle('spec', s.key))))}
        {langs.length > 0 && group(t('Language'), '', langs.map((s) => pill(d.lang.includes(s.key), t(s.label), () => toggle('lang', s.key))))}
        {group(t('Rating'), t('From coaches with 3+ reviews'), RATINGS.map(([v, l]) => pill(d.rating === v, l, () => setD({ ...d, rating: d.rating === v ? '' : v }))))}
        {hasGender && group(t('Coach'), t('Some clients prefer a woman or a man coach'), [
          pill(d.gender === 'woman', t('Woman'), () => setD({ ...d, gender: d.gender === 'woman' ? '' : 'woman' })),
          pill(d.gender === 'man', t('Man'), () => setD({ ...d, gender: d.gender === 'man' ? '' : 'man' })),
        ])}
      </div>
      {/* the bar covers the sheet's bottom padding too, so the filters never show under it (Giorgi, 2026-12-05) */}
      <div
        className="sticky z-10 -mx-5 mt-4 flex gap-2 border-t border-line bg-card px-5 pt-3"
        style={{ bottom: 'calc(-1 * max(28px, env(safe-area-inset-bottom)))', marginBottom: 'calc(-1 * max(28px, env(safe-area-inset-bottom)))', paddingBottom: 'max(28px, env(safe-area-inset-bottom))' }}
      >
        <button type="button" onClick={() => setD({ ...NONE, sort: d.sort })} className="h-[50px] flex-none whitespace-nowrap px-2 text-[14px] font-bold text-pri-ink">{t('Clear all')}</button>
        <button type="button" onClick={() => onApply(d)} className={`${btn} min-w-0 flex-1 whitespace-nowrap px-3`}>{count === 1 ? t('Show 1 coach') : t('Show {n} coaches', { n: count })}</button>
      </div>
    </BottomSheet>
  )
}
