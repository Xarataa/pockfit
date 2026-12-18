import { didSomething } from '../lib/firstAction'
import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { Link } from 'react-router-dom'
import { FOOD_MILESTONES, foodStreak } from '../lib/brag'
import { addDays, fmtDate, localDate, parseLocalDate } from '../lib/date'
import { getMyClientRow } from '../lib/coach'
import { currentUser, supabase } from '../lib/supabase'
import { btn, btnSecondary, btnSmall, errorBox, formBox, input, label, list } from '../styles'
import { Icon, IntakeSummary, Loading, Screen } from '../ui'
import FoodForm, { type FoodEntry } from './FoodForm'
import NutritionHistory from './NutritionHistory'
import MacroFields from './MacroFields'
import { t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import WaterCard from './WaterCard'
import { EatBackPicker, NutritionActivities } from './ActivitiesCard'
import { eatBackKcal } from '../lib/activities'

// water_ml: daily water goal (67_water.sql); eat_back: 0 / 50 / 100 % of activity calories (81_activities.sql)
type Target = { kcal: number; protein_g: number; carbs_g: number; fat_g: number; coach_note: string | null; water_ml?: number | null; eat_back?: number }
type Log = { id: string; meal: string; name: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number; grams?: number | null }
// "My meals" (95_my_meals.sql): foods saved under a name, logged again with one tap
type MyMeal = { id: string; name: string; items: FoodEntry[] }

export default function Nutrition() {
  const [target, setTarget] = useKept<Target>('Nutrition.target', { kcal: 2100, protein_g: 150, carbs_g: 210, fat_g: 65, coach_note: null })
  const [logs, setLogs] = useKept<Log[]>('Nutrition.logs', [])
  const [meal, setMeal] = useKept('Nutrition.meal', 'snack')
  const [msg, setMsg] = useKept('Nutrition.msg', t('Loading…'))
  const [ready, setReady] = useKept('Nutrition.ready', false)
  // ?add=1 (Home → Add food) opens the food sheet right away
  const [formOpen, setFormOpen] = useState(() => new URLSearchParams(window.location.search).has('add'))
  // the day food is added to: today or one of the 6 days before. The row shows the last 7 days ending today,
  // so on a Monday you can still add yesterday's food (before 2026-11-16 it was Monday to Sunday of this week).
  const todayYmd = localDate()
  const week = Array.from({ length: 7 }, (_, i) => addDays(todayYmd, i - 6))
  const [keptDay, setDay] = useKept('Nutrition.day', todayYmd)
  // a day remembered from long ago (or a future one) falls back to today
  const day = keptDay >= week[0] && keptDay <= todayYmd ? keptDay : todayYmd

  const myCid = async (): Promise<string | null> => {
    return (await getMyClientRow())?.id ?? null
  }
  // no coach: I set my own calories and macros (52_solo_clients.sql)
  const [solo, setSolo] = useKept('Nutrition.solo', false)
  const [editTargets, setEditTargets] = useState(false)
  const [draft, setDraft] = useState({ kcal: '', protein_g: '', carbs_g: '', fat_g: '' })
  const [weightKg, setWeightKg] = useState<number | null>(null)
  const [targetErr, setTargetErr] = useState('')

  const [recents, setRecents] = useKept<Log[]>('Nutrition.recents', [])
  // "Eat again": one add at a time, and a note next to the buttons (taps used to add the same food again and again)
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState('')
  // a food that could not be saved or deleted (it already showed / went away at once)
  const [foodErr, setFoodErr] = useState('')
  // my row id, and a counter so Food history reloads after each change
  const [cid, setCid] = useKept('Nutrition.cid', '')
  const [histTick, setHistTick] = useState(0)
  const waterOn = useFeature('water_reminders')
  // hobbies (switch 'activities'): the picked day's activity calories, and my own eat back with no coach
  const actOn = useFeature('activities')
  const [actKcal, setActKcal] = useState(0)
  const [draftEatBack, setDraftEatBack] = useState(0)
  // "My meals": the saved meals, editing (delete), and the "Save as my meal" form under one meal
  const [myMeals, setMyMeals] = useKept<MyMeal[]>('Nutrition.myMeals', [])
  const [editMeals, setEditMeals] = useState(false)
  const [saveFor, setSaveFor] = useState<string | null>(null)
  const [saveName, setSaveName] = useState('')
  const [saveErr, setSaveErr] = useState('')

  // food streak milestone (7, 14, 30... days in a row): "🔥 N days! Share it" (share cards, 2026-11-29)
  const [streak, setStreak] = useState(0)

  const load = async () => {
    const row = await getMyClientRow()
    const cid = row?.id
    if (!cid) return setMsg(t('No client link yet.'))
    setSolo(row.status === 'solo')
    setCid(cid)
    setHistTick((n) => n + 1)
    // targets, the day's food and the last 30 days for "Eat again", all at the same time (~0.4 s each from Georgia)
    const [{ data: tr }, { data: l }, { data: r }, { data: mm }] = await Promise.all([
      supabase.from('nutrition_targets').select('*').eq('client_row_id', cid).maybeSingle(),
      supabase.from('food_logs').select('*').eq('client_row_id', cid).eq('logged_on', day).order('created_at', { ascending: true }),
      supabase.from('food_logs').select('*').eq('client_row_id', cid).gte('logged_on', addDays(todayYmd, -30)).order('created_at', { ascending: false }).limit(500),
      // my saved meals (before SQL 95 runs this just comes back empty)
      supabase.from('my_meals').select('id,name,items').order('created_at', { ascending: false }),
    ])
    setMyMeals(((mm as MyMeal[] | null) ?? []).filter((x) => Array.isArray(x.items) && x.items.length > 0))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (tr) setTarget(tr as any)
    // foods still saving stay on screen (two quick adds: the first one's reload must not hide the second)
    setLogs((prev) => [...((l as Log[]) ?? []), ...prev.filter((x) => x.id.startsWith('tmp-'))])
    // "Eat again": every different food of the last 30 days, the most eaten first (each with the grams
    // of its last time); 5 show, "Show more" opens the rest
    const byName = new Map<string, { last: Log; n: number }>()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const x of (((r as any[]) ?? []) as Log[])) {
      const k = x.name.trim().toLowerCase()
      const e = byName.get(k)
      if (e) e.n++
      else byName.set(k, { last: x, n: 1 })
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    setStreak(foodStreak(((r as any[]) ?? []) as { logged_on: string; meal: string; kcal: number }[], (tr as { kcal: number } | null)?.kcal ?? null, todayYmd).days)
    setRecents([...byName.values()].sort((a, b) => b.n - a.n).slice(0, 40).map((e) => e.last))
    setMsg('')
    setReady(true)
  }

  const quickAdd = async (r: Log) => {
    if (adding) return
    setAdding(true)
    setAdded('')
    try {
      await insertAgain(r)
    } finally {
      setAdding(false)
    }
  }

  // instant: the food shows in the meal at once (with a temporary id) and is saved behind; if saving
  // fails it disappears again with a message
  const addNow = async (entry: Omit<Log, 'id' | 'meal'>): Promise<boolean> => {
    setFoodErr('')
    const tmp = `tmp-${Date.now()}-${Math.random()}`
    const forDay = day
    setLogs((prev) => [...prev, { ...entry, id: tmp, meal }])
    const cid = await myCid()
    const res = cid ? await supabase.from('food_logs').insert({ client_row_id: cid, logged_on: forDay, meal, ...entry }).select('id').single() : null
    if (!res || res.error || !res.data) {
      setLogs((prev) => prev.filter((x) => x.id !== tmp))
      setAdded('')
      setFoodErr(cid ? t('Could not add food. Check net and tap again.') : t('No client link yet.'))
      return false
    }
    const id = (res.data as { id: string }).id
    setLogs((prev) => prev.map((x) => (x.id === tmp ? { ...x, id } : x)))
    didSomething()
    load() // Eat again and history catch up quietly
    return true
  }

  // several foods in one go ("Log all" in the food box, or one of My meals); null when saved, else a message
  const addMany = async (entries: FoodEntry[], into = meal): Promise<string | null> => {
    setFoodErr('')
    const c = await myCid()
    if (!c) return t('No client link yet.')
    const rows = entries.map((e) => ({ client_row_id: c, logged_on: day, meal: into, name: e.name, grams: e.grams ?? null, kcal: e.kcal, protein_g: e.protein_g, carbs_g: e.carbs_g, fat_g: e.fat_g }))
    const { error } = await supabase.from('food_logs').insert(rows)
    if (error) return t('Could not add food. Check net and tap again.')
    didSomething()
    await load()
    return null
  }

  const logMyMeal = async (mm: MyMeal) => {
    if (adding) return
    setAdding(true)
    setAdded('')
    const e = await addMany(mm.items)
    setAdding(false)
    const kcal = mm.items.reduce((sum, x) => sum + (x.kcal || 0), 0)
    if (e) return setFoodErr(e)
    setAdded(t('{name} added to {meal} ({n} foods, {kcal} kcal).', { name: mm.name, meal: t(meals.find(([v]) => v === meal)?.[1] ?? ''), n: mm.items.length, kcal }))
  }

  const saveMyMeal = async (m: string) => {
    const items = logs.filter((l) => l.meal === m && !l.id.startsWith('tmp-')).slice(0, 20)
      .map((l) => ({ name: l.name, grams: l.grams ?? null, kcal: l.kcal, protein_g: l.protein_g, carbs_g: l.carbs_g, fat_g: l.fat_g }))
    const name = saveName.trim().slice(0, 60)
    if (!name) return setSaveErr(t('Type a name.'))
    if (items.length === 0) return setSaveErr(t('This meal has no food yet.'))
    setSaveErr('')
    const uid = (await currentUser())?.id
    const { error } = await supabase.from('my_meals').insert({ owner_id: uid, name, items })
    if (error) return setSaveErr(error.message.includes('30 meals') ? t('You can save up to 30 meals. Delete one first.') : t('Could not save. Check net and try again.'))
    setSaveFor(null)
    setSaveName('')
    load()
  }

  const deleteMyMeal = async (mm: MyMeal) => {
    if (!window.confirm(t('Delete the saved meal "{name}"?', { name: mm.name }))) return
    const { error } = await supabase.from('my_meals').delete().eq('id', mm.id)
    if (error) return setFoodErr(t('Could not delete. Check net and try again.'))
    setMyMeals((p) => p.filter((x) => x.id !== mm.id))
  }

  const insertAgain = async (r: Log) => {
    const entry = { name: r.name, kcal: r.kcal, protein_g: r.protein_g, carbs_g: r.carbs_g, fat_g: r.fat_g, grams: r.grams ?? null }
    setAdded(t('{food} added to {meal}.', { food: r.name, meal: t(meals.find(([v]) => v === meal)?.[1] ?? '') }))
    await addNow(entry)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day])

  // from the food form: one entry, with grams when known
  const addEntry = async (entry: FoodEntry): Promise<string | null> => {
    // the form closes at once; a failed save shows its message under the meals
    setFormOpen(false)
    setAdded('')
    addNow(entry)
    return null
  }

  const openTargets = async () => {
    setDraft({ kcal: String(target.kcal), protein_g: String(target.protein_g), carbs_g: String(target.carbs_g), fat_g: String(target.fat_g) })
    setDraftEatBack(target.eat_back ?? 0)
    setTargetErr('')
    setEditTargets(true)
    // newest body weight, for "Fill from body weight"
    const id = cid || (await myCid())
    if (!id) return
    const { data: w } = await supabase.from('measurements').select('weight_kg').eq('client_row_id', id).not('weight_kg', 'is', null).order('measured_on', { ascending: false }).order('created_at', { ascending: false }).limit(1)
    setWeightKg(Number(w?.[0]?.weight_kg) || null)
  }

  const saveTargets = async () => {
    const n = (v: string) => parseInt(v)
    const row = { kcal: n(draft.kcal), protein_g: n(draft.protein_g), carbs_g: n(draft.carbs_g), fat_g: n(draft.fat_g) }
    if (!(row.kcal >= 500 && row.kcal <= 10000)) return setTargetErr(t('Calories should be between 500 and 10000.'))
    if ([row.protein_g, row.carbs_g, row.fat_g].some((x) => !(x >= 0 && x <= 1000))) return setTargetErr(t('Grams should be between 0 and 1000.'))
    const { error } = await supabase.from('nutrition_targets').upsert({ client_row_id: cid, ...row, ...(actOn ? { eat_back: draftEatBack } : {}) }, { onConflict: 'client_row_id' })
    if (error) return setTargetErr(t('Could not save:') + ' ' + error.message)
    setEditTargets(false)
    load()
  }

  const del = async (id: string) => {
    if (id.startsWith('tmp-')) return // still saving
    // instant: gone at once, put back if the delete fails
    const before = logs
    setLogs((prev) => prev.filter((x) => x.id !== id))
    const { error } = await supabase.from('food_logs').delete().eq('id', id)
    if (error) {
      setLogs(before)
      return setFoodErr(t('Could not delete. Check net and tap again.'))
    }
    load()
  }

  const totK = logs.reduce((s, x) => s + (x.kcal || 0), 0)
  const totP = logs.reduce((s, x) => s + (x.protein_g || 0), 0)
  const totC = logs.reduce((s, x) => s + (x.carbs_g || 0), 0)
  const totF = logs.reduce((s, x) => s + (x.fat_g || 0), 0)

  // activity calories the coach (or I, with no coach) allow on top of the food target for this day
  const extra = actOn ? eatBackKcal(actKcal, target.eat_back ?? 0) : 0
  const dayTarget = extra ? { ...target, kcal: target.kcal + extra } : target

  // full-page message only while loading or with no coach link; other messages show in the page
  if (!ready) return <Loading text={msg} />

  const meals: [string, string][] = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['snack', 'Snack'], ['dinner', 'Dinner']]
  const openForm = (m: string) => {
    setMeal(m)
    setFormOpen(true)
  }
  const dayTitle = fmtDate(parseLocalDate(day), { weekday: 'long', month: 'long', day: 'numeric' })
  const pickDay = (d: string) => {
    setDay(d)
    setFormOpen(false)
    setAdded('')
    setFoodErr('')
  }

  return (
    <Screen
      top={
        <>
          <p className="mt-3.5 text-sm font-medium text-hero-mut">{dayTitle}</p>
          <h1 className="big mt-1 text-[32px]">{t('Nutrition')}</h1>
          <div className="mt-4">
      <div className="grid grid-cols-7 gap-1" role="group" aria-label={t('Day to log food for')}>
        {week.map((d) => {
          const on = d === day
          const date = parseLocalDate(d)
          return (
            <button key={d} type="button" disabled={d > todayYmd} aria-pressed={on} onClick={() => pickDay(d)}
              aria-label={`${d === todayYmd ? `${t('Today')}, ` : ''}${fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}`}
              className={`flex h-14 min-h-0 flex-col items-center justify-center rounded-[12px] text-xs font-semibold disabled:opacity-35 ${on ? 'bg-pri text-on-pri' : 'bg-white/10 text-white'}`}>
              <span>{fmtDate(date, { weekday: 'short' })}</span>
              <span className="text-base font-bold">{date.getDate()}</span>
            </button>
          )
        })}
      </div>

          </div>
          <div className="mt-5"><IntakeSummary eaten={{ kcal: totK, protein_g: totP, carbs_g: totC, fat_g: totF }} target={dayTarget} dark /></div>
          {extra > 0 && <p className="mt-2 text-[13px] tabular-nums text-hero-mut">{t('Target {base} + {n} kcal from activities', { base: target.kcal.toLocaleString('en-US'), n: extra.toLocaleString('en-US') })}</p>}
        </>
      }
    >
      {day !== todayYmd && (
        <p className="rounded-[16px] bg-pri-soft px-4 py-3 text-sm font-semibold">
          {t('You are adding food to {day}.', { day: dayTitle })}{' '}
          <button type="button" onClick={() => pickDay(todayYmd)} className="font-extrabold text-pri-ink underline">{t('Back to today')}</button>
        </p>
      )}

      {FOOD_MILESTONES.includes(streak) && (
        <Link to="/client/share?card=food&back=/client/nutrition" className="flex min-h-14 items-center gap-3 rounded-[16px] bg-ok-soft px-4 py-3">
          <span className="text-2xl" aria-hidden>🔥</span>
          <span className="min-w-0 flex-1 text-sm"><b className="block text-ok-ink">{t('{n} days in a row!', { n: streak })}</b><span className="text-ink">{t('Share it on your story')}</span></span>
          <Icon name="share" className="h-5 w-5 flex-none text-ok-ink" />
        </Link>
      )}

      {/* water (switch 'water_reminders'): under the top panel, before the meals (Giorgi picked B) */}
      {waterOn && cid && <WaterCard cid={cid} day={day} goal={target.water_ml ?? null} solo={solo} onGoalSaved={load} />}

      {cid && <NutritionActivities cid={cid} day={day} eatBack={target.eat_back ?? 0} solo={solo} onTotal={setActKcal} />}

      {solo && (editTargets ? (
        <div className="flex flex-col gap-3 rounded-[18px] bg-card p-3.5">
          <p className="big text-[19px]">{t('My daily targets')}</p>
          <MacroFields idPrefix="tg" weightKg={weightKg} value={draft} onChange={setDraft} calc={{ key: `me.${cid}` }} />
          {actOn && <EatBackPicker value={draftEatBack} onChange={setDraftEatBack} />}
          {targetErr && <p className={errorBox}>{targetErr}</p>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setEditTargets(false)} className={btnSecondary}>{t('Cancel')}</button>
            <button type="button" onClick={saveTargets} className={`${btn} h-11`}>{t('Save')}</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={openTargets} className="h-10 self-start text-sm font-extrabold text-pri-ink">{t('Edit my targets')}</button>
      ))}

      {target.coach_note && (
        <p className="rounded-[16px] bg-pri-soft px-4 py-3 text-sm"><b className="text-pri-ink">{t('Coach:')}</b> {target.coach_note}</p>
      )}

      {msg && <p className="text-sm font-semibold text-pri-ink">{msg}</p>}
      {foodErr && <p className={errorBox} role="alert">{foodErr}</p>}

      <div className={list}>
        {meals.map(([m, title]) => {
          const items = logs.filter((l) => l.meal === m)
          const sum = items.reduce((s, x) => s + (x.kcal || 0), 0)
          return (
            <div key={m} className="border-b border-line px-4 py-3 last:border-b-0">
              <div className="flex items-center gap-3">
                {/* the + looked like a button, so it is one now (opens the same window as the button on the right) */}
                <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => openForm(m)} className={`flex h-10 w-10 flex-none items-center justify-center rounded-[12px] ${items.length ? 'bg-ok-soft text-ok-ink' : 'bg-field text-mut'}`}>
                  <Icon name={items.length ? 'check' : 'plus'} className="h-[18px] w-[18px]" strokeWidth={items.length ? 3 : 2} />
                </button>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-extrabold">{t(title)}</span>
                  <span className="block truncate text-sm text-mut">{items.length ? items.map((x) => x.name).join(', ') : t('Nothing yet')}</span>
                </span>
                {items.length > 0 && <span className="big text-[21px]">{sum}</span>}
                <button type="button" onClick={() => openForm(m)} className={items.length ? btnSmall : `${btnSmall} bg-hero text-white`}>
                  {items.length ? t('Add') : t('Log it')}
                </button>
              </div>
              {items.length > 0 && (
                <ul className="mt-2 flex flex-col gap-1 pl-[52px]">
                  {items.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate text-mut">{l.name}{l.grams ? ` · ${Number(l.grams)} ${t('g')}` : ''} · {l.kcal} {t('kcal')} · {t('P')}{l.protein_g} {t('C')}{l.carbs_g} {t('F')}{l.fat_g}</span>
                      <button type="button" aria-label={t('Delete {name}', { name: l.name })} onClick={() => del(l.id)} className="flex h-8 min-h-0 w-8 flex-none items-center justify-center rounded-full text-mut">
                        <Icon name="x" className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {items.length > 0 && saveFor !== m && (
                <button type="button" onClick={() => { setSaveFor(m); setSaveName(t(title)); setSaveErr('') }} className="mt-1 h-10 pl-[52px] text-sm font-extrabold text-pri-ink">
                  {t('☆ Save as my meal')}
                </button>
              )}
              {saveFor === m && (
                <div className={`${formBox} mt-2`}>
                  <p className="font-extrabold">{t('Save as my meal')}</p>
                  <p className="text-sm text-mut">{items.map((x) => `${x.name}${x.grams ? ` ${Number(x.grams)} ${t('g')}` : ''}`).join(' + ')} · {sum} {t('kcal')}</p>
                  <div>
                    <label htmlFor={`mm-${m}`} className={label}>{t('Name')}</label>
                    <input id={`mm-${m}`} className={input} maxLength={60} value={saveName} onChange={(e) => setSaveName(e.target.value)} />
                  </div>
                  {saveErr && <p className={errorBox}>{saveErr}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setSaveFor(null)} className={btnSecondary}>{t('Cancel')}</button>
                    <button type="button" onClick={() => saveMyMeal(m)} className={`${btn} h-11`}>{t('Save meal')}</button>
                  </div>
                </div>
              )}
              {formOpen && meal === m && (
                <FoodForm
                  mealName={t(title)}
                  onAdd={addEntry}
                  onAddMany={async (e) => { const r = await addMany(e, m); if (!r) setFormOpen(false); return r }}
                  onClose={() => setFormOpen(false)}
                  recents={recents.map((r) => ({ id: r.id, name: r.name, grams: r.grams ?? null, kcal: r.kcal, protein_g: r.protein_g, carbs_g: r.carbs_g, fat_g: r.fat_g }))}
                  onQuickAdd={(r) => { setFormOpen(false); const hit = recents.find((x) => x.id === r.id); if (hit) quickAdd(hit) }}
                />
              )}
            </div>
          )
        })}
      </div>

      {myMeals.length > 0 && (
        <div>
          <div className="flex items-center justify-between gap-2">
            <p className={label}>{t('My meals · adds to {meal}', { meal: t(meals.find(([v]) => v === meal)?.[1] ?? '') })}</p>
            <button type="button" aria-pressed={editMeals} onClick={() => setEditMeals(!editMeals)} className="mb-1.5 h-9 text-sm font-extrabold text-pri-ink">{editMeals ? t('Done') : t('Edit')}</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {myMeals.map((mm) => {
              const kcal = mm.items.reduce((sum, x) => sum + (x.kcal || 0), 0)
              return editMeals ? (
                <button key={mm.id} type="button" onClick={() => deleteMyMeal(mm)} aria-label={t('Delete {name}', { name: mm.name })} className="flex h-10 items-center gap-1.5 rounded-full border-[1.5px] border-line bg-card px-4 text-sm font-bold text-danger">
                  <Icon name="x" className="h-4 w-4" /> {mm.name}
                </button>
              ) : (
                <button key={mm.id} type="button" disabled={adding} onClick={() => logMyMeal(mm)} className="h-10 rounded-full border-[1.5px] border-sec/50 bg-sec-soft px-4 text-sm font-bold tabular-nums text-sec-ink disabled:opacity-50">
                  + {mm.name} · {kcal}
                </button>
              )
            })}
          </div>
          {added && <p key={added} className="done-pop mt-2 text-sm font-bold text-ok-ink" role="status">{added}</p>}
        </div>
      )}

      {/* "Eat again" moved into the add-food window (2026-11-22); the "added" note stays here */}
      {added && myMeals.length === 0 && <p key={added} className="done-pop text-sm font-bold text-ok-ink" role="status">{added}</p>}

      {cid && <NutritionHistory clientId={cid} reload={histTick} allMine />}
    </Screen>
  )
}
