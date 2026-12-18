import { useEffect, useState } from 'react'
import { fmtDate } from '../lib/date'
import { t } from '../lib/i18n'
import { gel } from '../lib/shop'
import { supabase } from '../lib/supabase'
import { card, errorBox, hint, pillOff, pillOn } from '../styles'
import { Chip } from '../ui'

// Admin → Programs: program shop sales (131_shop_buy.sql, mock-up marketing/mockups/shop-buy.png screen 6).
// Only the first name + first letter of the last name, the program, price, date and status; never the workouts.
// "Refunded": the money is given back in Flitt's portal; this marks it and stops the program.
type Sale = { id: string; title: string; price_tetri: number; status: 'paid' | 'refunded'; paid_at: string; name: string }
type Sales = { count: number; income: number; rows: Sale[] }

export default function AdminShopSales() {
  const [days, setDays] = useState(30)
  const [s, setS] = useState<Sales | null>(null)
  const [ask, setAsk] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    supabase.rpc('admin_shop_sales', { p_days: days }).then(({ data, error }) => {
      if (error) return setErr(error.message)
      setS(data as Sales)
    })
  }, [days, tick])

  const refund = async (id: string) => {
    setBusy(true)
    setErr('')
    const { error } = await supabase.rpc('admin_mark_refunded', { p_purchase: id })
    setBusy(false)
    setAsk(null)
    if (error) return setErr(error.message)
    setTick((n) => n + 1)
  }

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <p className="font-extrabold">{t('Sales')}</p>
      <div role="group" aria-label={t('Period')} className="flex flex-wrap gap-2">
        {[7, 30, 365].map((d) => (
          <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={days === d ? pillOn : pillOff}>
            {d === 365 ? t('Year') : t('{n} days', { n: d })}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-[14px] bg-field p-3"><p className="text-2xl font-extrabold">{s?.count ?? '…'}</p><p className="text-xs text-mut">{t('Sold')}</p></div>
        <div className="rounded-[14px] bg-field p-3"><p className="text-2xl font-extrabold">{s ? gel(s.income) : '…'}</p><p className="text-xs text-mut">{t('Income')}</p></div>
      </div>
      {s && s.rows.length === 0 && <p className={hint}>{t('No sales in this period.')}</p>}
      {s && s.rows.length > 0 && (
        <div className="flex flex-col">
          {s.rows.map((r) => (
            <div key={r.id} className="border-b border-line py-2.5 last:border-b-0">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{r.title} · {gel(r.price_tetri)}</p>
                  <p className="text-xs text-mut">{fmtDate(new Date(r.paid_at), { month: 'short', day: 'numeric' })} · {r.name || '—'}</p>
                </div>
                {r.status === 'paid' ? (
                  ask === r.id ? null : (
                    <button type="button" onClick={() => setAsk(r.id)} className="flex h-10 flex-none items-center rounded-[12px] border-[1.5px] border-line px-3 text-xs font-bold text-danger">{t('Refunded')}</button>
                  )
                ) : <Chip>{t('Refunded')}</Chip>}
              </div>
              {ask === r.id && (
                <div className="mt-2 flex flex-col gap-2 rounded-[12px] bg-field p-3">
                  <p className="text-sm">{t('Did you give the money back in the Flitt portal? The program stops for this trainee.')}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setAsk(null)} className="h-10 rounded-[12px] border-[1.5px] border-line bg-card text-sm font-bold">{t('Cancel')}</button>
                    <button type="button" disabled={busy} onClick={() => refund(r.id)} className="h-10 rounded-[12px] bg-danger text-sm font-bold text-white">{t('Yes, mark refunded')}</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <p className={hint}>{t('Give the money back in the Flitt portal first; here you only mark it.')}</p>
      {err && <p className={errorBox}>{err}</p>}
    </div>
  )
}
