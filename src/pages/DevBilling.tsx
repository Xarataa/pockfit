import { useState } from 'react'
import type { Billing } from '../lib/billing'
import { Screen } from '../ui'
import { BannerView, BillingView, Locked, PlansBlock } from './Billing'

// Only on the developer's computer (import.meta.env.DEV, App.tsx): the billing screens with example data,
// to check them without a coach in trial. Never in the real app.
const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString()
const base: Billing = { state: 'trial', endsAt: inDays(11), daysLeft: 11, founding: false, plan: null, activeClients: 8, peakClients: 8, level: 1, paidLevel: null, nextLevel: 1, perks: false, discountPct: null, discountMonths: null, card: null, nextPlan: null, nextLevelChoice: null }
const CASES: Record<string, Billing> = {
  'Trial 11 days': base,
  'Trial 2 days': { ...base, endsAt: inDays(2), daysLeft: 2 },
  'Card failed': { ...base, state: 'past_due', daysLeft: 5, endsAt: inDays(5), paidLevel: 2, activeClients: 14, level: 2, nextLevel: 2 },
  'Plan ends': { ...base, state: 'cancelled', endsAt: inDays(20), daysLeft: 20, paidLevel: 2, level: 2, nextLevel: 2 },
  'Free (admin)': { ...base, state: 'free', endsAt: inDays(60), daysLeft: 60 },
  'Free forever': { ...base, state: 'free', endsAt: null, daysLeft: null, activeClients: 31, level: 3, nextLevel: 3, perks: true },
  'More clients': { ...base, state: 'active', endsAt: inDays(21), paidLevel: 1, activeClients: 12, peakClients: 12, level: 2, nextLevel: 2, perks: true },
  'Active + card': { ...base, state: 'active', endsAt: inDays(30), daysLeft: 30, plan: 'monthly', paidLevel: 1, activeClients: 7, peakClients: 7, level: 1, nextLevel: 1, card: { brand: 'VISA', last4: '4821' } },
  'Plans active + card': { ...base, state: 'active', endsAt: inDays(30), daysLeft: 30, plan: 'monthly', paidLevel: 1, activeClients: 7, peakClients: 7, level: 1, nextLevel: 1, card: { brand: 'VISA', last4: '4821' } },
  'Plans switch to yearly': { ...base, state: 'active', endsAt: inDays(30), daysLeft: 30, plan: 'monthly', paidLevel: 1, activeClients: 7, peakClients: 7, level: 1, nextLevel: 1, card: { brand: 'VISA', last4: '4821' }, nextPlan: 'yearly' },
  'Active switch to yearly': { ...base, state: 'active', endsAt: inDays(30), daysLeft: 30, plan: 'monthly', paidLevel: 1, activeClients: 7, peakClients: 7, level: 1, nextLevel: 1, card: { brand: 'VISA', last4: '4821' }, nextPlan: 'yearly' },
  'Fewer clients':{ ...base, state: 'active', endsAt: inDays(21), paidLevel: 2, activeClients: 9, peakClients: 13, level: 1, nextLevel: 1, perks: true },
  'Plans 5 clients': { ...base, activeClients: 5 },
  'Plans 24 clients':{ ...base, activeClients: 24, level: 2, nextLevel: 2, perks: true },
  'Plans founding': { ...base, founding: true },
  Locked: { ...base, state: 'locked', daysLeft: 0 },
}

export default function DevBilling() {
  const [k, setK] = useState('Trial 11 days')
  const b = CASES[k]
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-page">
      <div className="flex flex-wrap gap-1 bg-field p-2">
        {Object.keys(CASES).map((x) => (
          <button key={x} type="button" onClick={() => setK(x)} className={`rounded-[8px] px-2 py-1 text-xs font-bold ${k === x ? 'bg-ink text-white' : ''}`}>{x}</button>
        ))}
      </div>
      {b.state === 'locked' ? (
        <Locked b={b} />
      ) : (
        <main className="flex flex-1 flex-col px-4 pb-6 pt-5">
          <Screen top={<><h1 className="big text-[32px]">{k.startsWith('Plans') ? 'Choose your plan' : 'Clients'}</h1>{!k.startsWith('Plans') && <BannerView b={b} />}</>}>
            {k.startsWith('Plans') ? <PlansBlock b={b} /> : <BillingView b={b} />}
          </Screen>
        </main>
      )}
    </div>
  )
}
