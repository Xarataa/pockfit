import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { supabase } from '../lib/supabase'
import { FEATURES } from '../lib/features'
import { btn, btnSecondary, btnSmall, card, errorBox, hint } from '../styles'
import { Chip, Icon, PlateLoader, Segmented } from '../ui'
import { t } from '../lib/i18n'

// Admin → Updates (63_feature_switches.sql): one switch per planned module. Off = nobody, Chosen =
// only the accounts picked here, On = everyone. The database checks is_admin() for every change.
type Mode = 'off' | 'chosen' | 'on'
type Account = { id: string; full_name: string | null; email: string | null; role: string | null }
type Row = { key: string; update_no: number; mode: Mode; changed_at: string; accounts: Account[] }

export default function AdminUpdates() {
  const [rows, setRows] = useKept<Row[]>('AdminUpdates.rows', [])
  const [loaded, setLoaded] = useKept('AdminUpdates.loaded', false)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const run = async () => {
      const { data, error } = await supabase.rpc('admin_features')
      setErr(error ? error.message : '')
      setRows((data as Row[]) ?? [])
      setLoaded(true)
    }
    run()
  }, [tick])

  const reload = () => setTick((n) => n + 1)
  const updates = [...new Set(rows.map((r) => r.update_no))]
  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div>
        <p className="font-extrabold">{t('Updates')}</p>
        <p className={hint}>{t('Each update is built early and stays hidden. Pick who gets it; people see a change the next time they open the app.')}</p>
      </div>
      {err && <p className={errorBox}>{err}</p>}
      {!loaded ? (
        <PlateLoader />
      ) : rows.length === 0 && !err ? (
        <p className="text-sm text-mut">{t('No updates yet.')}</p>
      ) : (
        updates.map((n) => (
          <div key={n} className="flex flex-col gap-2">
            <p className="text-xs font-bold text-mut">{n === 0 ? t('Launch') : t('Update {n}', { n })}</p>
            {rows.filter((r) => r.update_no === n).map((r) => <Switch key={r.key} row={r} onChange={reload} />)}
          </div>
        ))
      )}
    </div>
  )
}

function Switch({ row, onChange }: { row: Row; onChange: () => void }) {
  const info = FEATURES.find((f) => f.key === row.key)
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true)
    setErr('')
    const { error } = await fn()
    setBusy(false)
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    onChange()
  }
  const setMode = (mode: Mode) => {
    if (mode === row.mode || busy) return
    // switching on for everyone is the update-day step: ask first
    if (mode === 'on') return setAsk(true)
    run(() => supabase.rpc('admin_set_feature_mode', { feature_key: row.key, new_mode: mode }))
  }

  const modeChip =
    row.mode === 'on' ? <Chip tone="ok">{t('On for everyone')}</Chip>
      : row.mode === 'chosen' ? <Chip tone="sec">{t('{n} chosen', { n: row.accounts.length })}</Chip>
        : <Chip>{t('Off')}</Chip>
  return (
    <div className="flex flex-col gap-2 rounded-[12px] bg-field p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-extrabold">{info ? t(info.name) : row.key}</p>
          {info && <p className="text-sm text-mut">{t(info.about)}</p>}
        </div>
        <div className="flex flex-none flex-col items-end gap-1">
          {modeChip}
          {info && !info.built && <Chip tone="warn">{t('Not built yet')}</Chip>}
        </div>
      </div>
      <Segmented<Mode>
        options={[
          { value: 'off', label: t('Off') },
          { value: 'chosen', label: t('Chosen') },
          { value: 'on', label: t('On') },
        ]}
        value={row.mode}
        onChange={setMode}
      />
      {ask && (
        <div className="flex flex-col gap-2 rounded-[12px] bg-card p-3">
          <p className="text-sm font-bold">{t('Switch on for everyone? Every coach and client gets it the next time they open the app.')}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setAsk(false)} className={btnSecondary}>{t('Cancel')}</button>
            <button
              type="button"
              disabled={busy}
              onClick={() => { setAsk(false); run(() => supabase.rpc('admin_set_feature_mode', { feature_key: row.key, new_mode: 'on' })) }}
              className={`${btn} h-11`}
            >
              {t('Switch on')}
            </button>
          </div>
        </div>
      )}
      {err && <p className={errorBox}>{err}</p>}
      {row.mode === 'chosen' && <Chosen row={row} busy={busy} run={run} />}
    </div>
  )
}

// the accounts that get the module while the switch is on Chosen, plus a search to add more
function Chosen({ row, busy, run }: { row: Row; busy: boolean; run: (fn: () => PromiseLike<{ error: { message: string } | null }>) => Promise<void> }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<Account[]>([])
  // the search the results belong to (so "No accounts found" waits for the answer)
  const [done, setDone] = useState('')

  useEffect(() => {
    const search = q.trim()
    if (search.length < 2) return
    const timer = setTimeout(async () => {
      const { data } = await supabase.rpc('admin_find_accounts', { search })
      setFound((data as Account[]) ?? [])
      setDone(search)
    }, 300)
    return () => clearTimeout(timer)
  }, [q])

  const roleLabel = (r: string | null) => (r === 'coach' ? t('Coach') : t('Client'))
  const chosen = new Set(row.accounts.map((a) => a.id))
  const who = (a: Account) => (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm font-bold">{a.full_name || t('(no name)')} <span className="font-normal text-mut">· {roleLabel(a.role)}</span></span>
      <span className="block truncate text-xs text-mut">{a.email ?? '—'}</span>
    </span>
  )
  return (
    <div className="flex flex-col gap-2">
      {row.accounts.length === 0 ? (
        <p className="text-sm text-mut">{t('Nobody chosen yet. Search below to add an account.')}</p>
      ) : (
        <div className="flex flex-col">
          {row.accounts.map((a) => (
            <div key={a.id} className="flex items-center gap-2 border-t border-line py-2 first:border-t-0">
              {who(a)}
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => supabase.rpc('admin_feature_remove_account', { feature_key: row.key, account: a.id }))}
                className={btnSmall}
              >
                {t('Remove')}
              </button>
            </div>
          ))}
        </div>
      )}
      <label className="flex h-11 items-center gap-2 rounded-[14px] border border-line bg-card px-3 text-mut">
        <Icon name="search" className="h-5 w-5 flex-none" />
        <span className="sr-only">{t('Add an account by name or email')}</span>
        <input className="h-full min-w-0 flex-1 bg-transparent text-ink placeholder:text-mut focus:outline-none" placeholder={t('Add an account by name or email')} value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {q.trim().length >= 2 && found.filter((a) => !chosen.has(a.id)).map((a) => (
        <div key={a.id} className="flex items-center gap-2">
          {who(a)}
          <button
            type="button"
            disabled={busy}
            onClick={() => { setQ(''); run(() => supabase.rpc('admin_feature_add_account', { feature_key: row.key, account: a.id })) }}
            className={btnSmall}
          >
            {t('Add')}
          </button>
        </div>
      ))}
      {q.trim().length >= 2 && done === q.trim() && found.length === 0 &&<p className="text-sm text-mut">{t('No accounts found.')}</p>}
    </div>
  )
}
