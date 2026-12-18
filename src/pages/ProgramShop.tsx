import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import { IN_STORE_APP } from '../lib/native'
import { CATEGORIES, type Cover, gel } from '../lib/shop'
import { fmtDate, parseLocalDate } from '../lib/date'
import { supabase } from '../lib/supabase'
import { card, hint, pillOff, pillOn } from '../styles'
import { Bar, Loading, Screen, Segmented, TopBack } from '../ui'
import ShopCover from './ShopCover'
import { Plate, PlateRow } from './AppRating'
import { ProgramRateSheet } from './ProgramRating'

// Program shop, step 2 (119): the list of PockFit's programs for trainees without a coach.
// The iPhone app (Apple rule) shows only free programs and no prices; buying comes in step 4 on the website.
export type ShopRow = {
  id: string; title: string; subtitle: string; cover: Cover; cover_text: string; cover_photo?: string | null; category: string; level: string
  weeks: number; days_per_week: number; checkins: number; price_tetri: number; author_name: string | null
  rating: { avg: number; count: number } | null
}

const priceOf = (p: number) => (p ? gel(p) : t('Free'))

// "My programs" (135): the newest purchase of each program I started or bought
type Mine = {
  purchase_id: string; shop_id: string; title: string; cover: Cover; cover_text: string; cover_photo: string | null; weeks: number
  price_tetri: number; live: boolean; state: 'running' | 'upcoming' | 'bought' | 'finished' | 'stopped'
  start_date: string | null; ended_on: string | null; stopped_at: string | null; done: number; needed: number; week: number; my_stars: number | null
}

export default function ProgramShop() {
  const on = useFeature('program_shop')
  const [rows, setRows] = useState<ShopRow[] | null>(null)
  const [cat, setCat] = useState('all')
  const [mine, setMine] = useState<Mine[]>([])
  // ?tab=mine opens "My programs"
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'mine' ? 'mine' : 'all'
  const [rate, setRate] = useState<Mine | null>(null)

  const loadMine = () => supabase.rpc('my_programs').then(({ data }) => setMine((data as Mine[] | null) ?? []))
  useEffect(() => {
    supabase.rpc('program_shop_list').then(({ data }) => setRows((data as ShopRow[] | null) ?? []))
    loadMine()
  }, [])

  const top = (
    <>
      <TopBack to="/client" />
      <h1 className="big mt-2 text-[30px]">{t('Programs')}</h1>
      <p className="mt-1 text-sm text-hero-mut">{t('Ready programs from PockFit')}</p>
    </>
  )
  if (rows === null) return <Screen top={top}><Loading /></Screen>
  if (!on) return <Screen top={top}><p className={`${card} ${hint}`}>{t('Programs are not open yet.')}</p></Screen>

  const all = IN_STORE_APP ? rows.filter((r) => !r.price_tetri) : rows
  const shown = cat === 'all' ? all : all.filter((r) => r.category === cat)
  const cats = CATEGORIES.filter(([k]) => all.some((r) => r.category === k))

  return (
    <Screen top={top}>
      {mine.length > 0 && (
        <Segmented value={tab} onChange={(v) => setParams(v === 'mine' ? { tab: 'mine' } : {}, { replace: true })}
          options={[{ value: 'all', label: t('All') }, { value: 'mine', label: `${t('Mine')} · ${mine.length}` }]} />
      )}
      {tab === 'mine' && mine.length > 0 ? (
        <MyPrograms rows={mine} onRate={setRate} />
      ) : (<>
      {cats.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          <button type="button" aria-pressed={cat === 'all'} onClick={() => setCat('all')} className={`${cat === 'all' ? pillOn : pillOff} flex-none px-4`}>{t('All')}</button>
          {cats.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={cat === k} onClick={() => setCat(k)} className={`${cat === k ? pillOn : pillOff} flex-none px-4`}>{t(l)}</button>
          ))}
        </div>
      )}
      {shown.length === 0 && <p className={`${card} ${hint}`}>{t('No programs here yet.')}</p>}
      <div className="grid grid-cols-2 gap-3">
        {shown.map((r) => (
          <Link key={r.id} to={`/client/programs/${r.id}`} className="sk-card flex flex-col overflow-hidden rounded-[16px] bg-card active:scale-[0.98]">
            <ShopCover cover={r.cover} text={r.cover_text || r.title} photo={r.cover_photo} className="h-24 rounded-none" />
            <div className="flex flex-1 flex-col gap-0.5 p-3">
              <p className="text-sm font-extrabold leading-snug">{r.title}</p>
              <p className="text-xs text-mut">{t('{n} weeks', { n: r.weeks })} · {t('{n} a week', { n: r.days_per_week })}</p>
              {r.author_name && <p className="truncate text-xs text-mut">{r.author_name}</p>}
              {r.rating && <p className="flex items-center gap-1 text-xs font-bold text-pri-ink"><Plate on size={13} />{r.rating.avg} <span className="font-medium text-mut">({r.rating.count})</span></p>}
              {!IN_STORE_APP && <p className={`mt-auto pt-1 text-sm font-extrabold ${r.price_tetri ? '' : 'text-ok-ink'}`}>{priceOf(r.price_tetri)}</p>}
            </div>
          </Link>
        ))}
      </div>
      </>)}
      {rate && (
        <ProgramRateSheet shop={rate.shop_id} title={rate.title} start={{ can_rate: true, stars: rate.my_stars, comment: null, waiting: null }}
          onClose={() => setRate(null)} onDone={() => { setRate(null); loadMine() }} />
      )}
    </Screen>
  )
}

// "Mine": running / starting later / bought, not started / finished / stopped. The iPhone app shows no price and no
// buy button (Apple rule): a finished paid program there shows only "Finished" and its rating; buying it again is on
// the website ("Buy again · price" opens the program's page, which has the ticks and Flitt).
const GROUPS: [Mine['state'][], string][] = [
  [['running', 'upcoming'], 'Running now'], [['bought'], 'Bought, not started yet'], [['finished', 'stopped'], 'Finished and stopped'],
]

function MyPrograms({ rows, onRate }: { rows: Mine[]; onRate: (r: Mine) => void }) {
  const day = (ymd: string) => fmtDate(parseLocalDate(ymd), { month: 'short', day: 'numeric' })
  const sub = (r: Mine) => {
    switch (r.state) {
      case 'running': return t('Running · week {n} / {weeks}', { n: r.week, weeks: r.weeks })
      case 'upcoming': return t('Starts {date}', { date: day(r.start_date as string) })
      case 'bought': return `${t('Bought')} · ${t('{n} weeks', { n: r.weeks })}`
      case 'finished': return t('Finished {date}', { date: day((r.ended_on ?? r.start_date) as string) })
      default: return t('Stopped {date}', { date: r.stopped_at ? fmtDate(new Date(r.stopped_at), { month: 'short', day: 'numeric' }) : '' })
    }
  }
  // the button on the right
  const action = (r: Mine) => {
    const small = 'flex h-11 flex-none items-center rounded-[12px] px-3.5 text-sm font-extrabold'
    if (r.state === 'bought') return <Link to={`/client/programs/${r.shop_id}`} className={`${small} bg-pri text-on-pri`}>{t('Start')}</Link>
    if (r.state !== 'finished' && r.state !== 'stopped') return null
    if (!r.my_stars && r.state === 'finished') {
      return <button type="button" onClick={() => onRate(r)} className={`${small} bg-pri-soft text-pri-ink`}>{t('Rate')}</button>
    }
    if (!r.live) return null
    if (!r.price_tetri) return <Link to={`/client/programs/${r.shop_id}`} className={`${small} border-[1.5px] border-line`}>{t('Start again')}</Link>
    if (IN_STORE_APP) return null
    return <Link to={`/client/programs/${r.shop_id}`} className={`${small} border-[1.5px] border-line`}>{t('Buy again')} · {gel(r.price_tetri)}</Link>
  }
  // the card opens the program page, except a closed paid program in the iPhone app (the page can't sell it there)
  const opens = (r: Mine) => r.live && !(IN_STORE_APP && r.price_tetri > 0 && (r.state === 'finished' || r.state === 'stopped'))

  return (
    <>
      {GROUPS.map(([states, title]) => {
        const list = rows.filter((r) => states.includes(r.state))
        if (!list.length) return null
        return (
          <div key={title} className="flex flex-col gap-2">
            <p className="text-xs font-bold uppercase tracking-wide text-mut">{t(title)}</p>
            {list.map((r) => {
              const body = (
                <>
                  <ShopCover cover={r.cover} text="" photo={r.cover_photo} className="h-14 w-14 flex-none rounded-[12px] p-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold">{r.title}</span>
                    <span className={`block text-[13px] ${r.state === 'running' ? 'font-bold text-ok-ink' : 'text-mut'}`}>{sub(r)}</span>
                    {r.state === 'running' && (
                      <span className="mt-1.5 block"><Bar pct={(r.done / Math.max(1, r.needed)) * 100} tone="ok" /></span>
                    )}
                    {r.my_stars ? <span className="mt-1 flex items-center gap-1.5 text-xs font-bold text-pri-ink"><PlateRow n={r.my_stars} size={13} />{t('Your rating')}</span> : null}
                  </span>
                </>
              )
              return (
                <div key={r.purchase_id} className={`flex items-center gap-3 rounded-[16px] bg-card p-3 ${r.state === 'stopped' ? 'opacity-80' : ''}`}>
                  {opens(r)
                    ? <Link to={`/client/programs/${r.shop_id}`} className="flex min-w-0 flex-1 items-center gap-3">{body}</Link>
                    : <div className="flex min-w-0 flex-1 items-center gap-3">{body}</div>}
                  {action(r)}
                </div>
              )
            })}
          </div>
        )
      })}
    </>
  )
}
