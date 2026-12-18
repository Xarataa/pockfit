import { useEffect } from 'react'
import { useKept } from '../lib/kept'
import { supabase } from '../lib/supabase'
import { hint } from '../styles'
import { Chip } from '../ui'
import { exText, t } from '../lib/i18n'
import { fmtDate } from '../lib/date'

type Log = { id: string; started_at: string; partial: boolean; in_gym: boolean; program_days: { name: string } | null }
type SetRow = {
  set_number: number; weight_kg: number | null; reps: number | null; swapped_exercise_id: string | null
  program_exercises: { position: number; exercises: { name: string; name_ka: string | null } | null } | null
}
type Line = { name: string; instead: string | null; pos: number; sets: string }

// Client detail → "Last workout": what the client did in their last finished workout (one day), set by
// set, and which exercises were done instead of the planned ones ("Taken?"). Giorgi, 2026-11-06.
// empty: a line to show when there is no finished workout yet (the trainee's Home widget); else nothing shows
export default function LastWorkout({ clientId, reload, empty }: { clientId: string; reload: number; empty?: string }) {
  const [log, setLog] = useKept<Log | null>(`LastWorkout.log.${clientId}`, null)
  const [lines, setLines] = useKept<Line[]>(`LastWorkout.lines.${clientId}`, [])
  const [loaded, setLoaded] = useKept(`LastWorkout.loaded.${clientId}`, false)

  useEffect(() => {
    const run = async () => {
      const { data: lg } = await supabase
        .from('workout_logs')
        .select('id,started_at,partial,in_gym,program_days(name),assignments!inner(client_row_id)')
        .eq('assignments.client_row_id', clientId)
        .eq('completed', true)
        .eq('missed', false)
        .order('started_at', { ascending: false })
        .limit(1)
      const last = ((lg as unknown as Log[]) ?? [])[0] ?? null
      if (!last) {
        setLog(null)
        return setLoaded(true)
      }
      const { data: sl } = await supabase
        .from('set_logs')
        .select('set_number,weight_kg,reps,swapped_exercise_id,program_exercises(position,exercises(name,name_ka,name_ru))')
        .eq('workout_log_id', last.id)
        .eq('done', true)
      const rows = (sl as unknown as SetRow[]) ?? []
      // names of the exercises done instead
      const swapIds = [...new Set(rows.map((s) => s.swapped_exercise_id).filter((x): x is string => !!x))]
      const swapName: Record<string, string> = {}
      if (swapIds.length > 0) {
        const { data: ex } = await supabase.from('exercises').select('id,name,name_ka,name_ru').in('id', swapIds)
        for (const e of (ex as { id: string; name: string; name_ka: string | null }[]) ?? []) swapName[e.id] = exText(e).name
      }
      // one line per exercise, in program order: "60×10, 60×10, 60×8"
      const by: Record<string, { name: string; instead: string | null; pos: number; sets: SetRow[] }> = {}
      for (const s of rows) {
        const ex = s.program_exercises?.exercises
        const planned = ex ? exText(ex).name : t('Exercise')
        const name = s.swapped_exercise_id ? swapName[s.swapped_exercise_id] ?? t('Exercise') : planned
        const key = `${name}|${s.swapped_exercise_id ? planned : ''}`
        ;(by[key] ??= { name, instead: s.swapped_exercise_id ? planned : null, pos: s.program_exercises?.position ?? 0, sets: [] }).sets.push(s)
      }
      setLines(Object.values(by).sort((a, b) => a.pos - b.pos).map((g) => ({
        name: g.name,
        instead: g.instead,
        pos: g.pos,
        sets: g.sets.sort((a, b) => a.set_number - b.set_number).map((s) => `${s.weight_kg != null ? Number(s.weight_kg) : '–'}×${s.reps ?? '–'}`).join(', '),
      })))
      setLog(last)
      setLoaded(true)
    }
    run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId, reload])

  if (loaded && !log && empty) {
    return (
      <div className="flex flex-col gap-1 rounded-[16px] bg-card p-4">
        <p className="big text-[18px]">{t('Last workout')}</p>
        <p className={hint}>{empty}</p>
      </div>
    )
  }
  if (!loaded || !log) return null
  const date = fmtDate(new Date(log.started_at), { weekday: 'short', month: 'short', day: 'numeric' })
  return (
    <div className="flex flex-col gap-2 rounded-[16px] bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="big text-[18px]">{t('Last workout')}</p>
          <p className="truncate text-sm text-mut">{date}{log.program_days?.name ? ` · ${log.program_days.name}` : ''}</p>
        </div>
        {log.in_gym ? <Chip tone="ok">{t('Done with you')}</Chip> : log.partial ? <Chip tone="warn">{t('Done, some sets skipped')}</Chip> : <Chip tone="ok">{t('Done')}</Chip>}
      </div>
      {lines.length === 0 ? (
        <p className={hint}>{t('No sets were logged for this workout.')}</p>
      ) : (
        <ul className="flex flex-col gap-1.5 text-sm">
          {lines.map((l) => (
            <li key={`${l.name}|${l.instead ?? ''}`}>
              <b>{l.name}</b>
              {l.instead && <span className="font-bold text-sec-ink"> ({t('instead of {name}', { name: l.instead })})</span>}
              <span className="text-mut">: </span>
              <span className="tabular-nums text-mut">{l.sets}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
