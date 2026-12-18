import { useEffect, useState } from 'react'
import { PRICE_LEVELS } from './legal'
import { currentUser, supabase } from './supabase'
import { t } from './i18n'

// Coach billing (82_billing.sql + 83_billing_levels.sql, docs/BILLING_PLAN.md section 2a).
// my_access() = trial / active / cancelled / past_due / free / locked, or 'off' while the 'billing'
// switch is off for this coach (then the app shows nothing about billing). my_billing() = the client
// count, the level and the next payment's level.

export type AccessState = 'off' | 'free' | 'trial' | 'active' | 'cancelled' | 'past_due' | 'locked'
export type Billing = {
  state: AccessState
  endsAt: string | null
  daysLeft: number | null
  founding: boolean
  plan: Cycle | null
  activeClients: number
  peakClients: number
  level: number
  paidLevel: number | null
  nextLevel: number
  perks: boolean
  discountPct: number | null
  discountMonths: number | null
  // the saved card for automatic payments (brand + last 4 digits only; Flitt keeps the rest).
  // null until Flitt is connected (billing step 7) and the coach has paid with a saved card.
  card: { brand: string; last4: string } | null
  // a monthly/yearly switch that starts at the next payment (105_next_plan.sql); null = none
  nextPlan: Cycle | null
  // a higher level chosen for the next payment (106_choose_level.sql); null = by the client count
  nextLevelChoice: number | null
}

// prices per level in lari; founding coaches pay 30% less, for life
const FOUNDING: Record<number, { monthly: number; yearly: number }> = {
  1: { monthly: 13.99, yearly: 139.9 },
  2: { monthly: 24.49, yearly: 244.9 },
  3: { monthly: 34.99, yearly: 349.9 },
  4: { monthly: 62.99, yearly: 629.9 },
}
export const LEVELS = PRICE_LEVELS.map((p) => ({ ...p, founding: FOUNDING[p.level] }))
export type Cycle = 'monthly' | 'yearly'
export const priceOf = (level: number, cycle: Cycle, founding: boolean) => {
  const l = LEVELS[Math.min(4, Math.max(1, level)) - 1]
  return founding ? l.founding[cycle] : l[cycle]
}
export const levelFor = (clients: number) => (clients <= 10 ? 1 : clients <= 30 ? 2 : clients <= 50 ? 3 : 4)
export const gel = (n: number) => `${n.toFixed(2)} ₾`

// read once, again when the app comes back to the screen (at most once a minute)
let cache: { user: string; b: Billing | null; at: number } | null = null
let pending: Promise<Billing | null> | null = null
const listeners = new Set<(b: Billing | null) => void>()

export async function myBilling(fresh = false): Promise<Billing | null> {
  const user = (await currentUser())?.id ?? ''
  if (!fresh && cache && cache.user === user) return cache.b
  if (!user) return null
  pending ??= (async () => {
    const [a, m, c, np] = await Promise.all([supabase.rpc('my_access'), supabase.rpc('my_billing'), supabase.rpc('my_card'), supabase.rpc('my_next_payment')])
    type A = { state: AccessState; ends_at: string | null; days_left: number | null; founding: boolean; plan: Cycle | null }
    type M = { active_clients: number; peak_clients: number; current_level: number; paid_level: number | null; next_level: number; perks: boolean; discount_pct: number | null; discount_months: number | null }
    const acc = (a.data as A[] | null)?.[0]
    const bil = (m.data as M[] | null)?.[0]
    // before the SQL runs, offline, or not a coach: keep what we had, or show nothing
    const b: Billing | null = !a.error && acc?.state === 'off'
      ? null // billing switched off for this coach, or not a coach: show nothing
      : a.error || !acc
      ? cache?.user === user ? cache.b : null
      : {
          state: acc.state,
          endsAt: acc.ends_at,
          daysLeft: acc.days_left,
          founding: !!acc.founding,
          plan: acc.plan ?? null,
          activeClients: bil?.active_clients ?? 0,
          peakClients: bil?.peak_clients ?? 0,
          level: bil?.current_level ?? 1,
          paidLevel: bil?.paid_level ?? null,
          nextLevel: bil?.next_level ?? 1,
          perks: !!bil?.perks,
          discountPct: bil?.discount_pct ?? null,
          discountMonths: bil?.discount_months ?? null,
          // the saved card (100_flitt_payments.sql): brand + last 4 only
          card: ((c.data as { brand: string | null; last4: string | null }[] | null) ?? []).map((x) => ({ brand: x.brand || t('Card'), last4: x.last4 || '••••' }))[0] ?? null,
          ...((): { nextPlan: Cycle | null; nextLevelChoice: number | null } => {
            const r = (np.data as { plan: string | null; level_choice: number | null }[] | null)?.[0]
            return { nextPlan: r?.plan === 'monthly' || r?.plan === 'yearly' ? r.plan : null, nextLevelChoice: r?.level_choice ?? null }
          })(),
        }
    cache = { user, b, at: Date.now() }
    pending = null
    listeners.forEach((l) => l(b))
    return b
  })()
  return pending
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && cache && Date.now() - cache.at > 60_000) myBilling(true)
  })
}

// asked again when the coach moves between screens, so a plan that just ended (or was just unlocked) shows
// without closing the app; at most once every `ms`
export function refreshBillingIfOld(ms = 30_000) {
  if (cache && Date.now() - cache.at > ms) myBilling(true)
}

// undefined = still loading, null = nothing to show (billing off or not a coach)
export function useBilling(): Billing | null | undefined {
  const [b, setB] = useState<Billing | null | undefined>(() => (cache ? cache.b : undefined))
  useEffect(() => {
    let live = true
    const update = (x: Billing | null) => live && setB(x)
    listeners.add(update)
    myBilling().then(update)
    return () => {
      live = false
      listeners.delete(update)
    }
  }, [])
  return b
}
