import { useState } from 'react'
import { btnSmall, input, label } from '../styles'
import { t } from '../lib/i18n'
import CalorieCalculator from './CalorieCalculator'

// The four daily target boxes (coach's Nutrition targets, a solo trainee's own targets) with a calculator:
// carbs fill themselves from the calories left after protein (4 kcal/g) and fat (9 kcal/g); typing carbs
// by hand turns that off and shows the real total instead. Optional quick fill from body weight.
export type Macros = { kcal: string; protein_g: string; carbs_g: string; fat_g: string }

const num = (v: string) => parseInt(v) || 0
const autoCarbs = (m: Macros) => String(Math.max(0, Math.round((num(m.kcal) - num(m.protein_g) * 4 - num(m.fat_g) * 9) / 4)))

// grams per kg of body weight for the quick fill: starts at 2 / 0.8, the coach changes them per trainee
// (not remembered: every trainee has their own goal)
const dec = (v: string) => Number(v.replace(',', '.')) || 0

// calc: shows the calorie calculator (trainee without a coach: own targets; coach: a client's targets, with the name)
export default function MacroFields({ value, onChange, weightKg, idPrefix, calc }: { value: Macros; onChange: (m: Macros) => void; weightKg?: number | null; idPrefix: string; calc?: { key: string; name?: string } }) {
  const [calcOpen, setCalcOpen] = useState(false)
  // auto when the saved carbs already match the calculation (or are empty)
  const [auto, setAuto] = useState(() => !value.carbs_g || Math.abs(num(value.carbs_g) - num(autoCarbs(value))) <= 1)
  const [perKg, setPerKg] = useState({ p: '2', f: '0.8' })

  const set = (k: keyof Macros, v: string) => {
    const next = { ...value, [k]: v.replace(/\D/g, '').slice(0, 5) }
    if (k === 'carbs_g') setAuto(false)
    else if (auto) next.carbs_g = autoCarbs(next)
    onChange(next)
  }

  const turnAutoOn = () => {
    setAuto(true)
    onChange({ ...value, carbs_g: autoCarbs(value) })
  }

  const fillFromWeight = () => {
    if (!weightKg) return
    const p = Math.min(5, dec(perKg.p))
    const f = Math.min(3, dec(perKg.f))
    const next = { ...value, protein_g: String(Math.round(weightKg * p)), fat_g: String(Math.round(weightKg * f)) }
    next.carbs_g = autoCarbs(next)
    setAuto(true)
    onChange(next)
  }

  const k = num(value.kcal)
  const pK = num(value.protein_g) * 4
  const cK = num(value.carbs_g) * 4
  const fK = num(value.fat_g) * 9
  const total = pK + cK + fK
  const pct = (x: number) => Math.round((x / (total || 1)) * 100)
  const over = k > 0 && pK + fK > k
  const diff = total - k

  const fields: [keyof Macros, string][] = [['kcal', 'Calories (kcal)'], ['protein_g', 'Protein (g)'], ['carbs_g', 'Carbs (g)'], ['fat_g', 'Fat (g)']]

  return (
    <div className="flex flex-col gap-2">
      {calc && (
        <div className="flex items-center gap-3 rounded-[14px] bg-pri-soft p-3">
          <span aria-hidden="true" className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px] bg-card text-lg">🧮</span>
          <span className="min-w-0 flex-1">
            <b className="block text-[14px]">{calc.name ? t("Work out {name}'s calories", { name: calc.name }) : t("Don't know how many calories you need?")}</b>
            <span className="text-[12px] text-pri-ink">{calc.name ? t('Age, height, activity, goal') : t('We work it out in 1 minute')}</span>
          </span>
          <button type="button" onClick={() => setCalcOpen(true)} className="flex h-10 min-h-0 flex-none items-center rounded-[12px] bg-hero px-3 text-[13px] font-extrabold text-white">{t('Calculate')}</button>
        </div>
      )}
      {calc && calcOpen && (
        <CalorieCalculator
          storeKey={calc.key}
          name={calc.name}
          weightKg={weightKg}
          perKg={{ p: Math.min(5, dec(perKg.p)) || 2, f: Math.min(3, dec(perKg.f)) || 0.8 }}
          onApply={(r) => {
            setAuto(true)
            onChange({ kcal: String(r.kcal), protein_g: String(r.protein_g), carbs_g: String(r.carbs_g), fat_g: String(r.fat_g) })
          }}
          onClose={() => setCalcOpen(false)}
        />
      )}
      {weightKg ? (
        <div className="flex flex-col gap-2 rounded-[14px] bg-field p-3">
          <p className="text-sm font-bold">{t('From body weight ({kg} kg)', { kg: weightKg })}</p>
          <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            <div>
              <label htmlFor={`${idPrefix}-pkg`} className={label}>{t('Protein g/kg')}</label>
              <input id={`${idPrefix}-pkg`} className={input} inputMode="decimal" value={perKg.p} onChange={(e) => setPerKg({ ...perKg, p: e.target.value.replace(/[^\d.,]/g, '').slice(0, 4) })} />
            </div>
            <div>
              <label htmlFor={`${idPrefix}-fkg`} className={label}>{t('Fat g/kg')}</label>
              <input id={`${idPrefix}-fkg`} className={input} inputMode="decimal" value={perKg.f} onChange={(e) => setPerKg({ ...perKg, f: e.target.value.replace(/[^\d.,]/g, '').slice(0, 4) })} />
            </div>
            <button type="button" onClick={fillFromWeight} className={`${btnSmall} h-12 px-4`}>{t('Fill')}</button>
          </div>
        </div>
      ) : (
        // no body weight yet: say why the quick fill isn't here
        <p className="text-sm text-mut">{t('Add a body weight to fill protein and fat from it.')}</p>
      )}
      <div className="grid grid-cols-2 gap-2">
        {fields.map(([key, lbl]) => (
          <div key={key}>
            <label htmlFor={`${idPrefix}-${key}`} className={label}>
              {t(lbl)}
              {key === 'carbs_g' && auto && <span className="ml-1.5 rounded-full bg-sec-soft px-1.5 py-0.5 text-[11px] font-extrabold text-sec-ink">{t('auto')}</span>}
            </label>
            <input id={`${idPrefix}-${key}`} className={input} inputMode="numeric" value={value[key]} onChange={(e) => set(key, e.target.value)} />
          </div>
        ))}
      </div>
      {over ? (
        <p className="text-sm font-bold text-danger">{t('Protein and fat alone are {n} kcal, more than {k} kcal. Lower them or raise the calories.', { n: pK + fK, k })}</p>
      ) : !auto && k > 0 && Math.abs(diff) > 10 ? (
        <p className="text-sm text-mut">
          {t(diff > 0 ? 'Total from macros: {total} kcal ({n} more than the calories).' : 'Total from macros: {total} kcal ({n} less than the calories).', { total, n: Math.abs(diff) })}{' '}
          <button type="button" onClick={turnAutoOn} className="font-extrabold text-pri-ink">{t('Fill carbs automatically')}</button>
        </p>
      ) : !auto ? (
        <button type="button" onClick={turnAutoOn} className="self-start text-sm font-extrabold text-pri-ink">{t('Fill carbs automatically')}</button>
      ) : null}
      {total > 0 && (
        <p className="text-sm text-mut">{t('Protein {p}% · Carbs {c}% · Fat {f}%', { p: pct(pK), c: pct(cK), f: pct(fK) })}</p>
      )}
    </div>
  )
}
