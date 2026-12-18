import { type ReactNode, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { t } from '../lib/i18n'
import { IN_STORE_APP } from '../lib/native'
import { openProgramPay } from '../lib/pay'
import { AGREE_VERSION, LEVELS, type Cover, type MyRating, type MyShop, TICK_ACCESS, TICK_RISK, gel, loadMyRating } from '../lib/shop'
import { avatarUrl, supabase } from '../lib/supabase'
import { addDays, fmtDate, localDate, parseLocalDate } from '../lib/date'
import { btn, btnSecondary, card, errorBox, hint, pillOff, pillOn } from '../styles'
import { Avatar, BottomSheet, Icon, Loading, Screen, TopBack } from '../ui'
import ShopCover from './ShopCover'
import { PlateRow } from './AppRating'
import { ProgramRateSheet } from './ProgramRating'

// Program shop (119, 128, 131): one program's page. Free programs: tick the agreement → Start → today or next Monday
// (mock-up marketing/mockups/shop-start.png). Paid (website only, mock-up shop-buy.png): both ticks → Buy → Flitt's
// page → back here with ?paid=1 → "Paid · when do we start?"; a bought one waits here as "Bought · Start".
// The iPhone app never shows a price, the paid tick or a buy button (Apple rule); a bought program can be started there.
type Purchase = { id: string; status: 'pending' | 'paid' | 'failed'; paid_at: string | null; price_tetri: number; started: boolean }
type Program = {
  id: string; title: string; subtitle: string; cover: Cover; cover_text: string; cover_photo: string | null; level: string; weeks: number
  days_per_week: number; checkins: number; price_tetri: number; who_for: string; risks: string; about: string
  nutrition: string; author_name: string | null; author_photo: string | null
  rating: { avg: number; count: number } | null
  days: { name: string; exercises: number; rest?: boolean; week?: number | null }[]
  reviews: { stars: number; comment: string; name: string }[]
}

export default function ShopProgram() {
  const { id } = useParams()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  // my newest purchase of this program (pending, paid, failed)
  const [buy, setBuy] = useState<Purchase | null>(null)
  // just back from Flitt and paid: the start sheet shows "Paid"
  const [justPaid, setJustPaid] = useState(false)
  const [p, setP] = useState<Program | null | undefined>(undefined)
  // my newest shop program (running, starting later, finished, stopped) or null
  const [mine, setMine] = useState<MyShop | null>(null)
  const [tick1, setTick1] = useState(false)
  const [tick2, setTick2] = useState(false)
  // the sheets: "Stop X and start Y?" → "When do we start?"; "Stop this program?" for the running one
  const [sheet, setSheet] = useState<'replace' | 'day' | 'stop' | 'rate' | null>(null)
  // my plates for this program (135): only once I started it
  const [myRate, setMyRate] = useState<MyRating | null>(null)
  const [replace, setReplace] = useState(false)
  const [startOn, setStartOn] = useState(localDate())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    const run = async () => {
      const [{ data }, { data: m }, { data: b }, r] = await Promise.all([
        supabase.rpc('program_shop_page', { shop: id }), supabase.rpc('my_shop_program'), supabase.rpc('my_program_purchase', { shop: id }),
        loadMyRating(id as string),
      ])
      setMyRate(r)
      setP((data as Program | null) ?? null)
      const my = (m as MyShop | null) ?? null
      setMine(my)
      let pur = (b as Purchase | null) ?? null
      setBuy(pur)
      // back from Flitt's page (api/flitt.js sends ?paid=1 or ?paid=0)
      const paid = params.get('paid')
      if (paid === null) return
      setParams({}, { replace: true })
      if (paid === '0') return setErr(t('The payment did not go through. Nothing was charged. Try again.'))
      // Flitt's answer may come a moment after the page: look again a few times
      for (let i = 0; i < 6 && pur?.status !== 'paid'; i++) {
        await new Promise((r) => setTimeout(r, 1500))
        const { data: b2 } = await supabase.rpc('my_program_purchase', { shop: id })
        pur = (b2 as Purchase | null) ?? null
        setBuy(pur)
      }
      if (pur?.status !== 'paid' || pur.started) return
      setJustPaid(true)
      setStartOn(localDate())
      const running = my && (my.state === 'running' || my.state === 'upcoming') ? my : null
      setReplace(false)
      setSheet(running ? 'replace' : 'day')
    }
    run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const top = <TopBack to="/client/programs" title={p?.title ?? ''} />
  if (p === undefined) return <Screen top={top}><Loading /></Screen>
  if (p === null) return <Screen top={top}><p className={`${card} ${hint}`}>{t('This program is not available.')}</p></Screen>

  const level = LEVELS.find(([k]) => k === p.level)?.[1] ?? p.level
  const today = localDate()
  // next Monday (a Monday today = the Monday after)
  const dow = parseLocalDate(today).getDay()
  const monday = addDays(today, (8 - dow) % 7 || 7)
  const day = (ymd: string) => fmtDate(parseLocalDate(ymd), { weekday: 'long', month: 'short', day: 'numeric' })
  const free = p.price_tetri === 0
  // all the workouts (129-130): workout days × weeks; a week-by-week program repeats its built weeks up to its weeks
  const workDays = p.days.filter((d) => !d.rest && d.exercises > 0)
  const builtWeeks = Math.max(0, ...p.days.map((d) => d.week ?? 0))
  const workoutsNeeded = workDays.length * (builtWeeks > 0 ? Math.ceil(Math.max(1, p.weeks) / builtWeeks) : Math.max(1, p.weeks))
  // another shop program runs (or starts later): ask before stopping it
  const other = mine && (mine.state === 'running' || mine.state === 'upcoming') && mine.shop_id !== p.id ? mine : null
  // this program is mine and runs (or starts later)
  const isMine = mine && (mine.state === 'running' || mine.state === 'upcoming') && mine.shop_id === p.id ? mine : null

  const tapStart = () => {
    setErr('')
    setStartOn(today)
    setReplace(false)
    setSheet(other ? 'replace' : 'day')
  }

  // I did (or stopped) this paid program before: buying it again (135)
  const again = !!mine && mine.shop_id === p.id && (mine.state === 'finished' || mine.state === 'stopped')

  // a bought program waiting to be started (131)
  const bought = buy?.status === 'paid' && !buy.started ? buy : null

  const start = async () => {
    setBusy(true)
    setErr('')
    const { error } = bought
      ? await supabase.rpc('start_bought_program', { p_purchase: bought.id, p_start: startOn, p_replace: replace })
      : await supabase.rpc('start_free_program', { shop: p.id, p_start: startOn, p_agree_version: AGREE_VERSION, p_replace: replace })
    setBusy(false)
    if (error) {
      setSheet(null)
      return setErr(error.message.startsWith('Another program') ? t('Another program is running. Reload the page and try again.') : t('Could not start. Check net and tap again.'))
    }
    nav('/client')
  }

  // Buy: a pending purchase with both ticks saved, then Flitt's page (the server reads the price)
  const pay = async () => {
    setBusy(true)
    setErr('')
    const { data, error } = await supabase.rpc('begin_program_purchase', { shop: p.id, p_agree_version: AGREE_VERSION })
    if (error || !data) {
      setBusy(false)
      return setErr(error?.message === 'You already have this program.' ? t('You already have this program.') : t('Could not open the payment page. Try again.'))
    }
    const e = await openProgramPay(data as string)
    setBusy(false)
    if (e) setErr(e)
  }

  const stop = async () => {
    setBusy(true)
    setErr('')
    const { error } = await supabase.rpc('stop_my_program')
    setBusy(false)
    setSheet(null)
    if (error) return setErr(t('Could not stop. Check net and tap again.'))
    const { data: m } = await supabase.rpc('my_shop_program')
    setMine((m as MyShop | null) ?? null)
  }

  // an agreement tick: the whole text is the tap area
  const tickBox = (on: boolean, set: (v: boolean) => void, text: ReactNode) => (
    <label className="flex cursor-pointer gap-3 rounded-[12px] bg-field p-3">
      <input type="checkbox" className="sr-only" checked={on} onChange={(e) => set(e.target.checked)} />
      <span aria-hidden className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-[7px] ${on ? 'bg-pri text-on-pri' : 'border-2 border-line2 bg-card text-transparent'}`}>
        <Icon name="check" className="h-4 w-4" strokeWidth={3.2} />
      </span>
      <span className="text-[13px] leading-snug">{text}</span>
    </label>
  )
  const keepsText = (a: MyShop) => a.price_tetri > 0
    ? t('the plan of „{a}". A paid program can not be opened again, and there is no refund.', { a: a.title })
    : t('the plan of „{a}". It is free, so you can start it again later.', { a: a.title })
  const staysBox = (a: MyShop) => (
    <div className="rounded-[12px] bg-field p-3 text-sm">
      <p><b>{t('Stays:')}</b> {t('your workouts, weights and records in Progress.')}</p>
      <p className="mt-1"><b>{t('Closes:')}</b> {keepsText(a)}</p>
    </div>
  )
  const section = (title: string, text: string) => text.trim() && (
    <div className={card}>
      <p className="font-extrabold">{t(title)}</p>
      <p className="mt-1 whitespace-pre-line text-sm text-mut">{text}</p>
    </div>
  )

  return (
    <Screen top={top}>
      <ShopCover cover={p.cover} text={p.cover_text || p.title} photo={p.cover_photo} className="h-44" big />
      <div className={`${card} flex flex-col gap-3`}>
        <div>
          <p className="big text-[22px] leading-tight">{p.title}</p>
          {p.subtitle && <p className={hint}>{p.subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          {/* rating: the app's plates, not stars (shown from 3 ratings up) */}
          <Avatar name={p.author_name ?? 'PockFit'} src={avatarUrl(p.author_photo)} size={36} />
          <div>
            <p className="text-sm font-extrabold">{p.author_name || 'PockFit'}</p>
            <p className="text-xs text-mut">{t('Program author')}</p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-[12px] bg-field py-2"><p className="font-extrabold">{p.weeks}</p><p className="text-xs text-mut">{t('Weeks')}</p></div>
          <div className="rounded-[12px] bg-field py-2"><p className="font-extrabold">{p.days_per_week}</p><p className="text-xs text-mut">{t('Days a week')}</p></div>
          <div className="rounded-[12px] bg-field py-2"><p className="text-sm font-extrabold leading-6">{t(level)}</p><p className="text-xs text-mut">{t('Level')}</p></div>
        </div>
        {p.checkins > 0 && (
          <div className="rounded-[12px] bg-ok-soft px-3 py-2">
            <p className="text-sm font-extrabold text-ok-ink">{t('{n} check-ins with {name}', { n: p.checkins, name: (p.author_name || 'PockFit').split(' ')[0] })}</p>
            <p className="text-xs text-ink">{t('Write to the author from Chat, whenever you need. Each check-in is one conversation. The author answers you themselves.')}</p>
          </div>
        )}
        {p.rating && (
          <div className="flex items-center gap-2">
            <PlateRow n={Math.round(p.rating.avg)} size={20} />
            <p className="text-sm font-bold text-pri-ink">{p.rating.avg} <span className="font-medium text-mut">· {t('{n} ratings', { n: p.rating.count })}</span></p>
          </div>
        )}
      </div>

      {section('What you get', p.about)}
      {section('Who it is for', p.who_for)}
      {section('Risks and injuries', p.risks)}
      {section('Nutrition guide', p.nutrition)}

      {p.days.length > 0 && <WeekDays days={p.days} weeks={p.weeks} />}

      {p.reviews.length > 0 && (
        <div className={`${card} flex flex-col gap-3`}>
          <p className="font-extrabold">{t('Reviews')}</p>
          {p.reviews.map((r, i) => (
            <div key={i}>
              <p className="flex items-center gap-2 text-sm font-bold">{r.name} <PlateRow n={r.stars} size={14} /></p>
              <p className="text-sm text-mut">{r.comment}</p>
            </div>
          ))}
        </div>
      )}

      {myRate?.can_rate && (
        <div className={`${card} flex items-center gap-3`}>
          <div className="min-w-0 flex-1">
            <p className="font-extrabold">{t('Your rating')}</p>
            {myRate.stars ? <div className="mt-1"><PlateRow n={myRate.stars} size={18} /></div> : <p className={hint}>{t('Not rated yet')}</p>}
            {myRate.waiting && <p className="mt-1 text-xs text-mut">{t('Your comment shows after PockFit checks it.')}</p>}
          </div>
          <button type="button" onClick={() => setSheet('rate')} className="flex h-11 flex-none items-center rounded-[12px] bg-pri-soft px-4 text-sm font-extrabold text-pri-ink">
            {myRate.stars ? t('Change') : t('Rate')}
          </button>
        </div>
      )}

      {isMine ? (
        // my running program: where it stands + Stop
        <div className={`${card} flex flex-col gap-3`}>
          <p className="text-sm font-extrabold text-ok-ink">
            {isMine.state === 'upcoming' ? t('Starts {date}', { date: day(isMine.start_date) }) : t('Running · week {n} / {weeks}', { n: isMine.week, weeks: isMine.weeks })}
          </p>
          <div className="h-2 rounded-full bg-field">
            <div className="h-2 rounded-full bg-ok" style={{ width: `${isMine.state === 'upcoming' ? 0 : Math.round((isMine.done / Math.max(1, isMine.needed)) * 100)}%` }} />
          </div>
          <p className={hint}>{t('{done} of {n} workouts done. It ends when you finish the last one.', { done: isMine.done, n: isMine.needed })}</p>
          <Link to="/client" className={btn}>{t('Open Today')}</Link>
          <button type="button" onClick={() => { setErr(''); setSheet('stop') }} className={`${btnSecondary} text-danger`}>{t('Stop this program')}</button>
          {err && <p className={errorBox}>{err}</p>}
        </div>
      ) : bought ? (
        // bought, not started yet (131)
        <div className={`${card} flex flex-col gap-3`}>
          <p className="text-sm font-extrabold text-ok-ink">
            {IN_STORE_APP || !bought.paid_at ? t('Bought') : t('Bought · {date} · {price}', { date: fmtDate(new Date(bought.paid_at), { month: 'short', day: 'numeric' }), price: gel(bought.price_tetri) })}
          </p>
          <p className={hint}>{t('Start when you are ready. {n} workouts at your own pace.', { n: workoutsNeeded })}</p>
          <button type="button" onClick={tapStart} className={btn}>{t('Start')}</button>
          {err && <p className={errorBox}>{err}</p>}
        </div>
      ) : (
        <div className={`${card} flex flex-col gap-3`}>
          {(free || !IN_STORE_APP) && (
            <p className={`text-xl font-extrabold ${free ? 'text-ok-ink' : ''}`}>{free ? t('Free') : gel(p.price_tetri)}
              <span className="ml-2 text-sm font-semibold text-mut">{free ? t('{n} weeks · at your own pace', { n: p.weeks }) : t('one-time · {n} workouts', { n: workoutsNeeded })}</span>
            </p>
          )}
          {free ? (
            <>
              {tickBox(tick1, setTick1, t(TICK_RISK))}
              <button type="button" disabled={!tick1} onClick={tapStart} className={`${btn} disabled:opacity-40`}>{t('Start')}</button>
              <p className={hint}>{tick1 ? t('Training at your own risk. This is not medical advice.') : t('Tick the box to start.')}</p>
            </>
          ) : IN_STORE_APP ? (
            <p className={hint}>{t('This program is not available in the app.')}</p>
          ) : (
            <>
              <p className="rounded-[12px] bg-field p-3 text-xs leading-snug text-mut">
                {t('One-time payment · {n} workouts at your own pace, from the day you choose · after the last workout the program closes · no refunds · training at your own risk, not medical advice.', { n: workoutsNeeded })}
              </p>
              {tickBox(tick1, setTick1, t(TICK_RISK))}
              {tickBox(tick2, setTick2, <>{t(TICK_ACCESS)} <Link to="/terms" className="font-bold text-pri-ink underline">{t('Terms and Conditions')}</Link>.</>)}
              <button type="button" disabled={!tick1 || !tick2 || busy} onClick={pay} className={`${btn} disabled:opacity-40`}>
                {busy ? t('Opening…') : `${again ? t('Buy again') : t('Buy')} · ${gel(p.price_tetri)}`}
              </button>
              <p className={`${hint} text-center`}>{tick1 && tick2 ? t('Payment by Flitt · Visa / Mastercard') : t('Tick both boxes to buy.')}</p>
            </>
          )}
          {err && <p className={errorBox}>{err}</p>}
        </div>
      )}

      {sheet === 'replace' && other && (
        <BottomSheet title={t('Stop „{a}" and start „{b}"?', { a: other.title, b: p.title })} onClose={() => setSheet(null)}>
          <div className="flex flex-col gap-3">
            <p className="text-sm text-mut">
              {other.state === 'upcoming'
                ? t('„{a}" starts {date}. Only one program runs at a time.', { a: other.title, date: day(other.start_date) })
                : t('„{a}" is on week {n} / {weeks}. Only one program runs at a time.', { a: other.title, n: other.week, weeks: other.weeks })}
            </p>
            {staysBox(other)}
            <button type="button" onClick={() => { setReplace(true); setSheet('day') }} className="flex h-12 items-center justify-center rounded-[14px] bg-danger font-extrabold text-white">{t('Stop and start')}</button>
            <button type="button" onClick={() => setSheet(null)} className={btnSecondary}>{t('No, stay on „{a}"', { a: other.title })}</button>
          </div>
        </BottomSheet>
      )}

      {sheet === 'day' && (
        <BottomSheet title={t('When do we start?')} sub={`${p.title} · ${t('{n} workouts', { n: workoutsNeeded })}`} onClose={() => setSheet(null)}>
          <div className="flex flex-col gap-2">
            {justPaid && (
              <p className="inline-flex items-center gap-1.5 self-start rounded-full bg-ok-soft px-3 py-1 text-sm font-extrabold text-ok-ink">
                <Icon name="check" className="h-4 w-4" strokeWidth={3} />{IN_STORE_APP ? t('Paid') : `${t('Paid')} · ${gel(bought?.price_tetri ?? p.price_tetri)}`}
              </p>
            )}
            {([[today, t('Today'), `${day(today)} · ${t('day 1 today')}`], [monday, t('Next Monday'), day(monday)]] as [string, string, string][]).map(([v, l, sub]) => (
              <button key={v} type="button" aria-pressed={startOn === v} onClick={() => setStartOn(v)}
                className={`flex min-h-16 items-center gap-3 rounded-[14px] border-2 px-3.5 py-2 text-left ${startOn === v ? 'border-pri bg-pri-soft' : 'border-line bg-card'}`}>
                <span className={`flex h-6 w-6 flex-none items-center justify-center rounded-full border-2 ${startOn === v ? 'border-pri bg-card' : 'border-line2'}`}>
                  {startOn === v && <span className="h-3 w-3 rounded-full bg-pri" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-extrabold">{l}</span>
                  <span className="block text-sm text-mut">{sub}</span>
                </span>
              </button>
            ))}
            <p className="rounded-[12px] bg-field p-3 text-xs text-mut">
              {t('No rush: missed a day? You go on with the next workout. The program ends when you finish its last workout.')}
            </p>
            <button type="button" disabled={busy} onClick={start} className={btn}>{busy ? t('Saving…') : t('Start')}</button>
            <button type="button" onClick={() => setSheet(null)} className="h-11 text-sm font-bold text-mut">{bought ? t('Later') : t('Cancel')}</button>
          </div>
        </BottomSheet>
      )}

      {sheet === 'rate' && (
        <ProgramRateSheet shop={p.id} title={p.title} start={myRate} onClose={() => setSheet(null)}
          onDone={() => { setSheet(null); loadMyRating(p.id).then(setMyRate) }} />
      )}

      {sheet === 'stop' && isMine && (
        <BottomSheet title={t('Stop „{a}"?', { a: isMine.title })} onClose={() => setSheet(null)}>
          <div className="flex flex-col gap-3">
            {staysBox(isMine)}
            <button type="button" disabled={busy} onClick={stop} className="flex h-12 items-center justify-center rounded-[14px] bg-danger font-extrabold text-white">{t('Stop the program')}</button>
            <button type="button" onClick={() => setSheet(null)} className={btnSecondary}>{t('Cancel')}</button>
          </div>
        </BottomSheet>
      )}
    </Screen>
  )
}

// "Workout days": pick a week, see its days (names only). A repeating program shows the same week each time;
// a week-by-week program repeats its built weeks up to the page's weeks (130). Giorgi 2026-11-28, mock-up week-list-solo-today.png A.
function WeekDays({ days, weeks }: { days: Program['days']; weeks: number }) {
  const [wk, setWk] = useState(1)
  const built = Math.max(0, ...days.map((d) => d.week ?? 0))
  const n = Math.max(1, weeks)
  const shown = built > 0 ? days.filter((d) => d.week === ((wk - 1) % built) + 1) : days
  return (
    <div className={`${card} flex flex-col gap-3`}>
      <p className="font-extrabold">{t('Workout days')}</p>
      {n > 1 && (
        <div role="group" aria-label={t('Week')} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {Array.from({ length: n }, (_, i) => i + 1).map((w) => (
            <button key={w} type="button" aria-pressed={wk === w} onClick={() => setWk(w)} className={`${wk === w ? pillOn : pillOff} flex-none px-4`}>
              {t('Week {n}', { n: w })}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-col">
        {shown.map((d, i) => (
          <div key={i} className="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
            <span className="w-14 flex-none text-sm text-mut">{t('Day {n}', { n: i + 1 })}</span>
            <span className={`flex min-w-0 flex-1 items-center gap-1.5 font-semibold ${d.rest ? 'text-water-ink' : ''}`}>
              {d.rest && <Icon name="moon" className="h-4 w-4 flex-none" />}
              <span className="truncate">{d.rest ? t('Rest') : d.name}</span>
            </span>
          </div>
        ))}
      </div>
      <p className={hint}>{t('The exercises, sets and videos open when you start the program.')}</p>
    </div>
  )
}
