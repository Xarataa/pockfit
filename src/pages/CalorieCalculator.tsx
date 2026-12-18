import { useState } from 'react'
import { t } from '../lib/i18n'
import { btn, errorBox, input, label } from '../styles'
import { BottomSheet, Segmented } from '../ui'

// Calorie calculator (Giorgi, 2026-11-20; mock-up https://claude.ai/artifact/TB8iMs8ygD1z6nH4LzaEkG v3).
// Opens from the targets box (MacroFields) for a trainee without a coach (own targets) and for a coach (a client's
// targets). Mifflin-St Jeor × activity index, then the goal: lose / keep / gain with a speed or an own amount.
// Never below 1 200 kcal (women) / 1 500 kcal (men). Protein and fat use the g/kg from the targets box, carbs
// fill the rest. The answers are kept on this phone per person (no SQL); weight starts from the last weigh-in.

type Sex = 'woman' | 'man'
// no sex picked at the start: the coach or trainee must choose (a default was easy to miss, Giorgi 2026-11-20)
type Goal = 'lose' | 'keep' | 'gain'
type Answers = { sex: Sex | ''; age: string; height: string; act: number; goal: Goal; speed: string; own: string }
export type CalcResult = { kcal: number; protein_g: number; carbs_g: number; fat_g: number }

const ACT: [number, string, string][] = [
  [1.2, 'Mostly sitting', 'No workouts, a sitting job'],
  [1.375, 'A little active', 'Light workouts 1–3 times a week'],
  [1.55, 'Active', 'Moderate workouts 3–5 times a week'],
  [1.725, 'Very active', 'Intense workouts 3–5 times a week, or training every day'],
  [1.9, 'Extremely active', 'Hard training + a physical job, or 2 workouts a day'],
]
const SPEEDS: Record<'lose' | 'gain', [string, string, number][]> = {
  lose: [['slow', 'Slow', 250], ['normal', 'Medium', 500], ['fast', 'Fast', 750], ['own', 'My own', 0]],
  gain: [['slow', 'Slow', 250], ['normal', 'Medium', 500], ['own', 'My own', 0]],
}
const FLOOR: Record<Sex, number> = { woman: 1200, man: 1500 }
const START: Answers = { sex: '', age: '', height: '', act: 2, goal: 'keep', speed: 'normal', own: '' }
const digits = (v: string, n = 3) => v.replace(/\D/g, '').slice(0, n)
const dec = (v: string) => Number(v.replace(',', '.')) || 0
const fmt = (n: number) => Math.round(n).toLocaleString('en-US').replace(/,/g, ' ')

function load(key: string): Answers {
  try {
    const raw = localStorage.getItem(`calc.${key}`)
    return raw ? { ...START, ...JSON.parse(raw) } : START
  } catch {
    return START
  }
}

export default function CalorieCalculator({ storeKey, name, weightKg, perKg, onApply, onClose }: {
  storeKey: string
  name?: string
  weightKg?: number | null
  perKg: { p: number; f: number }
  onApply: (r: CalcResult) => void
  onClose: () => void
}) {
  const [a, setA] = useState<Answers>(() => load(storeKey))
  const [kg, setKg] = useState(weightKg ? String(weightKg) : '')
  const [shown, setShown] = useState(false)
  const [err, setErr] = useState('')
  const set = (p: Partial<Answers>) => setA((x) => ({ ...x, ...p }))

  const age = Number(a.age)
  const cm = Number(a.height)
  const w = dec(kg)
  const bmr = 10 * w + 6.25 * cm - 5 * age + (a.sex === 'man' ? 5 : -161)
  const k = ACT[a.act][0]
  const tdee = bmr * k
  const speedRow = a.goal === 'keep' ? null : SPEEDS[a.goal].find((s) => s[0] === a.speed) ?? SPEEDS[a.goal][1]
  const amount = !speedRow ? 0 : speedRow[0] === 'own' ? Math.min(1500, Number(a.own) || 0) : speedRow[2]
  const delta = a.goal === 'lose' ? -amount : amount
  const raw = Math.round(tdee + delta)
  const kcal = Math.max(raw, FLOOR[a.sex || 'woman'])
  const floored = kcal > raw
  const protein = Math.round(w * perKg.p)
  const fat = Math.round(w * perKg.f)
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))
  const perWeek = Math.round((Math.abs(kcal - Math.round(tdee)) * 7) / 7700 / 0.05) * 0.05

  const calculate = () => {
    if (!a.sex) return setErr(t('Choose woman or man.'))
    if (age < 14 || age > 100) return setErr(t('Enter an age between 14 and 100.'))
    if (cm < 120 || cm > 230) return setErr(t('Enter a height between 120 and 230 cm.'))
    if (w < 30 || w > 300) return setErr(t('Enter a weight between 30 and 300 kg.'))
    if (a.goal !== 'keep' && speedRow?.[0] === 'own' && !(Number(a.own) > 0)) return setErr(t('Type how many kcal, for example 400.'))
    setErr('')
    try { localStorage.setItem(`calc.${storeKey}`, JSON.stringify(a)) } catch { /* storage blocked: not remembered */ }
    setShown(true)
  }

  const title = name ? t('Calories for {name}', { name }) : t('Calorie calculator')
  if (shown) {
    return (
      <BottomSheet title={title} onClose={onClose}>
        <div className="flex flex-col gap-3">
          <div className="rounded-[20px] bg-hero p-4 text-white">
            <p className="text-[13px] font-bold text-hero-mut">{t('Daily calories')}</p>
            <p className="big mt-1 text-[40px] leading-none tabular-nums">{fmt(kcal)} <span className="text-[16px] text-hero-mut">{t('kcal')}</span></p>
            <p className="mt-2 text-[13px] text-hero-mut">
              {a.goal === 'keep' ? t('To keep your weight') : t(a.goal === 'lose' ? 'To lose weight: about {kg} kg a week' : 'To gain weight: about {kg} kg a week', { kg: perWeek.toFixed(2).replace(/0$/, '') })}
            </p>
          </div>
          <div className="rounded-[16px] bg-card p-3.5 text-[13px]">
            <div className="flex justify-between gap-3 border-b border-line py-1.5"><span className="text-mut">{t('Body at rest')}</span><b className="tabular-nums">{fmt(bmr)}</b></div>
            <div className="flex justify-between gap-3 border-b border-line py-1.5"><span className="text-mut">{t('× activity index')} <b className="text-sec-ink">{k}</b></span><b className="tabular-nums">{fmt(tdee)}</b></div>
            <div className="flex justify-between gap-3 py-1.5">
              <span className="text-mut">{a.goal === 'lose' ? t('− to lose weight') : a.goal === 'gain' ? t('+ to gain weight') : t('Goal: keep weight')}</span>
              <b className={`tabular-nums ${delta < 0 ? 'text-pri-ink' : delta > 0 ? 'text-ok-ink' : ''}`}>{delta > 0 ? '+' : delta < 0 ? '−' : ''}{Math.abs(delta)}</b>
            </div>
          </div>
          {floored && <p className="rounded-[12px] bg-pri-soft px-3 py-2.5 text-[13px] text-pri-ink">{t('Raised to {n} kcal: going lower is not safe without a doctor.', { n: fmt(kcal) })}</p>}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[14px] bg-sec-soft p-2.5"><b className="block text-[20px] text-sec-ink tabular-nums">{protein} {t('g')}</b><span className="text-[12px] text-mut">{t('Protein')}</span></div>
            <div className="rounded-[14px] bg-ok-soft p-2.5"><b className="block text-[20px] text-ok-ink tabular-nums">{carbs} {t('g')}</b><span className="text-[12px] text-mut">{t('Carbs')}</span></div>
            <div className="rounded-[14px] bg-pri-soft p-2.5"><b className="block text-[20px] text-pri-ink tabular-nums">{fat} {t('g')}</b><span className="text-[12px] text-mut">{t('Fat')}</span></div>
          </div>
          <p className="text-[12px] text-mut">{t('Protein {p} g/kg and fat {f} g/kg (from the targets box), carbs fill the rest.', { p: perKg.p, f: perKg.f })}</p>
          <p className="rounded-[12px] bg-field px-3 py-2.5 text-[12px] text-mut">{t('This is an estimate. Follow it for 2–3 weeks and adjust by weight. With a health problem or pregnancy, ask a doctor first.')}</p>
          <button type="button" onClick={() => { onApply({ kcal, protein_g: protein, carbs_g: carbs, fat_g: fat }); onClose() }} className={btn}>{t('Put into targets')}</button>
          <button type="button" onClick={() => setShown(false)} className="h-10 text-sm font-bold text-mut">{t('Change the answers')}</button>
        </div>
      </BottomSheet>
    )
  }

  return (
    <BottomSheet title={title} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div>
          <span className={label}>{t('Sex')}</span>
          <Segmented value={a.sex} onChange={(v) => set({ sex: v as Sex })} options={[{ value: 'woman', label: t('Woman') }, { value: 'man', label: t('Man') }]} />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label htmlFor="calc-age" className={label}>{t('Age')}</label>
            <input id="calc-age" className={input} inputMode="numeric" value={a.age} onChange={(e) => set({ age: digits(e.target.value) })} />
          </div>
          <div>
            <label htmlFor="calc-cm" className={label}>{t('Height (cm)')}</label>
            <input id="calc-cm" className={input} inputMode="numeric" value={a.height} onChange={(e) => set({ height: digits(e.target.value) })} />
          </div>
          <div>
            <label htmlFor="calc-kg" className={label}>{t('Weight (kg)')}</label>
            <input id="calc-kg" className={input} inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))} />
          </div>
        </div>
        {weightKg ? <p className="-mt-1 text-[12px] text-ok-ink">{t('✓ Weight from the last weigh-in')}</p> : null}
        <fieldset>
          <legend className={label}>{t('How active?')}</legend>
          <div className="flex flex-col gap-1.5">
            {ACT.map(([idx, title2, sub], i) => {
              const on = a.act === i
              return (
                <button key={idx} type="button" role="radio" aria-checked={on} onClick={() => set({ act: i })}
                  className={`flex items-center gap-2.5 rounded-[14px] border-[1.5px] px-3 py-2.5 text-left ${on ? 'border-ink bg-card' : 'border-line bg-field/60'}`}>
                  <span aria-hidden="true" className={`h-[18px] w-[18px] flex-none rounded-full ${on ? 'border-[6px] border-ink' : 'border-2 border-line2'}`} />
                  <span className="min-w-0 flex-1"><b className="block text-[14px]">{t(title2)}</b><span className="text-[12px] text-mut">{t(sub)}</span></span>
                  <span className="flex-none rounded-full bg-sec-soft px-2 py-0.5 text-[12px] font-extrabold text-sec-ink">×{idx}</span>
                </button>
              )
            })}
          </div>
        </fieldset>
        <div>
          <span className={label}>{t('Goal')}</span>
          <Segmented value={a.goal} onChange={(v) => set({ goal: v, speed: 'normal' })} options={[{ value: 'lose', label: t('Lose') }, { value: 'keep', label: t('Keep') }, { value: 'gain', label: t('Gain') }]} />
        </div>
        {a.goal !== 'keep' && (
          <div>
            <span className={label}>{t('How fast?')}</span>
            <Segmented
              value={speedRow?.[0] ?? 'normal'}
              onChange={(v) => set({ speed: v })}
              options={SPEEDS[a.goal].map(([v, l, n]) => ({ value: v, label: n ? `${t(l)} ${a.goal === 'lose' ? '−' : '+'}${n}` : t(l) }))}
            />
            {speedRow?.[0] === 'own' && (
              <div className="mt-2">
                <label htmlFor="calc-own" className={label}>{t(a.goal === 'lose' ? 'kcal less per day' : 'kcal more per day')}</label>
                <input id="calc-own" className={input} inputMode="numeric" value={a.own} onChange={(e) => set({ own: digits(e.target.value, 4) })} placeholder="400" />
              </div>
            )}
          </div>
        )}
        {err && <p className={errorBox} role="alert">{err}</p>}
        <button type="button" onClick={calculate} className={btn}>{t('Calculate')}</button>
      </div>
    </BottomSheet>
  )
}
