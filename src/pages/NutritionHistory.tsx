import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { addDays as shift, fmtDate, localDate, mondayOf, parseLocalDate } from '../lib/date'
import { currentUser, supabase } from '../lib/supabase'
import { card } from '../styles'
import { Bar, Icon } from '../ui'
import { t } from '../lib/i18n'
import { fmtLiters } from '../lib/water'

type Row = { id: string; logged_on: string; created_at: string; meal: string; name: string; grams: number | null; kcal: number; protein_g: number; carbs_g: number; fat_g: number }

const MEALS: [string, string][] = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['snack', 'Snack'], ['dinner', 'Dinner']]

// Food history, one week at a time, Monday to Sunday (days after today are left out). The client sees it on Nutrition, the coach on the
// client page. Tap a day to see what was eaten, meal by meal. `reload` changes when food is added.
// `showLate` (coach): note on days where some food was logged on a later day.
// `allMine` (client): food from all my coaching links and my "no coach" time, not just the current one.
export default function NutritionHistory({ clientId, reload = 0, showLate = false, allMine = false }: { clientId: string; reload?: number; showLate?: boolean; allMine?: boolean }) {
  const today = localDate()
  const thisWeek = mondayOf(today)
  const [start, setStart] = useState(thisWeek)
  const end = shift(start, 6)
  const [rows, setRows] = useKept<Row[]>(`NutritionHistory.NutritionHistory.rows.${clientId}.${start}`, [])
  const [target, setTarget] = useKept(`NutritionHistory.NutritionHistory.target.${clientId}.${start}`, 0)
  const [open, setOpen] = useState<string | null>(null)
  // water per day (67_water.sql); empty when the client never logged water
  const [water, setWater] = useKept<Record<string, number>>(`NutritionHistory.NutritionHistory.water.${clientId}.${start}`, {})

  useEffect(() => {
    if (!clientId) return
    const run = async () => {
      let ids = [clientId]
      if (allMine) {
        const uid = (await currentUser())?.id
        const { data: mine } = uid ? await supabase.from('clients').select('id').eq('client_id', uid) : { data: null }
        ids = [...new Set([clientId, ...((mine as { id: string }[]) ?? []).map((r) => r.id)])]
      }
      const [{ data: l }, { data: tg }, { data: wl }] = await Promise.all([
        supabase.from('food_logs').select('id,logged_on,created_at,meal,name,grams,kcal,protein_g,carbs_g,fat_g')
          .in('client_row_id', ids).gte('logged_on', start).lte('logged_on', end).order('created_at'),
        supabase.from('nutrition_targets').select('kcal').eq('client_row_id', clientId).maybeSingle(),
        supabase.from('water_logs').select('logged_on,ml').in('client_row_id', ids).gte('logged_on', start).lte('logged_on', end),
      ])
      const w: Record<string, number> = {}
      for (const r of (wl as { logged_on: string; ml: number }[]) ?? []) w[r.logged_on] = (w[r.logged_on] ?? 0) + r.ml
      setWater(w)
      setRows((l as Row[]) ?? [])
      // no targets saved yet: the same 2100 kcal default the Nutrition page and the database use
      setTarget((tg as { kcal: number } | null)?.kcal ?? 2100)
    }
    run()
  }, [clientId, start, end, reload, allMine])

  const days = Array.from({ length: 7 }, (_, i) => shift(start, i)).filter((d) => d <= today)
  const sum = (list: Row[], k: 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g') => Math.round(list.reduce((n, r) => n + (Number(r[k]) || 0), 0))
  const logged = days.filter((d) => rows.some((r) => r.logged_on === d))
  const avg = logged.length ? Math.round(sum(rows, 'kcal') / logged.length) : 0
  const short = (ymd: string) => fmtDate(parseLocalDate(ymd), { month: 'short', day: 'numeric' })

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="big text-[19px]">{t('Food history')}</p>
          <p className="text-sm text-mut">{short(start)} – {short(end)}</p>
        </div>
        <div className="flex gap-1">
          <button type="button" aria-label={t('Previous week')} onClick={() => { setStart(shift(start, -7)); setOpen(null) }} className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-mut">
            <Icon name="next" className="h-4 w-4 rotate-180" />
          </button>
          <button type="button" aria-label={t('Next week')} disabled={start >= thisWeek} onClick={() => { setStart(shift(start, 7)); setOpen(null) }} className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-mut disabled:opacity-30">
            <Icon name="next" className="h-4 w-4" />
          </button>
        </div>
      </div>

      <p className="text-sm text-mut">
        {logged.length
          ? t('Logged {n} of {d} days · average {kcal} kcal', { n: logged.length, d: days.length, kcal: avg })
          : t('Nothing logged this week.')}
      </p>

      {/* a week with no food and no water is one line, not 7 empty days (Giorgi, 2026-11-16) */}
      {(logged.length > 0 || days.some((d) => (water[d] ?? 0) > 0)) && (
      <div className="flex flex-col">
        {days.map((d) => {
          const list = rows.filter((r) => r.logged_on === d)
          const kcal = sum(list, 'kcal')
          const pct = target ? (kcal / target) * 100 : 0
          const isOpen = open === d
          const late = showLate && list.some((r) => localDate(new Date(r.created_at)) > d)
          const label = d === today ? t('Today') : fmtDate(parseLocalDate(d), { weekday: 'short', month: 'short', day: 'numeric' })
          return (
            <div key={d} className="border-t border-line py-2.5 first:border-t-0">
              <button type="button" aria-expanded={isOpen} disabled={!list.length} onClick={() => setOpen(isOpen ? null : d)} className="flex w-full flex-col gap-1.5 text-left">
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="font-bold">{label}</span>
                  <span className="flex items-center gap-1 text-sm tabular-nums">
                    {list.length ? (
                      <>
                        <b>{kcal}</b>
                        <span className="text-mut">{target ? `/ ${target} ${t('kcal')}` : t('kcal')}</span>
                        <Icon name={isOpen ? 'up' : 'down'} className="h-4 w-4 text-mut" />
                      </>
                    ) : (
                      <span className="text-mut">{t('Nothing logged')}</span>
                    )}
                  </span>
                </span>
                {list.length > 0 && (
                  <>
                    <Bar pct={pct} tone={pct > 110 ? 'danger' : pct >= 85 ? 'ok' : 'sec'} />
                    <span className="text-xs text-mut tabular-nums">
                      {t('P')} {sum(list, 'protein_g')} · {t('C')} {sum(list, 'carbs_g')} · {t('F')} {sum(list, 'fat_g')}
                    </span>
                    {late && <span className="text-xs font-bold text-mut">{t('Some dishes were added later')}</span>}
                  </>
                )}
                {(water[d] ?? 0) > 0 && <span className="text-xs font-bold text-water-ink">{t('Water {l} L', { l: fmtLiters(water[d]) })}</span>}
              </button>
              {isOpen && (
                <div className="mt-2 flex flex-col gap-2 rounded-[14px] bg-field p-3">
                  {MEALS.map(([m, title]) => {
                    const items = list.filter((r) => r.meal === m)
                    if (!items.length) return null
                    return (
                      <div key={m}>
                        <p className="text-xs font-extrabold text-mut">{t(title)} · {sum(items, 'kcal')} {t('kcal')}</p>
                        {items.map((r) => (
                          <p key={r.id} className="text-sm">
                            {r.name}{r.grams ? ` · ${Number(r.grams)} ${t('g')}` : ''} · {r.kcal} {t('kcal')}
                          </p>
                        ))}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
      )}
    </div>
  )
}
