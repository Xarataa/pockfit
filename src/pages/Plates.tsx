import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import type { PlatesSummary } from '../lib/plates'
import { btn, btnDark, card, errorBox, hint } from '../styles'
import { Loading, Screen, TopBack } from '../ui'
import { getSkin, setSkin, skinOfItem } from '../lib/skin'
import { fmtDate } from '../lib/date'
import SkinThumb from './SkinThumb'

// Profile → Plates (70_plates.sql): balance, how to earn, the shop (skins; partner deals later) and
// the history of every Plate in and out. Skins appear in the shop once their look is built.

type Item = { key: string; kind: string; name: string; price: number; owned: boolean }
type Hist = { amount: number; reason: string; note: string | null; day: string }

const EARN: [string, string][] = [
  ['🍽 Food streak (2+ meals a day), from day 4', '+1 a day'],
  ['💪 Workout streak, from the 4th in a row', '+1 each'],
  ['💧 Water goal reached', '+1 a day'],
  ['🔥 7-day · 30-day streak', '+3 · +10'],
  ['⭐ Perfect week (food + water every day, no missed workout)', '+5'],
  ['🏅 10th · 25th · 50th · 100th workout', '+5 to +25'],
  ['👏 Great work from your coach', 'up to +2 a week'],
]

// the history line in the app's language: "Food streak · day 6" → "Food streak · day {n}"
function noteText(h: Hist) {
  const n = h.note ?? ''
  let m = n.match(/^Food streak · day (\d+)$/)
  if (m) return t('Food streak · day {n}', { n: m[1] })
  m = n.match(/^Workout streak · (\d+) in a row$/)
  if (m) return t('Workout streak · {n} in a row', { n: m[1] })
  m = n.match(/^(\d+)th workout$/)
  if (m) return t('{n}th workout 🏅', { n: m[1] })
  m = n.match(/^Great work from (.+)$/)
  if (m) return t('Great work from {name} 👏', { name: m[1] })
  m = n.match(/^Bought: (.+)$/)
  if (m) return t('Bought: {name}', { name: t(m[1]) })
  const fixed: Record<string, string> = {
    'Water goal': t('Water goal'),
    '7-day food streak': t('7-day food streak 🔥'),
    '30-day food streak': t('30-day food streak 🔥'),
    '7-day water streak': t('7-day water streak 🔥'),
    '30-day water streak': t('30-day water streak 🔥'),
    '7 workouts in a row': t('7 workouts in a row 🔥'),
    '30 workouts in a row': t('30 workouts in a row 🔥'),
    'Perfect week': t('Perfect week ⭐'),
  }
  return fixed[n] ?? n
}

export default function Plates() {
  const on = useFeature('plates')
  const [sum, setSum] = useState<PlatesSummary | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [hist, setHist] = useState<Hist[]>([])
  const [loaded, setLoaded] = useState(false)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [skinNow, setSkinNow] = useState(getSkin())

  useEffect(() => {
    Promise.all([supabase.rpc('my_plates'), supabase.rpc('shop_list'), supabase.rpc('my_plates_history', { max_rows: 50 })]).then(([a, b, c]) => {
      setSum(((a.data as PlatesSummary[] | null) ?? [])[0] ?? null)
      setItems((b.data as Item[] | null) ?? [])
      setHist((c.data as Hist[] | null) ?? [])
      setLoaded(true)
    })
  }, [tick])

  const buy = async (it: Item) => {
    setBusy(it.key)
    setMsg('')
    const { error } = await supabase.rpc('buy_item', { item: it.key })
    setBusy('')
    if (error) return setMsg(t(error.message))
    setTick((n) => n + 1)
  }

  const use = async (it: Item) => {
    setBusy(it.key)
    setMsg('')
    const { error } = await supabase.rpc('set_my_skin', { item: it.key })
    setBusy('')
    if (error) return setMsg(t(error.message))
    const id = skinOfItem(it.key)
    await setSkin(id)
    setSkinNow(id)
  }

  const top = (
    <>
      <TopBack to="/client/settings" />
      <p className="mt-2 text-sm font-semibold text-hero-mut">{t('Your Plates')}</p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="big text-[48px] leading-none tabular-nums">{sum?.balance ?? 0}</span>
        <span className="font-bold text-hero-mut">🏋️ {t('Plates')}</span>
      </p>
    </>
  )

  if (!loaded) return <Screen top={top}><Loading /></Screen>
  if (!on || !sum) return <Screen top={top}><p className={`${card} ${hint}`}>{t('Plates are not open yet.')}</p></Screen>

  const when = (d: string) => fmtDate(new Date(`${d}T12:00:00`), { weekday: 'short', day: 'numeric', month: 'short' })
  const skins = items.filter((i) => i.kind === 'skin')

  return (
    <Screen top={top}>
      <div className={`${card} flex flex-col gap-2`}>
        <p className="big text-[19px]">{t('How to earn Plates')}</p>
        {EARN.map(([what, how], i) => (
          <div key={what} className={`flex justify-between gap-3 text-sm ${i ? 'border-t border-line pt-2' : ''}`}>
            <span>{t(what)}</span>
            <span className="whitespace-nowrap font-extrabold">{t(how)}</span>
          </div>
        ))}
        <p className={hint}>{t('Plates are counted every night for the day before. Plates you earned are never taken away.')}</p>
      </div>

      <p className="big mt-1 text-[19px]">{t('Skins')}</p>
      <div className={`${card} flex flex-col gap-3`}>
        {skins.length === 0 && <p className={hint}>{t('Bold sticker and Retro gym are coming soon. Keep your streaks going to have Plates ready.')}</p>}
        {skins.map((it, i) => (
          <div key={it.key} className={`flex items-center justify-between gap-3 ${i ? 'border-t border-line pt-3' : ''}`}>
            <SkinThumb item={it.key} big />
            <div className="min-w-0 flex-1">
              <b className="block">{t(it.name)}</b>
              <span className="text-sm font-extrabold tabular-nums">🏋️ {it.price}</span>
            </div>
            {it.owned && skinOfItem(it.key) === skinNow ? (
              <span className="rounded-full bg-ok-soft px-3 py-1.5 text-sm font-extrabold text-ok-ink">{t('In use ✓')}</span>
            ) : it.owned ? (
              <button type="button" className={`${btnDark} flex-none`} disabled={busy === it.key} onClick={() => use(it)}>{t('Use this skin')}</button>
            ) : sum.balance >= it.price ? (
              <button type="button" className={`${btn} w-auto`} disabled={busy === it.key} onClick={() => buy(it)}>{t('Buy for {n}', { n: it.price })}</button>
            ) : (
              <span className="text-right text-sm font-bold text-mut">{t('{n} more Plates needed', { n: it.price - sum.balance })}</span>
            )}
          </div>
        ))}
        {msg && <p className={errorBox}>{msg}</p>}
      </div>

      <p className="big mt-1 text-[19px]">{t('Partner deals')}</p>
      <p className={`rounded-[14px] bg-field p-3 text-sm text-mut`}>{t('Coming later: discounts at supplement shops and gyms, paid with Plates.')}</p>

      <p className="big mt-1 text-[19px]">{t('Plates history')}</p>
      <div className={`${card} flex flex-col gap-2.5`}>
        {hist.length === 0 && <p className={hint}>{t('Nothing yet. Your first Plates come after the first night.')}</p>}
        {hist.map((h, i) => (
          <div key={i} className={`flex items-center justify-between gap-3 ${i ? 'border-t border-line pt-2.5' : ''}`}>
            <div className="min-w-0">
              <b className="block break-words text-[15px]">{noteText(h)}</b>
              <span className="text-xs text-mut">{when(h.day)}</span>
            </div>
            <span className={`flex-none font-extrabold tabular-nums ${h.amount > 0 ? 'text-ok-ink' : 'text-pri-ink'}`}>{h.amount > 0 ? `+${h.amount}` : `−${-h.amount}`}</span>
          </div>
        ))}
      </div>
    </Screen>
  )
}
