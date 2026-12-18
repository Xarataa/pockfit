import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { supabase } from '../lib/supabase'
import { btn, btnSecondary, btnSmall, card, errorBox, input, label, pillOff, pillOn } from '../styles'
import { Chip, Icon } from '../ui'
import { t } from '../lib/i18n'
import BarcodeScanner from './BarcodeScanner'

// Admin panel, step 8 (48_food_database.sql): every food in the app's food search, values per 100 g,
// English + Georgian names, optional barcode. Hidden foods stay in the list here but not in searches.
// user_added: typed by a trainee (62), shows under "Added by trainees" until OK / Fix / Delete
type Row = { id: number; name_en: string; name_ka: string; name_ru: string; kcal: number; protein: number; carbs: number; fat: number; barcode: string | null; hidden: boolean; user_added: boolean; created_at: string }
type Draft = { id: number | null; name_en: string; name_ka: string; name_ru: string; kcal: string; protein: string; carbs: string; fat: string; barcode: string; hidden: boolean }

const blank: Draft = { id: null, name_en: '', name_ka: '', name_ru: '', kcal: '', protein: '', carbs: '', fat: '', barcode: '', hidden: false }

export default function AdminFoods() {
  const [list, setList] = useKept<Row[]>('AdminFoods.AdminFoods.list', [])
  const [q, setQ] = useState('')
  // the list starts closed so the page stays short; searching opens it
  const [listOpen, setListOpen] = useState(false)
  const [show, setShow] = useState<'shown' | 'hidden' | 'users'>('shown')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [msg, setMsg] = useState('')
  const [tick, setTick] = useState(0)
  // a short list first; Show more adds 30 at a time
  const [limit, setLimit] = useState(30)

  useEffect(() => {
    const run = async () => {
      const { data, error } = await supabase.from('foods').select('id,name_en,name_ka,name_ru,kcal,protein,carbs,fat,barcode,hidden,user_added,created_at').order('name_en').limit(5000)
      if (error) setMsg(error.message)
      setList((data as Row[]) ?? [])
    }
    run()
  }, [tick])

  const query = q.trim().toLowerCase()
  const fromUsers = list.filter((x) => x.user_added).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const inTab = show === 'users' ? fromUsers : list.filter((x) => (show === 'hidden' ? x.hidden : !x.hidden))
  const matches = query
    ? inTab.filter((x) => x.name_en.toLowerCase().includes(query) || x.name_ka.toLowerCase().includes(query) || (x.name_ru ?? '').toLowerCase().includes(query) || (x.barcode ?? '').includes(query))
    : inTab
  const shown = matches.slice(0, limit)

  // a trainee's food: OK keeps it as it is (the tag goes), Delete removes it (old food logs keep their numbers)
  const approve = async (x: Row) => {
    const { error } = await supabase.from('foods').update({ user_added: false, updated_at: new Date().toISOString() }).eq('id', x.id)
    setMsg(error ? t('Could not save:') + ' ' + error.message : t('Saved "{name}".', { name: x.name_en }))
    setTick((n) => n + 1)
  }
  const remove = async (x: Row) => {
    const { error } = await supabase.from('foods').delete().eq('id', x.id)
    setMsg(error ? t('Could not save:') + ' ' + error.message : t('Deleted "{name}".', { name: x.name_en }))
    setTick((n) => n + 1)
  }

  const open = (x: Row) => setDraft({
    id: x.id, name_en: x.name_en, name_ka: x.name_ka, name_ru: x.name_ru ?? '', kcal: String(x.kcal), protein: String(x.protein), carbs: String(x.carbs),
    fat: String(x.fat), barcode: x.barcode ?? '', hidden: x.hidden,
  })

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-extrabold">{t('Foods')}</p>
        {!draft && <button type="button" onClick={() => { setDraft(blank); setMsg('') }} className={btnSmall}>{t('+ New')}</button>}
      </div>
      {msg && <p className="text-sm font-semibold text-ok-ink">{msg}</p>}

      {draft ? (
        <Editor
          draft={draft}
          onClose={(saved) => {
            setDraft(null)
            if (saved) {
              setMsg(saved)
              setTick((n) => n + 1)
            }
          }}
        />
      ) : (
        <>
          <label className="flex h-11 items-center gap-2 rounded-[14px] border border-line bg-field px-3 text-mut">
            <Icon name="search" className="h-5 w-5 flex-none" />
            <span className="sr-only">{t('Search foods or barcode')}</span>
            <input className="h-full min-w-0 flex-1 bg-transparent text-ink placeholder:text-mut focus:outline-none" placeholder={t('Search foods or barcode')} value={q} onChange={(e) => { setQ(e.target.value); setLimit(30); if (!e.target.value) setListOpen(false) }} />
          </label>
          <div className="flex gap-1.5">
            <button type="button" aria-pressed={show === 'shown'} onClick={() => setShow('shown')} className={`${show === 'shown' ? pillOn : pillOff} px-3`}>{t('In search')} {list.filter((x) => !x.hidden).length}</button>
            <button type="button" aria-pressed={show === 'hidden'} onClick={() => setShow('hidden')} className={`${show === 'hidden' ? pillOn : pillOff} px-3`}>{t('Hidden')} {list.filter((x) => x.hidden).length}</button>
            <button type="button" aria-pressed={show === 'users'} onClick={() => { setShow('users'); setListOpen(true) }} className={`${show === 'users' ? pillOn : pillOff} px-3`}>{t('Added by trainees')} {fromUsers.length}</button>
          </div>
          <button type="button" aria-expanded={listOpen || !!query} onClick={() => { if (listOpen || query) { setListOpen(false); setQ('') } else setListOpen(true) }} className="flex h-10 items-center gap-1.5 self-start text-sm font-extrabold text-pri-ink">
            <Icon name={listOpen || query ? 'up' : 'down'} className="h-4 w-4" />
            {listOpen || query ? t('Hide list') : t('Show list ({n})', { n: matches.length })}
          </button>
          {(listOpen || !!query) && (
            <div className="flex flex-col">
              {shown.map((x) => show === 'users' ? (
                <div key={x.id} className="flex flex-col gap-2 border-t border-line py-2.5 first:border-t-0">
                  <div>
                    <p className="font-extrabold">{x.name_en}</p>
                    <p className="text-xs text-mut tabular-nums">
                      {t('{kcal} kcal / 100 g', { kcal: Number(x.kcal) })} · {t('P')} {Number(x.protein)} · {t('C')} {Number(x.carbs)} · {t('F')} {Number(x.fat)} · {new Date(x.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button type="button" onClick={() => { open(x); setMsg('') }} className={btnSecondary}>{t('Fix')}</button>
                    <button type="button" onClick={() => approve(x)} className={btnSmall}>{t('OK')}</button>
                    <button type="button" onClick={() => remove(x)} className={btnSecondary}>{t('Delete')}</button>
                  </div>
                </div>
              ) : (
                <button key={x.id} type="button" onClick={() => { open(x); setMsg('') }} className="flex items-center gap-3 border-t border-line py-2.5 text-left first:border-t-0">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold">{x.name_en}</span>
                    <span className="block truncate text-sm text-mut">{x.name_ka || t('No Georgian name yet')}</span>
                    <span className="block text-xs text-mut tabular-nums">
                      {t('{kcal} kcal / 100 g', { kcal: Number(x.kcal) })} · {t('P')} {Number(x.protein)} · {t('C')} {Number(x.carbs)} · {t('F')} {Number(x.fat)}
                    </span>
                  </span>
                  {x.user_added && <Chip tone="warn">{t('From a trainee')}</Chip>}
                  {x.barcode && <Chip>{t('Barcode')}</Chip>}
                </button>
              ))}
              {shown.length === 0 && <p className="text-sm text-mut">{t('Nothing matches')}</p>}
              {matches.length > shown.length && (
                <button type="button" onClick={() => setLimit((n) => n + 30)} className={`${btnSecondary} mt-2`}>
                  {t('Show more ({n} left)', { n: matches.length - shown.length })}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// add or edit one food (values per 100 g)
function Editor({ draft, onClose }: { draft: Draft; onClose: (saved: string | null) => void }) {
  const [d, setD] = useState<Draft>(draft)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [scanning, setScanning] = useState(false)
  const set = (p: Partial<Draft>) => setD((old) => ({ ...old, ...p }))
  const num = (v: string) => Number(v.replace(',', '.'))

  const save = async () => {
    setErr('')
    if (d.name_en.trim().length < 2) return setErr(t('Type the English name.'))
    const kcal = num(d.kcal), protein = num(d.protein || '0'), carbs = num(d.carbs || '0'), fat = num(d.fat || '0')
    if (!Number.isFinite(kcal) || kcal < 0 || kcal > 1000) return setErr(t('kcal per 100 g must be 0 to 1000.'))
    if ([protein, carbs, fat].some((v) => !Number.isFinite(v) || v < 0 || v > 100)) return setErr(t('Protein, carbs and fat per 100 g must be 0 to 100.'))
    const barcode = d.barcode.replace(/\D/g, '')
    if (barcode && (barcode.length < 6 || barcode.length > 14)) return setErr(t('A barcode has 6 to 14 digits.'))
    setBusy(true)
    const row = {
      name_en: d.name_en.trim().slice(0, 120), name_ka: d.name_ka.trim().slice(0, 120), name_ru: d.name_ru.trim().slice(0, 120),
      kcal, protein, carbs, fat, barcode: barcode || null, hidden: d.hidden, user_added: false, updated_at: new Date().toISOString(),
    }
    const { error } = d.id ? await supabase.from('foods').update(row).eq('id', d.id) : await supabase.from('foods').insert(row)
    setBusy(false)
    if (error) {
      return setErr(error.code === '23505' ? t('Another food already has this barcode.') : t('Could not save:') + ' ' + error.message)
    }
    onClose(d.id ? t('Saved "{name}".', { name: row.name_en }) : t('Added "{name}".', { name: row.name_en }))
  }

  const field = (key: 'kcal' | 'protein' | 'carbs' | 'fat', text: string) => (
    <div key={key}>
      <label htmlFor={`af-${key}`} className={label}>{text}</label>
      <input id={`af-${key}`} className={input} inputMode="decimal" placeholder="0" value={d[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </div>
  )

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-bold text-mut">{d.id ? t('Edit food') : t('New food')} · {t('values per 100 g')}</p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="af-en" className={label}>{t('Name (English)')}</label>
          <input id="af-en" className={input} maxLength={120} value={d.name_en} onChange={(e) => set({ name_en: e.target.value })} />
        </div>
        <div>
          <label htmlFor="af-ka" className={label}>{t('Name (Georgian)')}</label>
          <input id="af-ka" className={input} maxLength={120} value={d.name_ka} onChange={(e) => set({ name_ka: e.target.value })} />
        </div>
      </div>
      <div>
        <label htmlFor="af-ru" className={label}>{t('Name (Russian)')}</label>
        <input id="af-ru" className={input} maxLength={120} value={d.name_ru} onChange={(e) => set({ name_ru: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {field('kcal', t('kcal'))}
        {field('protein', t('Protein g'))}
        {field('carbs', t('Carbs g'))}
        {field('fat', t('Fat g'))}
      </div>
      <div>
        <label htmlFor="af-code" className={label}>{t('Barcode (optional)')}</label>
        <div className="flex gap-2">
          <input id="af-code" className={input} inputMode="numeric" maxLength={20} value={d.barcode} onChange={(e) => set({ barcode: e.target.value })} placeholder={t('Number under the bars')} />
          {/* in the shop: scan instead of typing (BarcodeScanner.tsx) */}
          <button type="button" onClick={() => setScanning(true)} aria-label={t('Scan a barcode')} className="flex h-12 w-12 flex-none items-center justify-center rounded-[14px] bg-sec-soft text-sec-ink">
            <Icon name="barcode" className="h-5 w-5" />
          </button>
        </div>
      </div>
      {scanning && (
        <BarcodeScanner
          onClose={() => setScanning(false)}
          onType={() => { setScanning(false); document.getElementById('af-code')?.focus() }}
          onCode={(code) => { setScanning(false); set({ barcode: code }) }}
        />
      )}
      <div className="flex gap-1.5">
        <button type="button" aria-pressed={!d.hidden} onClick={() => set({ hidden: false })} className={`${!d.hidden ? pillOn : pillOff} px-3`}>{t('In search')}</button>
        <button type="button" aria-pressed={d.hidden} onClick={() => set({ hidden: true })} className={`${d.hidden ? pillOn : pillOff} px-3`}>{t('Hidden')}</button>
      </div>
      {err && <p className={errorBox}>{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onClose(null)} className={btnSecondary}>{t('Cancel')}</button>
        <button type="button" disabled={busy} onClick={save} className={`${btn} h-11`}>{busy ? t('Saving…') : t('Save')}</button>
      </div>
    </div>
  )
}
