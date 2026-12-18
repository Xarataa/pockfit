import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { exText, t } from '../lib/i18n'
import { currentUser, supabase } from '../lib/supabase'
import { list } from '../styles'
import { Chip, Icon, Loading, Screen, TopBack, TopTitle } from '../ui'
import { fmtDate } from '../lib/date'

type Log = {
  id: string
  performed_on: string
  started_at: string
  completed: boolean
  partial: boolean
  in_gym: boolean
  missed: boolean
  program_days: { name: string } | null
  assignments: { programs: { name: string } | null } | null
}
// swapped_exercise_id: done instead of the planned one ("Taken?", 64)
type SetRow = { workout_log_id: string; set_number: number; weight_kg: number | null; reps: number | null; swapped_exercise_id?: string | null; program_exercises: { position: number; exercises: { name: string; name_ka: string | null } | null } | null }

// Client's own workout history (Profile → My workouts): every workout, newest first; tap one to see its sets
export default function History() {
  const [logs, setLogs] = useKept<Log[]>('History.History.logs', [])
  const [sets, setSets] = useKept<Record<string, SetRow[]>>('History.History.sets', {})
  const [msg, setMsg] = useKept('History.History.msg', t('Loading…'))
  const [swapNames, setSwapNames] = useKept<Record<string, string>>('History.History.swapNames', {})
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    const run = async () => {
      const user = await currentUser()
      if (!user) return setMsg(t('Please log in again.'))
      // all my coaching links (also an ended one), so the whole history shows
      const { data: rows } = await supabase.from('clients').select('id').eq('client_id', user.id)
      const ids = ((rows as { id: string }[]) ?? []).map((r) => r.id)
      if (ids.length === 0) return setMsg(t('No coach yet. Open your invite link first.'))
      const { data: lg } = await supabase
        .from('workout_logs')
        .select('id,performed_on,started_at,completed,partial,in_gym,missed,program_days(name),assignments!inner(client_row_id,programs(name))')
        .in('assignments.client_row_id', ids)
        .order('started_at', { ascending: false })
        .limit(60)
      const all = (lg as unknown as Log[]) ?? []
      const logIds = all.map((l) => l.id)
      const bySet: Record<string, SetRow[]> = {}
      if (logIds.length > 0) {
        const { data: sl } = await supabase
          .from('set_logs')
          .select('workout_log_id,set_number,weight_kg,reps,swapped_exercise_id,program_exercises(position,exercises(name,name_ka,name_ru))')
          .in('workout_log_id', logIds)
          .eq('done', true)
          .range(0, 2999)
        for (const s of (sl as unknown as SetRow[]) ?? []) (bySet[s.workout_log_id] ??= []).push(s)
        // names of the exercises done instead
        const swapIds = [...new Set(((sl as unknown as SetRow[]) ?? []).map((s) => s.swapped_exercise_id).filter((x): x is string => !!x))]
        if (swapIds.length > 0) {
          const { data: ex } = await supabase.from('exercises').select('id,name,name_ka,name_ru').in('id', swapIds)
          setSwapNames(Object.fromEntries(((ex as { id: string; name: string; name_ka: string | null }[]) ?? []).map((e) => [e.id, exText(e).name])))
        }
      }
      // a workout started and then fully unticked has nothing to show
      setLogs(all.filter((l) => l.completed || (bySet[l.id]?.length ?? 0) > 0))
      setSets(bySet)
      setMsg('')
    }
    run()
  }, [])

  const status = (l: Log) =>
    !l.completed ? <Chip tone="sec">{t('In progress')}</Chip>
      : l.missed ? <Chip tone="danger">{t('Missed')}</Chip>
      : l.in_gym ? <Chip tone="ok">{t('Done with your coach')}</Chip>
        : l.partial ? <Chip tone="warn">{t('Not fully done')}</Chip>
          : <Chip tone="ok">{t('Done')}</Chip>

  // sets of one workout, grouped by exercise in program order: "Squat: 40×10, 45×8"
  const grouped = (logId: string) => {
    const g: Record<string, { pos: number; items: SetRow[] }> = {}
    for (const s of sets[logId] ?? []) {
      const ex = s.program_exercises?.exercises
      const planned = ex ? exText(ex).name : '?'
      const name = s.swapped_exercise_id
        ? t('{name} (instead of {planned})', { name: swapNames[s.swapped_exercise_id] ?? '?', planned })
        : planned
      ;(g[name] ??= { pos: s.program_exercises?.position ?? 0, items: [] }).items.push(s)
    }
    return Object.entries(g).sort((a, b) => a[1].pos - b[1].pos)
  }

  return (
    <Screen
      top={
        <>
          <TopBack to="/client/settings" />
          <TopTitle>{t('My workouts')}</TopTitle>
        </>
      }
    >
      {msg ? (
        <Loading text={msg} />
      ) : logs.length === 0 ? (
        <Loading text={t('No workouts yet')} />
      ) : (
        <div className={list}>
          {logs.map((l) => {
            const n = sets[l.id]?.length ?? 0
            const isOpen = open === l.id
            const date = fmtDate(new Date(l.started_at), { weekday: 'short', month: 'short', day: 'numeric' })
            return (
              <div key={l.id} className="border-b border-line last:border-b-0">
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : l.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-mut">{date}</span>
                    <span className="big block truncate text-[19px]">{l.program_days?.name ?? t('Workout')}</span>
                    <span className="block truncate text-sm text-mut">
                      {l.assignments?.programs?.name ?? ''}{n > 0 ? ` · ${t('{n} sets', { n })}` : ''}
                    </span>
                  </span>
                  {status(l)}
                  <Icon name={isOpen ? 'up' : 'down'} className="h-5 w-5 flex-none text-mut" />
                </button>
                {isOpen && (
                  <div className="flex flex-col gap-1.5 px-4 pb-3 text-sm">
                    {n === 0 ? (
                      <p className="text-mut">{t('No sets were logged for this workout.')}</p>
                    ) : grouped(l.id).map(([name, g]) => (
                      <p key={name}>
                        <b>{name}:</b>{' '}
                        <span className="tabular-nums text-mut">
                          {g.items.sort((a, b) => a.set_number - b.set_number).map((s) => `${s.weight_kg != null ? Number(s.weight_kg) : '–'}×${s.reps ?? '–'}`).join(', ')}
                        </span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Screen>
  )
}
