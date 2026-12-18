import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { exText, t } from '../lib/i18n'
import { notifyMessage } from '../lib/push'
import { currentUser, supabase } from '../lib/supabase'
import { fmtKg } from '../lib/targets'
import { btn, btnSecondary, btnSmall, card, errorBox, input, label } from '../styles'
import { Bar, Chip, Icon } from '../ui'

type Goal = { id: string; exercise_id: string | null; title: string; target_kg: number | null; target_reps: number | null; lifted_kg: number | null; reached_at: string | null }

// a few kind words, by how close the best weight is to the goal
// confetti pieces: palette colours, thrown out in a circle (index.css .confetti)
const CONFETTI = Array.from({ length: 18 }, (_, i) => {
  const a = (i / 18) * Math.PI * 2
  const r = 60 + (i % 3) * 22
  return {
    color: ['var(--color-pri)', 'var(--color-sec)', 'var(--color-ok)'][i % 3],
    style: { '--dx': `${Math.round(Math.cos(a) * r)}px`, '--dy': `${Math.round(Math.sin(a) * r - 20)}px`, '--rot': `${(i * 67) % 360}deg` },
  }
})

const praise = (pct: number) =>
  pct >= 100 ? t('Goal reached! Well done 🎉')
    : pct >= 90 ? t('So close, just a little left!')
      : pct >= 70 ? t('Good progress, keep going!')
        : t('Good start, step by step.')

// "Targeted weights": goals like "Bench press 120 kg". The coach and the client can both add, change and delete them
// (30_client_goals.sql). When a goal matches an exercise, the best weight the client logged is shown next to it.
// "I lifted" lets them type a weight by hand (51_goal_lifted.sql). When the client reaches a goal, the coach
// gets a chat message (and a phone notification) once. `isClient`: shown on the client's own Progress page.
type SetBest = { weight_kg: number; swapped_exercise_id: string | null; program_exercises: { exercise_id: string } | null }

export default function ClientGoals({ clientId, isClient = false }: { clientId: string; isClient?: boolean }) {
  const [goals, setGoals] = useKept<Goal[]>(`ClientGoals.ClientGoals.goals.${clientId}`, [])
  const [best, setBest] = useKept<Record<string, number>>(`ClientGoals.ClientGoals.best.${clientId}`, {})
  const [exNames, setExNames] = useKept<{ id: string; name: string }[]>(`ClientGoals.ClientGoals.exNames.${clientId}`, [])
  const [loaded, setLoaded] = useKept(`ClientGoals.ClientGoals.loaded.${clientId}`, false)
  // the form: null = closed, '' = new goal, id = editing that goal
  const [formFor, setFormFor] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [kg, setKg] = useState('')
  const [reps, setReps] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)
  // the "I lifted" box: which goal it is open for, and what is typed
  const [liftFor, setLiftFor] = useState<string | null>(null)
  const [lifted, setLifted] = useState('')
  // the goal just saved with "I lifted": its words pop in (and confetti when reached), once
  const [cheer, setCheer] = useState<{ id: string; n: number } | null>(null)

  useEffect(() => {
    const run = async () => {
      const [{ data: g }, { data: ex }] = await Promise.all([
        supabase.from('client_goals').select('*').eq('client_row_id', clientId).order('created_at'),
        // exercise names to suggest (coach: own + starter; client: assigned + starter)
        supabase.from('exercises').select('id,name,name_ka,name_ru').order('name').limit(500),
      ])
      const list = (g as Goal[]) ?? []
      setGoals(list)
      setExNames(((ex as { id: string; name: string; name_ka: string | null }[]) ?? []).map(exText))
      // best weight logged for the goals' exercises
      const exIds = [...new Set(list.map((x) => x.exercise_id).filter((x): x is string => !!x))]
      if (exIds.length > 0) {
        // sets done as planned, and sets done instead of another exercise ("Taken?", 64)
        const base = () => supabase
          .from('set_logs')
          .select('weight_kg,swapped_exercise_id,program_exercises!inner(exercise_id),workout_logs!inner(assignments!inner(client_row_id))')
          .eq('workout_logs.assignments.client_row_id', clientId)
          .eq('done', true)
          .not('weight_kg', 'is', null)
          .order('weight_kg', { ascending: false })
          .limit(500)
        const [{ data: sets }, { data: swapped }] = await Promise.all([
          base().in('program_exercises.exercise_id', exIds).is('swapped_exercise_id', null),
          base().in('swapped_exercise_id', exIds),
        ])
        const top: Record<string, number> = {}
        for (const s of [...((sets as unknown as SetBest[]) ?? []), ...((swapped as unknown as SetBest[]) ?? [])]) {
          const id = s.swapped_exercise_id ?? s.program_exercises?.exercise_id
          if (id && (top[id] == null || Number(s.weight_kg) > top[id])) top[id] = Number(s.weight_kg)
        }
        setBest(top)
      } else setBest({})
      setLoaded(true)
    }
    run()
  }, [clientId, tick])

  const open = (g: Goal | null) => {
    setErr('')
    setFormFor(g ? g.id : '')
    setTitle(g?.title ?? '')
    setKg(g?.target_kg != null ? String(g.target_kg) : '')
    setReps(g?.target_reps != null ? String(g.target_reps) : '')
  }

  const save = async () => {
    const name = title.trim().slice(0, 80)
    if (!name) return setErr(t('Type the exercise, e.g. Bench press.'))
    const k = kg.trim() === '' ? null : Number(kg.replace(',', '.'))
    if (k == null || !Number.isFinite(k) || k <= 0 || k > 1000) return setErr(t('Type the weight in kg, like 14 or 12.5.'))
    const r = reps.trim() === '' ? null : parseInt(reps)
    // link to an exercise with the same name, so "best so far" can be shown
    const match = exNames.find((e) => e.name.trim().toLowerCase() === name.toLowerCase())
    const row = { client_row_id: clientId, title: name, target_kg: k, target_reps: r && r > 0 ? r : null, exercise_id: match?.id ?? null }
    setBusy(true)
    setErr('')
    const { error } = formFor
      ? await supabase.from('client_goals').update(row).eq('id', formFor)
      : await supabase.from('client_goals').insert(row)
    setBusy(false)
    if (error) return setErr(`${t('Could not save:')} ${error.message}`)
    setFormFor(null)
    setTick((n) => n + 1)
  }

  const remove = async () => {
    if (!formFor) return
    setBusy(true)
    const { error } = await supabase.from('client_goals').delete().eq('id', formFor)
    setBusy(false)
    if (error) return setErr(`${t('Could not delete:')} ${error.message}`)
    setFormFor(null)
    setTick((n) => n + 1)
  }

  const saveLift = async (g: Goal, top: number | undefined) => {
    const k = Number(lifted.replace(',', '.'))
    if (!Number.isFinite(k) || k <= 0 || k > 1000) return setErr(t('Type the weight in kg, like 14 or 12.5.'))
    const target = Number(g.target_kg)
    const firstReach = !g.reached_at && target > 0 && Math.max(k, top ?? 0) >= target
    setBusy(true)
    setErr('')
    const { error } = await supabase.from('client_goals').update({
      lifted_kg: Math.max(k, Number(g.lifted_kg ?? 0)),
      ...(firstReach ? { reached_at: new Date().toISOString() } : {}),
    }).eq('id', g.id)
    if (error) {
      setBusy(false)
      return setErr(`${t('Could not save:')} ${error.message}`)
    }
    // tell the coach once, in the chat (the goal is saved either way)
    if (firstReach && isClient) {
      const uid = (await currentUser())?.id
      if (uid) {
        const body = t('🎉 I reached my goal: {goal} {kg}!', { goal: g.title, kg: fmtKg(target) })
        const { data } = await supabase.from('messages').insert({ client_row_id: clientId, sender_id: uid, body }).select('id').single()
        if (data) notifyMessage((data as { id: string }).id)
      }
    }
    setBusy(false)
    setLiftFor(null)
    setCheer((c) => ({ id: g.id, n: (c?.n ?? 0) + 1 }))
    setTick((n) => n + 1)
  }

  if (!loaded) return null

  const form = (
    <div className="flex flex-col gap-3 rounded-[14px] bg-card p-3">
      <div>
        <label htmlFor={`goal-title-${clientId}`} className={label}>{t('Exercise')}</label>
        <input id={`goal-title-${clientId}`} className={input} list={`goal-ex-${clientId}`} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('e.g. Bench press')} autoComplete="off" />
        <datalist id={`goal-ex-${clientId}`}>
          {exNames.map((e) => <option key={e.id} value={e.name} />)}
        </datalist>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={`goal-kg-${clientId}`} className={label}>{t('Target kg')}</label>
          <input id={`goal-kg-${clientId}`} className={input} inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder={t('e.g. 120')} />
        </div>
        <div>
          <label htmlFor={`goal-reps-${clientId}`} className={label}>{t('Reps (optional)')}</label>
          <input id={`goal-reps-${clientId}`} className={input} inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value.replace(/\D/g, ''))} placeholder={t('e.g. 1')} />
        </div>
      </div>
      {err && <p className={errorBox}>{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setFormFor(null)} className={btnSecondary}>{t('Cancel')}</button>
        <button type="button" disabled={busy} onClick={save} className={`${btn} h-11`}>{busy ? t('Saving…') : t('Save')}</button>
      </div>
      {formFor && (
        <button type="button" disabled={busy} onClick={remove} className="h-10 text-sm font-bold text-danger">{t('Delete goal')}</button>
      )}
    </div>
  )

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center justify-between">
        <p className="big text-[19px]">{t('Targeted weights')}</p>
        {formFor === null && (
          <button type="button" onClick={() => open(null)} className={btnSmall}>
            <Icon name="plus" className="mr-1 h-4 w-4" strokeWidth={2.5} />{t('Add')}
          </button>
        )}
      </div>
      {formFor === '' && form}
      {/* empty: say what this is (Giorgi, 2026-11-16) */}
      {isClient && goals.length === 0 && formFor === null && <p className="text-sm text-mut">{t('Set a goal like "Bench press 100 kg" and see how close you are.')}</p>}
      {goals.length > 0 && (
        <ul className="flex flex-col gap-2">
          {goals.map((g) => {
            const logged = g.exercise_id ? best[g.exercise_id] : undefined
            const b = logged != null || g.lifted_kg != null ? Math.max(logged ?? 0, Number(g.lifted_kg ?? 0)) : undefined
            const pct = b != null && g.target_kg ? (b / Number(g.target_kg)) * 100 : 0
            const reached = b != null && g.target_kg != null && b >= Number(g.target_kg)
            return (
              <li key={g.id} className="rounded-[14px] bg-field p-3">
                {formFor === g.id ? form : (
                  <button type="button" onClick={() => open(g)} className="flex w-full flex-col gap-2 text-left">
                    <span className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-extrabold">{g.title}</span>
                      <span className="big flex-none text-[19px]">
                        {g.target_kg != null ? fmtKg(Number(g.target_kg)) : ''}{g.target_reps ? ` × ${g.target_reps}` : ''}
                      </span>
                    </span>
                    {b != null && g.target_kg != null ? (
                      <>
                        <Bar pct={pct} tone={reached ? 'ok' : 'sec'} />
                        <span className="flex items-center justify-between gap-2 text-sm text-mut">
                          <span>{t('Best so far: {kg}', { kg: fmtKg(b) })}</span>
                          {reached && <Chip tone="ok">{t('Reached!')}</Chip>}
                        </span>
                        <span className="relative">
                          <span key={cheer?.id === g.id ? cheer.n : 0} className={`text-sm font-bold ${reached ? 'text-ok-ink' : 'text-sec-ink'} ${cheer?.id === g.id ? 'pop-glow' : ''}`}>{praise(pct)}</span>
                          {cheer?.id === g.id && reached && (
                            <span key={`c-${cheer.n}`} aria-hidden="true">
                              {CONFETTI.map((c, i) => (
                                <span key={i} className="confetti" style={{ ...c.style, background: c.color } as React.CSSProperties} />
                              ))}
                            </span>
                          )}
                        </span>
                      </>
                    ) : (
                      <span className="text-sm text-mut">{t('No weights logged for this yet')}</span>
                    )}
                  </button>
                )}
                {formFor !== g.id && g.target_kg != null && (liftFor === g.id ? (
                  <div className="mt-2 flex flex-col gap-2">
                    <div>
                      <label htmlFor={`lift-${g.id}`} className={label}>{t('I lifted (kg)')}</label>
                      <input id={`lift-${g.id}`} className={input} inputMode="decimal" autoFocus value={lifted} onChange={(e) => setLifted(e.target.value)} placeholder={t('kg, e.g. {kg}', { kg: Number(g.target_kg) })} />
                    </div>
                    {err && <p className={errorBox}>{err}</p>}
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => setLiftFor(null)} className={btnSecondary}>{t('Cancel')}</button>
                      <button type="button" disabled={busy} onClick={() => saveLift(g, logged)} className={`${btn} h-11`}>{busy ? t('Saving…') : t('Save')}</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => { setErr(''); setLifted(''); setLiftFor(g.id) }} className="mt-2 h-9 text-sm font-extrabold text-pri-ink">
                    + {t('I lifted…')}
                  </button>
                ))}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
