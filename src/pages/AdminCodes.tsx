import { useEffect, useState } from 'react'
import { fmtDate, localDate } from '../lib/date'
import { t } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { btn, btnSmall, card, errorBox, hint, input, label, pillOff, pillOn } from '../styles'
import { Chip } from '../ui'

// Admin → Codes (84_promo_codes.sql, docs/BILLING_PLAN.md 5.3): make promo codes for coaches and see who used
// them. Kinds: free days, a longer trial, a discount for some months (or for life), the founding price.
// Every rule is checked in the database (redeem_code); the admin sees only names and emails of who used a code.

type Kind = 'free_days' | 'trial_days' | 'discount' | 'founding'
type Code = {
  code: string; kind: Kind; value: number; months: number | null; valid_until: string | null; max_uses: number | null
  uses: number; active: boolean; note: string | null; created_at: string; used_by: { name: string | null; email: string | null; at: string }[]
}

const KINDS: [Kind, string][] = [['free_days', 'Free days'], ['trial_days', 'Longer trial'], ['discount', 'Discount'], ['founding', 'Founding price']]
const day = (iso: string) => fmtDate(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric' })

function what(c: Pick<Code, 'kind' | 'value' | 'months'>) {
  if (c.kind === 'free_days') return t('{n} days free', { n: c.value })
  if (c.kind === 'trial_days') return t('Trial of {n} days', { n: c.value })
  if (c.kind === 'discount') return c.months ? t('{pct}% off for {n} months', { pct: c.value, n: c.months }) : t('{pct}% off for life', { pct: c.value })
  return t('Founding coach · 30% off for life')
}

const EMPTY = { code: '', kind: 'free_days' as Kind, value: '30', months: '3', until: '', max: '', note: '' }

export default function AdminCodes() {
  const [rows, setRows] = useState<Code[] | null>(null)
  const [err, setErr] = useState('')
  const [f, setF] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [openCode, setOpenCode] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    supabase.rpc('admin_codes').then(({ data, error }) => {
      if (error) return setErr(error.message)
      setRows((data as Code[]) ?? [])
    })
  }, [tick])

  const random = () => {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    setF({ ...f, code: Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => abc[n % abc.length]).join('') })
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    setMsg('')
    const num = (v: string) => (v.trim() === '' ? null : parseInt(v, 10))
    const value = f.kind === 'founding' ? 0 : num(f.value)
    if (f.kind !== 'founding' && !value) return setErr(t('Fill in the number.'))
    setBusy(true)
    const { data, error } = await supabase.rpc('admin_create_code', {
      code_text: f.code, kind: f.kind, value, months: f.kind === 'discount' ? num(f.months) : null,
      valid_until: f.until || null, max_uses: num(f.max), note: f.note,
    })
    setBusy(false)
    if (error) return setErr(t(error.message))
    setMsg(t('Code {code} made. Share it with coaches.', { code: String(data) }))
    setF(EMPTY)
    setTick((n) => n + 1)
  }

  const setActive = async (c: Code, on: boolean) => {
    const { error } = await supabase.rpc('admin_set_code_active', { code_text: c.code, on_off: on })
    if (error) return setErr(error.message)
    setTick((n) => n + 1)
  }

  const today = localDate()
  return (
    <>
      <form onSubmit={create} className={`${card} flex flex-col gap-3`}>
        <div>
          <p className="font-extrabold">{t('New code')}</p>
          <p className={hint}>{t('Coaches type it in Profile → Billing. One use per coach.')}</p>
        </div>
        <div>
          <label htmlFor="pc-code" className={label}>{t('Code')}</label>
          <div className="flex gap-2">
            <input id="pc-code" className={`${input} min-w-0 flex-1 font-bold uppercase tracking-wide`} value={f.code} placeholder={t('e.g. NOVEMBER30')} autoComplete="off"
              onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 30) })} />
            <button type="button" onClick={random} className={`${btnSmall} flex-none`}>{t('Random')}</button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {KINDS.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k, value: k === 'discount' ? '50' : k === 'trial_days' ? '30' : '30' })} className={f.kind === k ? pillOn : pillOff}>{t(l)}</button>
          ))}
        </div>
        {f.kind !== 'founding' && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="pc-value" className={label}>{f.kind === 'discount' ? t('Discount %') : f.kind === 'trial_days' ? t('Trial length (days)') : t('Free days')}</label>
              <input id="pc-value" className={input} inputMode="numeric" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
            </div>
            {f.kind === 'discount' && (
              <div>
                <label htmlFor="pc-months" className={label}>{t('For how many months')}</label>
                <input id="pc-months" className={input} inputMode="numeric" value={f.months} placeholder={t('Empty = for life')} onChange={(e) => setF({ ...f, months: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
              </div>
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="pc-until" className={label}>{t('Valid until')}</label>
            <input id="pc-until" type="date" min={today} className={input} value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} />
          </div>
          <div>
            <label htmlFor="pc-max" className={label}>{t('Max uses')}</label>
            <input id="pc-max" className={input} inputMode="numeric" value={f.max} placeholder={t('No limit')} onChange={(e) => setF({ ...f, max: e.target.value.replace(/\D/g, '').slice(0, 6) })} />
          </div>
        </div>
        <div>
          <label htmlFor="pc-note" className={label}>{t('Note (only you see it)')}</label>
          <input id="pc-note" className={input} value={f.note} maxLength={200} placeholder={t('e.g. Instagram November')} onChange={(e) => setF({ ...f, note: e.target.value })} />
        </div>
        {err && <p className={errorBox}>{err}</p>}
        {msg && <p className="rounded-[12px] bg-ok-soft px-3 py-2.5 text-sm font-semibold text-ok-ink">{msg}</p>}
        <button type="submit" disabled={busy || f.code.length < 3} className={btn}>{busy ? t('Saving…') : t('Make code')}</button>
      </form>

      <div className={`${card} flex flex-col gap-3`}>
        <p className="font-extrabold">{t('Codes')}</p>
        {rows && rows.length === 0 && <p className="text-sm text-mut">{t('No codes yet.')}</p>}
        {rows?.map((c) => {
          const expired = !!c.valid_until && c.valid_until < today
          const full = c.max_uses != null && c.uses >= c.max_uses
          return (
            <div key={c.code} className="flex flex-col gap-2 border-t border-line pt-3 first:border-t-0 first:pt-0">
              <button type="button" aria-expanded={openCode === c.code} onClick={() => setOpenCode(openCode === c.code ? '' : c.code)} className="flex items-start gap-3 text-left">
                <span className="min-w-0 flex-1">
                  <b className="block font-extrabold tracking-wide">{c.code}</b>
                  <span className="block text-sm">{what(c)}</span>
                  <span className="block text-xs text-mut">
                    {t('Used {n}', { n: c.uses })}{c.max_uses != null ? ` / ${c.max_uses}` : ''}
                    {c.valid_until ? ` · ${t('until {date}', { date: day(c.valid_until) })}` : ''}
                    {c.note ? ` · ${c.note}` : ''}
                  </span>
                </span>
                {!c.active ? <Chip>{t('Off')}</Chip> : expired ? <Chip tone="warn">{t('Expired')}</Chip> : full ? <Chip tone="warn">{t('Used up')}</Chip> : <Chip tone="ok">{t('On')}</Chip>}
              </button>
              {openCode === c.code && (
                <div className="flex flex-col gap-2 rounded-[12px] bg-field p-3 text-sm">
                  {c.used_by.length === 0 ? (
                    <p className="text-mut">{t('Nobody used it yet.')}</p>
                  ) : (
                    c.used_by.map((u, i) => (
                      <p key={i} className="flex justify-between gap-2">
                        <span className="min-w-0 truncate"><b>{u.name || '—'}</b> <span className="text-mut">{u.email ?? ''}</span></span>
                        <span className="flex-none text-mut">{day(u.at)}</span>
                      </p>
                    ))
                  )}
                  <button type="button" onClick={() => setActive(c, !c.active)} className={`${btnSmall} self-start ${c.active ? 'text-danger' : ''}`}>
                    {c.active ? t('Switch off') : t('Switch on again')}
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
