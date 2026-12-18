import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { fmtDate as fmtDay, parseLocalDate } from '../lib/date'
import { type Asg, isCurrent } from '../lib/program'
import { supabase } from '../lib/supabase'
import { type ExTarget as Target, fmtKg, targetText } from '../lib/targets'
import { btn, btnSecondary, card, errorBox, hint, input, label } from '../styles'
import { Icon } from '../ui'
import { exText, t } from '../lib/i18n'

// one workout of one exercise: heaviest set, and every set (for the "ready to go up?" check)
type Session = { date: string; topKg: number; topReps: number | null; sets: { kg: number; reps: number | null }[] }
type Row = { id: string; name: string; inProgram: boolean; sessions: Session[]; target: Target | null }

const fmtDate = (ymd: string) => fmtDay(parseLocalDate(ymd), { month: 'short', day: 'numeric' })

// all sets at the target weight or more, with the target reps or more
function hitTarget(s: Session, t: Target) {
  const reps = parseInt(t.target_reps ?? '')
  if (t.target_kg == null || !Number.isFinite(reps) || s.sets.length === 0) return false
  return s.sets.every((x) => x.kg >= Number(t.target_kg) && (x.reps ?? 0) >= reps)
}

// tiny trend line of the heaviest set per workout
function Spark({ sessions }: { sessions: Session[] }) {
  const pts = sessions.slice(0, 4).reverse()
  if (pts.length < 2) return null
  const W = 64, H = 22
  const min = Math.min(...pts.map((p) => p.topKg)), max = Math.max(...pts.map((p) => p.topKg))
  const span = max - min || 1
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${(i / (pts.length - 1)) * (W - 4) + 2},${H - 3 - ((p.topKg - min) / span) * (H - 6)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="flex-none" aria-hidden="true">
      <path d={d} fill="none" stroke="var(--color-sec)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function TargetForm({ clientId, row, onSaved, onCancel }: { clientId: string; row: Row; onSaved: () => void; onCancel: () => void }) {
  const last = row.sessions[0]
  const [kg, setKg] = useState(row.target?.target_kg != null ? String(row.target.target_kg) : last ? String(last.topKg) : '')
  const [reps, setReps] = useState(row.target?.target_reps ?? (last?.topReps != null ? String(last.topReps) : ''))
  const [note, setNote] = useState(row.target?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const save = async () => {
    const k = kg.trim() === '' ? null : Number(kg.replace(',', '.'))
    if (k != null && (!Number.isFinite(k) || k < 0 || k > 1000)) return setErr(t('Type the weight in kg, like 14 or 12.5.'))
    setBusy(true)
    setErr('')
    const { error } = await supabase.from('client_exercise_targets').upsert(
      { client_row_id: clientId, exercise_id: row.id, target_kg: k, target_reps: reps.trim().slice(0, 20) || null, note: note.trim().slice(0, 300) || null, updated_at: new Date().toISOString() },
      { onConflict: 'client_row_id,exercise_id' },
    )
    setBusy(false)
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    onSaved()
  }

  const remove = async () => {
    setBusy(true)
    const { error } = await supabase.from('client_exercise_targets').delete().eq('client_row_id', clientId).eq('exercise_id', row.id)
    setBusy(false)
    if (error) return setErr(t('Could not remove:') + ' ' + error.message)
    onSaved()
  }

  return (
    <div className="flex flex-col gap-3 px-4 pb-4">
      {row.sessions.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {row.sessions.slice(0, 5).map((s) => (
            <li key={s.date} className="flex justify-between gap-2">
              <span className="text-mut">{fmtDate(s.date)}</span>
              <span className="font-semibold tabular-nums">{s.sets.map((x) => `${Number(x.kg.toFixed(2))}×${x.reps ?? '?'}`).join('  ')}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={`t-kg-${row.id}`} className={label}>{t('Target kg')}</label>
          <input id={`t-kg-${row.id}`} className={input} inputMode="decimal" placeholder={t('e.g. 14')} value={kg} onChange={(e) => setKg(e.target.value)} />
        </div>
        <div>
          <label htmlFor={`t-reps-${row.id}`} className={label}>{t('Reps')}</label>
          <input id={`t-reps-${row.id}`} className={input} placeholder={t('e.g. 10')} maxLength={20} value={reps} onChange={(e) => setReps(e.target.value)} />
        </div>
      </div>
      <div>
        <label htmlFor={`t-note-${row.id}`} className={label}>{t('Note for your client')}</label>
        <input id={`t-note-${row.id}`} className={input} placeholder={t('e.g. Go up 2 kg when all sets feel easy')} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {err && <p className={errorBox}>{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className={btnSecondary}>{t('Cancel')}</button>
        <button type="button" disabled={busy} onClick={save} className={`${btn} h-11`}>{busy ? t('Saving…') : t('Save target')}</button>
      </div>
      {row.target && (
        <button type="button" disabled={busy} onClick={remove} className="h-10 text-sm font-bold text-mut">{t('Remove target')}</button>
      )}
    </div>
  )
}

// Client detail → "Exercises": last and best weight, trend, and the coach's target per exercise
export default function ClientExercises({ clientId, reload }: { clientId: string; reload: number }) {
  const [rows, setRows] = useKept<Row[]>(`ClientExercises.ClientExercises.rows.${clientId}`, [])
  const [loaded, setLoaded] = useKept(`ClientExercises.ClientExercises.loaded.${clientId}`, false)
  const [open, setOpen] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const run = async () => {
      const { data: asgs } = await supabase.from('assignments').select('id,program_id,start_date,ended_on').eq('client_row_id', clientId).order('start_date', { ascending: false }).order('id', { ascending: false })
      const all = (asgs as Asg[]) ?? []
      const current = all.find((a) => isCurrent(a))

      // exercises in the current program, in program order
      const progOrder: string[] = []
      if (current) {
        const { data: days } = await supabase.from('program_days').select('id,day_number').eq('program_id', current.program_id).order('day_number')
        const dayIds = ((days as { id: string }[]) ?? []).map((d) => d.id)
        if (dayIds.length > 0) {
          const { data: pes } = await supabase.from('program_exercises').select('exercise_id,day_id,position').in('day_id', dayIds).eq('hidden', false)
          const dayRank = Object.fromEntries(dayIds.map((id, i) => [id, i]))
          const sorted = ((pes as { exercise_id: string; day_id: string; position: number }[]) ?? []).sort((a, b) => dayRank[a.day_id] - dayRank[b.day_id] || a.position - b.position)
          for (const pe of sorted) if (!progOrder.includes(pe.exercise_id)) progOrder.push(pe.exercise_id)
        }
      }

      // history: done sets with a weight, from this client's recent workouts (all programs)
      const sessionsOf: Record<string, Record<string, Session>> = {}
      if (all.length > 0) {
        const { data: logs } = await supabase.from('workout_logs').select('id,performed_on').in('assignment_id', all.map((a) => a.id)).order('performed_on', { ascending: false }).limit(150)
        const logDate: Record<string, string> = {}
        for (const l of (logs as { id: string; performed_on: string }[]) ?? []) logDate[l.id] = l.performed_on
        const logIds = Object.keys(logDate)
        if (logIds.length > 0) {
          const { data: sets } = await supabase.from('set_logs').select('workout_log_id,program_exercise_id,weight_kg,reps,swapped_exercise_id').in('workout_log_id', logIds).eq('done', true).not('weight_kg', 'is', null).range(0, 4999)
          const setRows = (sets as { workout_log_id: string; program_exercise_id: string; weight_kg: number; reps: number | null; swapped_exercise_id: string | null }[]) ?? []
          const peIds = [...new Set(setRows.map((s) => s.program_exercise_id))]
          const exOf: Record<string, string> = {}
          if (peIds.length > 0) {
            const { data: peRows } = await supabase.from('program_exercises').select('id,exercise_id').in('id', peIds)
            for (const r of (peRows as { id: string; exercise_id: string }[]) ?? []) exOf[r.id] = r.exercise_id
          }
          for (const s of setRows) {
            // a set done instead ("Taken?", 64) counts for the exercise really done
            const ex = s.swapped_exercise_id ?? exOf[s.program_exercise_id]
            const date = logDate[s.workout_log_id]
            if (!ex || !date) continue
            const kg = Number(s.weight_kg)
            const day = ((sessionsOf[ex] ??= {})[date] ??= { date, topKg: kg, topReps: s.reps, sets: [] })
            day.sets.push({ kg, reps: s.reps })
            if (kg > day.topKg || (kg === day.topKg && (s.reps ?? 0) > (day.topReps ?? 0))) {
              day.topKg = kg
              day.topReps = s.reps
            }
          }
        }
      }

      const { data: tg } = await supabase.from('client_exercise_targets').select('exercise_id,target_kg,target_reps,note').eq('client_row_id', clientId)
      const targets: Record<string, Target> = {}
      for (const t of (tg as Target[]) ?? []) targets[t.exercise_id] = t

      // program exercises first, then others with history (newest first)
      const histIds = Object.keys(sessionsOf).filter((id) => !progOrder.includes(id))
      const ids = [...progOrder, ...histIds]
      const names: Record<string, string> = {}
      if (ids.length > 0) {
        const { data: exs } = await supabase.from('exercises').select('id,name,name_ka,name_ru').in('id', ids)
        for (const e of (exs as { id: string; name: string; name_ka: string | null }[]) ?? []) names[e.id] = exText(e).name
      }
      const out: Row[] = ids.map((id) => ({
        id,
        name: names[id] ?? t('Exercise'),
        inProgram: progOrder.includes(id),
        sessions: Object.values(sessionsOf[id] ?? {}).sort((a, b) => b.date.localeCompare(a.date)),
        target: targets[id] ?? null,
      }))
      const histRows = out.filter((r) => !r.inProgram).sort((a, b) => (b.sessions[0]?.date ?? '').localeCompare(a.sessions[0]?.date ?? ''))
      setRows([...out.filter((r) => r.inProgram), ...histRows])
      setLoaded(true)
    }
    run()
  }, [clientId, reload, tick])

  if (!loaded) return null

  const visible = showAll ? rows : rows.filter((r) => r.inProgram || r.sessions.length > 0).slice(0, 4)

  return (
    <div className="overflow-hidden rounded-[16px] bg-card">
      <div className="px-4 pt-4">
        <p className="big text-[18px]">{t('Exercises')}</p>
        <p className={`mt-0.5 ${hint}`}>{t('Tap one to see history and set a target. Your client sees the target in Today.')}</p>
      </div>
      {rows.length === 0 ? (
        <p className={`${card} m-4 text-center ${hint}`}>{t('No exercises yet. Assign a program first.')}</p>
      ) : (
        <ul className="mt-2">
          {visible.map((r) => {
            const last = r.sessions[0]
            const best = r.sessions.reduce((m, s) => Math.max(m, s.topKg), 0)
            const tText = targetText(r.target)
            const ready = r.target && r.sessions.length >= 2 && hitTarget(r.sessions[0], r.target) && hitTarget(r.sessions[1], r.target)
            const isOpen = open === r.id
            return (
              <li key={r.id} className="border-t border-line">
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{r.name}</span>
                    <span className="block truncate text-[13px] text-mut">
                      {ready
                        ? <b className="text-ok-ink">{t('Ready to go up?')}</b>
                        : tText
                          ? <b className="text-sec-ink">{t('Target {text}', { text: tText })}</b>
                          : last ? t('Last {last} · Best {best}', { last: `${fmtKg(last.topKg)}${last.topReps != null ? ` × ${last.topReps}` : ''}`, best: fmtKg(best) }) : t('No weights logged yet')}
                    </span>
                  </span>
                  <Spark sessions={r.sessions} />
                  <Icon name={isOpen ? 'up' : 'down'} className="h-5 w-5 flex-none text-mut" />
                </button>
                {isOpen && (
                  <TargetForm
                    clientId={clientId}
                    row={r}
                    onSaved={() => { setOpen(null); setTick((n) => n + 1) }}
                    onCancel={() => setOpen(null)}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
      {(showAll ? rows.length > 4 : rows.length > visible.length) && (
        <button type="button" onClick={() => { setShowAll(!showAll); setOpen(null) }} className="h-11 w-full border-t border-line text-sm font-bold text-pri-ink">
          {showAll ? t('Show less') : t('Show all {n}', { n: rows.length })}
        </button>
      )}
    </div>
  )
}
