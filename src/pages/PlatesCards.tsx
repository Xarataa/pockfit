import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import { type PlatesSummary, type Streak, EARN_FROM, streaks } from '../lib/plates'
import { btnDark, card, errorBox, hint } from '../styles'

// Plates (70_plates.sql): the client's streaks card on Today, and the same streaks + "Great work" on the
// coach's client page. Both show nothing while the 'plates' switch is off.

const ICON = { food: '🍽', workout: '💪', water: '💧' }
const TINT = { food: 'bg-pri-soft', workout: 'bg-sec-soft', water: 'bg-water-soft' }

function title(s: Streak) {
  if (s.kind === 'food') return s.len === 1 ? t('Food · 1 day') : t('Food · {n} days', { n: s.len })
  if (s.kind === 'water') return s.len === 1 ? t('Water · 1 day') : t('Water · {n} days', { n: s.len })
  return t('Workouts · {n} in a row', { n: s.len })
}

function sub(s: Streak, client: boolean) {
  if (!client) return ''
  if (s.kind === 'food') return t('2+ meals a day')
  if (s.kind === 'water') return t('Reach your water goal')
  return s.toGo > 0 ? (s.toGo === 1 ? t('1 more to start earning') : t('{n} more to start earning', { n: s.toGo })) : t('Up to 3 rest days keep it')
}

// 7 bars: orange = streak days, green = days that earn a Plate
function Bars({ s }: { s: Streak }) {
  const from = EARN_FROM[s.kind]
  const n = Math.min(s.len, 7)
  return (
    <span className="mt-1.5 flex gap-[3px]" aria-hidden="true">
      {Array.from({ length: 7 }, (_, i) => {
        const day = s.len > 7 ? s.len - 7 + i + 1 : i + 1
        const on = i < n
        return <i key={i} className={`block h-1.5 w-3.5 rounded-full ${on ? (day >= from ? 'bg-ok' : 'bg-pri') : 'bg-field'}`} />
      })}
    </span>
  )
}

function StreakRows({ sum, client }: { sum: PlatesSummary; client: boolean }) {
  return (
    <>
      {streaks(sum).map((s, i) => {
        const earning = s.len >= EARN_FROM[s.kind]
        const chip = client
          ? s.earnsTonight ? t('+1 tonight') : s.kind === 'water' ? '' : t('from {n}th', { n: EARN_FROM[s.kind] })
          : earning ? t('earning') : t('not yet')
        return (
          <div key={s.kind} className={`grid grid-cols-[38px_1fr_auto] items-center gap-2.5 ${i ? 'border-t border-line pt-2.5' : ''}`}>
            <span className={`flex h-[38px] w-[38px] items-center justify-center rounded-[12px] text-lg ${TINT[s.kind]}`} aria-hidden="true">{ICON[s.kind]}</span>
            <span className="min-w-0">
              <b className="block text-[15px]">{title(s)}</b>
              {sub(s, client) && <span className="block text-[13px] text-mut">{sub(s, client)}</span>}
              <Bars s={s} />
            </span>
            {chip && (
              <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-extrabold ${s.earnsTonight || (!client && earning) ? 'bg-ok-soft text-ok-ink' : 'bg-field text-mut'}`}>{chip}</span>
            )}
          </div>
        )
      })}
    </>
  )
}

// client, on Today
export function StreakCard() {
  const on = useFeature('plates')
  const [sum, setSum] = useState<PlatesSummary | null>(null)
  useEffect(() => {
    if (!on) return
    supabase.rpc('my_plates').then(({ data }) => setSum(((data as PlatesSummary[] | null) ?? [])[0] ?? null))
  }, [on])
  if (!on || !sum) return null
  return (
    <div className={`${card} flex flex-col gap-2.5`}>
      <div className="flex items-center justify-between gap-2">
        <p className="big text-[19px]">{t('Your streaks')}</p>
        <Link to="/client/plates" className="whitespace-nowrap rounded-full bg-field px-3 py-1.5 text-sm font-extrabold">🏋️ {t('{n} Plates', { n: sum.balance })}</Link>
      </div>
      <StreakRows sum={sum} client />
    </div>
  )
}

// coach, on the client page
export function ClientPlates({ clientId, name }: { clientId: string; name: string }) {
  const on = useFeature('plates')
  const [sum, setSum] = useState<PlatesSummary | null>(null)
  const [tick, setTick] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    if (!on) return
    supabase.rpc('client_plates', { row_id: clientId }).then(({ data }) => setSum(((data as PlatesSummary[] | null) ?? [])[0] ?? null))
  }, [on, clientId, tick])
  if (!on || !sum) return null
  const first = name.split(' ')[0] || t('your client')
  const give = async () => {
    setBusy(true)
    setMsg('')
    const { error } = await supabase.rpc('give_great_work', { row_id: clientId })
    setBusy(false)
    if (error) return setMsg(t(error.message))
    setTick((n) => n + 1)
  }
  const maxed = sum.great_week >= 2
  return (
    <div className={`${card} flex flex-col gap-2.5`}>
      <p className="big text-[19px]">{t('Streaks')}</p>
      <StreakRows sum={sum} client={false} />
      <p className={hint}>{t('{name} has {n} Plates.', { name: first, n: sum.balance })}</p>
      <div className="flex items-center justify-between gap-3 rounded-[14px] bg-sec-soft p-3">
        <div className="min-w-0">
          <b className="block text-sec-ink">👏 {t('Great work')}</b>
          <span className="block text-[13px]">
            {maxed ? t('Sent ✓ · 2 of 2 this week') : t('Give {name} 1 Plate · {n} of 2 this week', { name: first, n: sum.great_week })}
          </span>
        </div>
        <button type="button" className={`${btnDark} flex-none`} disabled={busy || maxed} onClick={give}>{maxed ? t('Max this week') : t('Give +1')}</button>
      </div>
      {msg && <p className={errorBox}>{msg}</p>}
    </div>
  )
}
