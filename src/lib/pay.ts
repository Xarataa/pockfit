import { t } from './i18n'
import { supabase } from './supabase'

// Opens Flitt's payment page (api/flitt.js, 100_flitt_payments.sql). The server decides the amount.
// step 'checkout' = first payment for the plan; 'card' = save a new card (1 GEL check, given back).
export async function openFlitt(step: 'checkout' | 'card', plan?: 'monthly' | 'yearly', level?: number): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) return t('Log in again')
  try {
    const r = await fetch(`/api/flitt?do=${step}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ plan, level }),
    })
    const j = (await r.json().catch(() => null)) as { url?: string; error?: string } | null
    if (!r.ok || !j?.url) return t(j?.error ?? 'Could not open the payment page. Try again.')
    window.location.href = j.url
    return null
  } catch {
    return t('Could not open the payment page. Try again.')
  }
}

// Program shop (131): opens Flitt's page for my pending program purchase (one-time; the server reads the price)
export async function openProgramPay(purchase: string): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) return t('Log in again')
  try {
    const r = await fetch('/api/flitt?do=program', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ purchase }),
    })
    const j = (await r.json().catch(() => null)) as { url?: string; error?: string } | null
    if (!r.ok || !j?.url) return t(j?.error ?? 'Could not open the payment page. Try again.')
    window.location.href = j.url
    return null
  } catch {
    return t('Could not open the payment page. Try again.')
  }
}
