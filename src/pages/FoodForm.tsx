import { useEffect, useState } from 'react'
import { addBarcodeFood, type Food, findBarcode, findOwnBarcode, forGrams, macrosMatch, type OnlineFood, searchFoods, searchOnline, shareFood } from '../data/foods'
import BarcodeScanner from './BarcodeScanner'
import { lang, t } from '../lib/i18n'
import { btn, btnDark, btnSecondary, btnSmall, errorBox, hint, input, label, pillOff, pillOn } from '../styles'
import { BottomSheet, Icon } from '../ui'

export type FoodEntry = { name: string; grams: number | null; kcal: number; protein_g: number; carbs_g: number; fat_g: number }
type Picked = { name: string; kcal: number; p: number; c: number; f: number }

// "Log food": search the built-in list (English or Georgian), packaged products online or by barcode,
// pick one, type the grams, and calories and macros are worked out. Typing everything by hand still works.
// opens under the meal it adds to (Nutrition), so the title names the meal
export default function FoodForm({
  mealName,
  onAdd,
  onAddMany,
  onClose,
  recents = [],
  onQuickAdd,
}: {
  mealName: string
  onAdd: (e: FoodEntry) => Promise<string | null>
  // several foods at once (Giorgi, 2026-11-13): "+ Add to list" collects them, "Log all" saves them together
  onAddMany?: (e: FoodEntry[]) => Promise<string | null>
  onClose: () => void
  // "Eat again" (foods of the last 30 days) inside this window since 2026-11-22: one tap logs it,
  // or, while a list is started, puts it on the list
  recents?: (FoodEntry & { id: string })[]
  onQuickAdd?: (r: FoodEntry & { id: string }) => void
}) {
  const [allRecents, setAllRecents] = useState(false)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Picked | null>(null)
  const [grams, setGrams] = useState('100')
  const [online, setOnline] = useState<OnlineFood[] | null>(null)
  const [onlineFailed, setOnlineFailed] = useState(false)
  const [onlineBusy, setOnlineBusy] = useState(false)
  const [barcode, setBarcode] = useState('')
  const [showBarcode, setShowBarcode] = useState(false)
  // the camera scanner (BarcodeScanner.tsx); a scanned code nobody knows opens "add this product"
  const [scanning, setScanning] = useState(false)
  const [newCode, setNewCode] = useState<string | null>(null)
  const [np, setNp] = useState({ name: '', kcal: '', p: '', c: '', f: '' })
  const [manual, setManual] = useState(false)
  const [m, setM] = useState({ name: '', grams: '', kcal: '', p: '', c: '', f: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  // the foods collected with "+ Add to list", not logged yet
  const [bag, setBag] = useState<FoodEntry[]>([])

  // our food list (database), searched a moment after typing stops
  const [local, setLocal] = useState<Food[]>([])
  useEffect(() => {
    const q = query.trim()
    if (!q) return
    let stale = false
    const timer = setTimeout(async () => {
      try {
        const found = await searchFoods(q)
        if (!stale) setLocal(found)
      } catch {
        if (!stale) setLocal([])
      }
    }, 200)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [query])
  const nameOf = (food: Food) => (lang === 'ka' ? food.ka : lang === 'ru' ? food.ru : food.en)
  const g = Number(grams.replace(',', '.'))
  const totals = picked && g > 0 ? forGrams(picked, g) : null

  const pick = (p: Picked) => {
    setPicked(p)
    setGrams('100')
    setErr('')
  }

  const findOnline = async () => {
    if (query.trim().length < 2) return setErr(t('Type at least 2 letters.'))
    setOnlineBusy(true)
    setErr('')
    setOnlineFailed(false)
    try {
      setOnline(await searchOnline(query.trim()))
    } catch {
      // the search could not run (no internet, or localhost, where the server helper does not exist):
      // say only that, not "no products found"
      setOnline([])
      setOnlineFailed(true)
      setErr(t('Online search is not available right now. Try the barcode or type it by hand.'))
    } finally {
      setOnlineBusy(false)
    }
  }

  const lookup = async (code: string) => {
    const clean = code.replace(/\D/g, '')
    if (clean.length < 6) return setErr(t('A barcode has 6 to 14 digits.'))
    setOnlineBusy(true)
    setErr('')
    try {
      // our own list first (the admin's and trainees' products with a barcode), then the online product list
      const own = await findOwnBarcode(clean)
      if (own) return pick({ name: nameOf(own), kcal: own.kcal, p: own.p, c: own.c, f: own.f })
      const food = await findBarcode(clean).catch(() => null)
      if (food) return pick({ name: food.brand ? `${food.name} (${food.brand})` : food.name, kcal: food.kcal, p: food.p, c: food.c, f: food.f })
      // nobody knows it: add it once from the label (113)
      setShowBarcode(false)
      setNp({ name: '', kcal: '', p: '', c: '', f: '' })
      setNewCode(clean)
    } catch {
      setErr(t('No product found for this barcode.'))
    } finally {
      setOnlineBusy(false)
    }
  }
  const findCode = () => lookup(barcode)

  const saveNewProduct = () => {
    if (!newCode) return
    if (np.name.trim().length < 2) return setErr(t('Type the product name.'))
    if (![np.kcal, np.p, np.c, np.f].every((v) => v.trim())) return setErr(t('Type kcal, protein, carbs and fat from the label (0 if there is none).'))
    const x = (v: string) => Math.max(0, Number(v.replace(',', '.')) || 0)
    const per100 = { kcal: x(np.kcal), p: x(np.p), c: x(np.c), f: x(np.f) }
    if (per100.kcal <= 0 || per100.kcal > 900 || per100.p + per100.c + per100.f > 105) return setErr(t('Check the numbers: they should be for 100 g.'))
    if (!macrosMatch(per100)) return setErr(t("Check the numbers: the calories don't match protein, carbs and fat."))
    const name = np.name.trim().slice(0, 120)
    addBarcodeFood(newCode, name, per100).catch(() => {})
    setNewCode(null)
    pick({ name, ...per100 })
  }

  // true when the food was logged
  const save = async (entry: FoodEntry) => {
    setBusy(true)
    setErr('')
    const e = await onAdd(entry)
    setBusy(false)
    if (e) {
      setErr(e)
      return false
    }
    setPicked(null)
    setQuery('')
    setOnline(null)
    setM({ name: '', grams: '', kcal: '', p: '', c: '', f: '' })
    return true
  }

  const pickedEntry = (): FoodEntry | null => {
    if (!picked || !totals || g > 5000) {
      setErr(t('Type how many grams.'))
      return null
    }
    return { name: picked.name.slice(0, 120), grams: Math.round(g), ...totals }
  }
  const addPicked = () => {
    const e = pickedEntry()
    if (e) save(e)
  }

  // "+ Add to list": keep the food, clear the box for the next one
  const toBag = (e: FoodEntry | null) => {
    if (!e) return
    if (bag.length >= 20) return setErr(t('Up to 20 foods at once.'))
    setErr('')
    setBag((b) => [...b, e])
    setPicked(null)
    setManual(false)
    setQuery('')
    setOnline(null)
    setGrams('100')
    setM({ name: '', grams: '', kcal: '', p: '', c: '', f: '' })
  }
  const logAll = async () => {
    if (!onAddMany || bag.length === 0) return
    setBusy(true)
    setErr('')
    const e = await onAddMany(bag)
    setBusy(false)
    if (e) return setErr(e)
    setBag([])
  }
  const close = () => {
    if (bag.length > 0 && !window.confirm(t('Your list is not logged yet. Close anyway?'))) return
    onClose()
  }
  const bagKcal = bag.reduce((sum, x) => sum + x.kcal, 0)

  const manualEntry = (): { entry: FoodEntry; exact: FoodEntry } | null => {
    if (m.name.trim().length < 2) {
      setErr(t('Type food name.'))
      return null
    }
    // empty boxes saved as 0 and the day's bars stayed empty (0 is fine if typed, e.g. water)
    if (![m.kcal, m.p, m.c, m.f].every((v) => v.trim())) {
      setErr(t("Type kcal, protein, carbs and fat (0 if there is none). If you don't know them, search the food instead."))
      return null
    }
    const n = (v: string) => Math.max(0, Math.round(Number(v.replace(',', '.')) || 0))
    const gr = n(m.grams)
    // the exact numbers as typed, so the database's per 100 g values are not rounded twice
    const x = (v: string) => Math.max(0, Number(v.replace(',', '.')) || 0)
    const entry = { name: m.name.trim().slice(0, 120), grams: gr > 0 && gr <= 5000 ? gr : null, kcal: n(m.kcal), protein_g: n(m.p), carbs_g: n(m.c), fat_g: n(m.f) }
    return { entry, exact: { ...entry, kcal: x(m.kcal), protein_g: x(m.p), carbs_g: x(m.c), fat_g: x(m.f) } }
  }
  const addManual = () => {
    const me = manualEntry()
    if (!me) return
    save(me.entry).then((ok) => {
      // typed by hand: also into the food database for everyone (per 100 g), in the background
      if (ok && me.entry.grams) shareFood(me.exact).catch(() => {})
    })
  }
  const manualToBag = () => {
    const me = manualEntry()
    if (!me) return
    if (me.entry.grams) shareFood(me.exact).catch(() => {})
    toBag(me.entry)
  }

  return (
    // slides up from the bottom (Giorgi, 2026-11-22: the box inside the meal list looked cheap)
    <BottomSheet title={t('Add to {meal}', { meal: mealName })} onClose={close}>
    <div className="flex flex-col gap-3">

      {/* the foods collected with "+ Add to list" */}
      {bag.length > 0 && (
        <div className="rounded-[14px] border-[1.5px] border-ok/40 bg-ok-soft p-3">
          <p className="text-[13px] font-extrabold text-ok-ink">{bag.length === 1 ? t('On the list · 1 food') : t('On the list · {n} foods', { n: bag.length })}</p>
          <ul className="mt-1 flex flex-col">
            {bag.map((x, i) => (
              <li key={i} className="flex items-center justify-between gap-2 text-sm tabular-nums">
                <span className="min-w-0 truncate">{x.name}{x.grams ? ` · ${x.grams} ${t('g')}` : ''}</span>
                <span className="flex flex-none items-center gap-1">
                  <b>{x.kcal} {t('kcal')}</b>
                  <button type="button" aria-label={t('Delete {name}', { name: x.name })} onClick={() => setBag((b) => b.filter((_, k) => k !== i))} className="flex h-9 min-h-0 w-9 items-center justify-center rounded-full text-mut"><Icon name="x" className="h-4 w-4" /></button>
                </span>
              </li>
            ))}
          </ul>
          <button type="button" disabled={busy} onClick={logAll} className={`${btnDark} mt-2 h-[50px] w-full tabular-nums`}>
            {busy ? t('Saving…') : t('Log all {n} · {kcal} kcal', { n: bag.length, kcal: bagKcal })}
          </button>
        </div>
      )}


      {err && <p className={errorBox}>{err}</p>}

      {picked ? (
        // 2. how much
        <div className="flex flex-col gap-3">
          <div className="rounded-[14px] bg-sec-soft px-4 py-3">
            <p className="font-extrabold text-sec-ink">{picked.name}</p>
            <p className="text-sm text-sec-ink">{t('Per 100 g: {kcal} kcal · P {p} · C {c} · F {f}', { kcal: Math.round(picked.kcal), p: Math.round(picked.p), c: Math.round(picked.c), f: Math.round(picked.f) })}</p>
          </div>
          <div>
            <label htmlFor="ff-grams" className={label}>{t('How many grams?')}</label>
            <input id="ff-grams" className={input} inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} autoFocus />
            <div className="mt-2 flex flex-wrap gap-2">
              {[50, 100, 150, 200, 300].map((n) => (
                <button key={n} type="button" onClick={() => setGrams(String(n))} className={grams === String(n) ? pillOn : pillOff}>{n} {t('g')}</button>
              ))}
            </div>
          </div>
          {totals && (
            <p className="big text-center text-[22px]">
              {t('{kcal} kcal · P {p} · C {c} · F {f}', { kcal: totals.kcal, p: totals.protein_g, c: totals.carbs_g, f: totals.fat_g })}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setPicked(null)} className={btnSecondary}>{t('Back')}</button>
            <button type="button" disabled={busy} onClick={addPicked} className={`${btn} h-11`}>{busy ? t('Saving…') : t('Add food')}</button>
          </div>
          {onAddMany && (
            <button type="button" disabled={busy} onClick={() => toBag(pickedEntry())} className="h-11 text-[15px] font-extrabold text-pri-ink">{t('+ Add to list and pick another food')}</button>
          )}
        </div>
      ) : newCode ? (
        // a scanned product nobody knows yet: name + per-100 g numbers from the label (113)
        <div className="flex flex-col gap-3">
          <div className="rounded-[14px] bg-pri-soft p-3 text-sm">
            <b className="block">{t("We don't know this product yet")}</b>
            {t('Add it once from the label and everyone will find it.')}
          </div>
          <div className="flex items-center justify-between rounded-[12px] border border-line px-3 py-2 text-sm">
            <span className="text-mut">{t('Barcode')}</span>
            <b className="tabular-nums">{newCode}</b>
          </div>
          <div>
            <label htmlFor="np-name" className={label}>{t('Product name')}</label>
            <input id="np-name" className={input} placeholder={t('e.g. Sante yogurt 2.5%')} value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} />
          </div>
          <p className="text-[13px] font-extrabold text-mut">{t('From the label, per 100 g:')}</p>
          <div className="grid grid-cols-2 gap-2">
            {([['np-k', 'kcal', 'kcal'], ['np-p', 'Protein g', 'p'], ['np-c', 'Carbs g', 'c'], ['np-f', 'Fat g', 'f']] as const).map(([fid, lbl, key]) => (
              <div key={fid}>
                <label htmlFor={fid} className={label}>{t(lbl)}</label>
                <input id={fid} className={input} inputMode="decimal" placeholder="0" value={np[key]} onChange={(e) => setNp({ ...np, [key]: e.target.value })} />
              </div>
            ))}
          </div>
          <p className={hint}>{t('Nobody sees who added it. The PockFit team checks it.')}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setNewCode(null); setErr('') }} className={btnSecondary}>{t('Back')}</button>
            <button type="button" onClick={saveNewProduct} className={`${btn} h-11`}>{t('Save and pick grams')}</button>
          </div>
        </div>
      ) : manual ? (
        // typing it all by hand (e.g. from a label)
        <div className="flex flex-col gap-3">
          <div>
            <label htmlFor="ff-name" className={label}>{t('Food')}</label>
            <input id="ff-name" className={input} placeholder={t('e.g. Oats')} value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {([['ff-g', 'Grams (optional)', 'grams'], ['ff-k', 'kcal', 'kcal'], ['ff-p', 'Protein g', 'p'], ['ff-c', 'Carbs g', 'c'], ['ff-f', 'Fat g', 'f']] as const).map(([fid, lbl, key]) => (
              <div key={fid}>
                <label htmlFor={fid} className={label}>{t(lbl)}</label>
                <input id={fid} className={input} inputMode="decimal" placeholder="0" value={m[key]} onChange={(e) => setM({ ...m, [key]: e.target.value })} />
              </div>
            ))}
          </div>
          <p className={hint}>{t('With grams typed, this food is also added to the food search for everyone (per 100 g). Nobody sees who added it.')}</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setManual(false)} className={btnSecondary}>{t('Back')}</button>
            <button type="button" disabled={busy} onClick={addManual} className={`${btn} h-11`}>{busy ? t('Saving…') : t('Add food')}</button>
          </div>
          {onAddMany && (
            <button type="button" disabled={busy} onClick={manualToBag} className="h-11 text-[15px] font-extrabold text-pri-ink">{t('+ Add to list and pick another food')}</button>
          )}
        </div>
      ) : (
        // 1. find the food
        <div className="flex flex-col gap-3">
          {/* stays at the top while the sheet scrolls (iPhone keyboard, Giorgi 2026-11-22) */}
          <div className="sticky top-0 z-10 -mx-5 bg-card px-5 py-1">
          <label className="flex h-[52px] items-center gap-2.5 rounded-[16px] bg-field px-4 text-mut">
            <Icon name="search" className="h-5 w-5 flex-none" />
            <span className="sr-only">{t('Search foods')}</span>
            <input
              className="h-full min-w-0 flex-1 bg-transparent text-ink placeholder:text-mut focus:outline-none"
              placeholder={t('Search foods, e.g. chicken')}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setOnline(null); setOnlineFailed(false); setErr('') }}
              autoComplete="off"
            />
          </label>
          </div>

          {query.trim() && (
            <div className="max-h-72 overflow-y-auto rounded-[14px] bg-field">
              {local.map((food, i) => (
                <button key={`${food.en}-${i}`} type="button" onClick={() => pick({ name: nameOf(food), kcal: food.kcal, p: food.p, c: food.c, f: food.f })} className="flex w-full items-center gap-2 border-b border-line px-4 py-2.5 text-left last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{nameOf(food)}</span>
                    {food.user && <span className="block text-xs text-mut">{t('Added by a user')}</span>}
                  </span>
                  <span className="flex-none text-xs text-mut">{t('{kcal} kcal / 100 g', { kcal: food.kcal })}</span>
                </button>
              ))}
              {online?.map((food, i) => (
                <button key={`on-${i}`} type="button" onClick={() => pick({ name: food.brand ? `${food.name} (${food.brand})` : food.name, kcal: food.kcal, p: food.p, c: food.c, f: food.f })} className="flex w-full items-center gap-2 border-b border-line px-4 py-2.5 text-left last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{food.name}</span>
                    {food.brand && <span className="block text-xs text-mut">{food.brand}</span>}
                  </span>
                  <span className="flex-none text-xs text-mut">{t('{kcal} kcal / 100 g', { kcal: food.kcal })}</span>
                </button>
              ))}
              {local.length === 0 && (!online || online.length === 0) && <p className="px-4 py-3 text-sm text-mut">{t('Nothing matches')}</p>}
              {online && online.length === 0 && !onlineFailed && <p className="border-t border-line px-4 py-3 text-sm font-semibold text-ink">{t('No packaged products found online. Try the name in English (e.g. snickers), or type the barcode.')}</p>}
            </div>
          )}

          {query.trim().length >= 2 && online === null && (
            <button type="button" disabled={onlineBusy} onClick={findOnline} className="flex h-11 items-center justify-center gap-2 rounded-[12px] bg-pri-soft px-4 text-sm font-bold text-pri-ink disabled:opacity-60">
              <Icon name="search" className="h-4 w-4" />
              {onlineBusy ? t('Searching…') : t('Search packaged products online')}
            </button>
          )}

          {showBarcode ? (
            <div className="flex items-center gap-2">
              <label htmlFor="ff-code" className="sr-only">{t('Barcode number')}</label>
              <input id="ff-code" className={input} inputMode="numeric" placeholder={t('Barcode number')} value={barcode} onChange={(e) => setBarcode(e.target.value)} />
              <button type="button" disabled={onlineBusy} onClick={findCode} className={`${btnSmall} h-12 px-4`}>{t('Find')}</button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => { setErr(''); setScanning(true) }} className="flex min-h-[60px] items-center gap-3 rounded-[16px] border-[1.5px] border-line p-3 text-left text-[14px] font-extrabold leading-tight">
                <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px] bg-sec-soft text-sec-ink"><Icon name="barcode" className="h-5 w-5" /></span>
                {t('Scan a barcode')}
              </button>
              <button type="button" onClick={() => setManual(true)} className="flex min-h-[60px] items-center gap-3 rounded-[16px] border-[1.5px] border-line p-3 text-left text-[14px] font-extrabold leading-tight">
                <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px] bg-pri-soft text-pri-ink"><Icon name="pencil" className="h-5 w-5" /></span>
                {t('Enter by hand')}
              </button>
            </div>
          )}

          {/* "Eat again": shown while nothing is typed */}
          {!query.trim() && recents.length > 0 && onQuickAdd && (
            <div>
              <p className="mt-1 text-[13px] font-extrabold text-mut">{t('Eat again')}</p>
              <ul className="flex flex-col">
                {(allRecents ? recents : recents.slice(0, 5)).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-bold">{r.name}</span>
                      <span className="block text-xs tabular-nums text-mut">{r.grams ? `${Number(r.grams)} ${t('g')} · ` : ''}{r.kcal} {t('kcal')}</span>
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={bag.length > 0 ? t('Add {name} to the list', { name: r.name }) : t('Add {name}', { name: r.name })}
                      onClick={() => {
                        const { id: _id, ...entry } = r
                        if (bag.length > 0) toBag(entry)
                        else onQuickAdd(r)
                      }}
                      className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-pri text-on-pri disabled:opacity-50"
                    >
                      <Icon name="plus" className="h-5 w-5" strokeWidth={2.5} />
                    </button>
                  </li>
                ))}
              </ul>
              {recents.length > 5 && (
                <button type="button" aria-expanded={allRecents} onClick={() => setAllRecents(!allRecents)} className="h-10 text-sm font-extrabold text-pri-ink">
                  {allRecents ? t('Show less') : t('Show more ({n})', { n: recents.length - 5 })}
                </button>
              )}
            </div>
          )}
          <p className={`text-center text-xs text-mut`}>{t('Values are typical averages. For packaged food the label is most exact.')}</p>
        </div>
      )}
    </div>
    {scanning && (
      <BarcodeScanner
        onClose={() => setScanning(false)}
        onType={() => { setScanning(false); setShowBarcode(true) }}
        onCode={(code) => { setScanning(false); setBarcode(code); lookup(code) }}
      />
    )}
    </BottomSheet>
  )
}
