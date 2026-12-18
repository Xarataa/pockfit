import { useEffect, useState } from 'react'
import { IN_STORE_APP } from './lib/native'
import { enablePush } from './lib/push'
import { useFeature } from './lib/features'
import { getMyClientRow } from './lib/coach'
import { supabase } from './lib/supabase'
import { FIRST_ACTION } from './lib/firstAction'
import { t } from './lib/i18n'
import { btn } from './styles'

// Store app only (Giorgi, 2026-12-05; mock-up notify-both.png): a sheet that explains notifications, shown
// before Apple's own "Allow / Don't Allow" question, which can be asked only once. Shown after log-in while
// Apple has not asked yet; "Not now" asks once more after 7 days, then never. Profile keeps the switch.
// A trainee on their own: only after their first meal, set or weight (2026-12-12).
// Lists only notifications the server really sends (api/push.js, api/nudges.js).

const KEY = 'notifyAsk'
const WEEK = 7 * 86_400_000
type Seen = { n: number; at: number }

function seen(): Seen {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '') as Seen
    return typeof v?.n === 'number' ? v : { n: 0, at: 0 }
  } catch {
    return { n: 0, at: 0 }
  }
}
function remember(v: Seen) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v))
  } catch { /* private mode: it may ask again next time */ }
}

export default function NotifyAsk({ coach }: { coach: boolean }) {
  const water = useFeature('water_reminders')
  const market = useFeature('marketplace')
  const shop = useFeature('program_shop')
  const [kind, setKind] = useState<'coach' | 'with' | 'solo' | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!IN_STORE_APP) return
    const s = seen()
    if (s.n >= 2 || (s.n === 1 && Date.now() - s.at < WEEK)) return
    let stale = false
    // a trainee on their own is asked only once they have done something (2026-12-12): right after their
    // first meal, set or weight (FIRST_ACTION), or at app open if they already have some
    const onAction = async () => {
      try {
        const { nativeCanAsk } = await import('./lib/nativePush')
        if (!stale && (await nativeCanAsk())) setKind('solo')
      } catch { /* no sheet */ }
    }
    let listening = false
    // a moment after the app opens, so it doesn't cover the first screen while it loads
    const timer = setTimeout(async () => {
      try {
        const { nativeCanAsk } = await import('./lib/nativePush')
        if (stale || !(await nativeCanAsk())) return
        if (coach) return setKind('coach')
        const row = await getMyClientRow()
        if (stale) return
        if (row && (row.status === 'active' || row.status === 'paused')) return setKind('with')
        const [{ count: meals }, { count: weights }] = row
          ? await Promise.all([
              supabase.from('food_logs').select('id', { count: 'exact', head: true }).eq('client_row_id', row.id),
              supabase.from('measurements').select('id', { count: 'exact', head: true }).eq('client_row_id', row.id),
            ])
          : [{ count: 0 }, { count: 0 }]
        if (stale) return
        if ((meals ?? 0) + (weights ?? 0) > 0) return setKind('solo')
        window.addEventListener(FIRST_ACTION, onAction, { once: true })
        listening = true
      } catch { /* no sheet; Profile still has the switch */ }
    }, 1500)
    return () => {
      stale = true
      clearTimeout(timer)
      if (listening) window.removeEventListener(FIRST_ACTION, onAction)
    }
  }, [coach])

  if (!kind) return null
  const lines: [string, string][] =
    kind === 'coach'
      ? [['💬', t('A client writes to you')], ['🙋', t('Someone asks to train with you')], ['🧾', t('Reminders about your plan')]]
      : kind === 'with'
        ? [['💬', t('Your coach writes to you')], ['⏰', t('Reminders your coach sets for you')], ...(water ? [['💧', t('Water reminders, if you turn them on')] as [string, string]] : [])]
        : [
            ['📊', t('Your week in numbers, every Monday')],
            ['⏰', t('A reminder when you skip a few days')],
            ...(water ? [['💧', t('Water reminders, if you turn them on')] as [string, string]] : []),
            ...(market ? [['💬', t('A coach answers your request')] as [string, string]] : []),
            ...(shop ? [['📋', t('Replies to your program check-ins')] as [string, string]] : []),
          ]
  if (!lines.length) return null

  const close = (n: number) => {
    remember({ n, at: Date.now() })
    setKind(null)
  }
  const turnOn = async () => {
    setBusy(true)
    try {
      await enablePush()
    } catch { /* the switch in Profile shows the real state */ }
    setBusy(false)
    close(2)
  }
  const later = () => close(seen().n + 1)

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center">
      <button type="button" aria-label={t('Not now')} tabIndex={-1} onClick={later} className="sheet-fade absolute inset-0 cursor-default bg-hero/55" />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={t('Turn on notifications')}
        className="sheet-in relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-card px-5 pt-2.5"
        style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}
      >
        <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-line2" />
        <div aria-hidden="true" className="mx-auto mb-4 mt-5 flex h-16 w-16 items-center justify-center rounded-full bg-pri-soft text-[32px]">🔔</div>
        <h2 className="big text-center text-[22px]">{kind === 'coach' ? t('Never miss a client') : kind === 'with' ? t('Never miss your coach') : t('Stay on track')}</h2>
        <p className="mt-1 text-center text-sm text-mut">{t('Turn on notifications to know when:')}</p>
        <ul className="mt-4 flex flex-col gap-2">
          {lines.map(([icon, text]) => (
            <li key={text} className="flex items-center gap-3 rounded-[12px] bg-field px-3 py-2.5 text-[15px] font-semibold">
              <span aria-hidden="true" className="text-[20px]">{icon}</span>{text}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-center text-[13px] text-mut">{t('Your iPhone will ask next. You can change this any time in Profile.')}</p>
        <button type="button" disabled={busy} onClick={turnOn} className={`${btn} mt-4`}>{t('Turn on notifications')}</button>
        <button type="button" onClick={later} className="mt-1 h-12 w-full text-[15px] font-bold text-mut">{t('Not now')}</button>
      </section>
    </div>
  )
}
