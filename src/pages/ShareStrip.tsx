// Progress: the row of share cards at the top ("share whenever you want", Giorgi 2026-11-29).
// Each tile opens Share to story with that card.
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { type BragData, type CardKind, groups, loadBrag } from '../lib/brag'
import { useKept } from '../lib/kept'
import { t } from '../lib/i18n'
import { card } from '../styles'
import { Icon } from '../ui'

function tiles(d: BragData): { kind: CardKind; n: string; label: string; dot: string }[] {
  const out: { kind: CardKind; n: string; label: string; dot: string }[] = []
  if (d.record) out.push({ kind: 'record', n: d.record.kg % 1 ? String(d.record.kg) : groups(d.record.kg), label: t('Record'), dot: 'bg-pri' })
  if (d.workout) out.push({ kind: 'workout', n: d.workout.kg > 0 ? groups(d.workout.kg) : String(d.workout.sets), label: t('Workout'), dot: 'bg-sec' })
  if (d.food) out.push({ kind: 'food', n: String(d.food.days), label: t('Food'), dot: 'bg-ok' })
  if (d.workouts) {
    const total = d.workouts.byWeek.reduce((a, b) => a + b, 0)
    if (total > 0) out.push({ kind: 'workouts', n: String(total), label: t('Workouts'), dot: 'bg-sec' })
  }
  if (d.progress) out.push({ kind: 'progress', n: d.progress.lines[0].change.split(' ')[0], label: t('Progress'), dot: 'bg-ok' })
  return out
}

// back: the screen the share page returns to (Progress, or Home for the widget)
export default function ShareStrip({ back = '/client/progress' }: { back?: string }) {
  const [data, setData] = useKept<BragData | null>('Progress.brag', null)
  useEffect(() => {
    loadBrag().then(setData).catch(() => {})
  }, [setData])
  const list = data ? tiles(data) : []
  // on Progress the card hides when there is nothing yet; the Home widget says what to do
  if (data && list.length === 0) {
    if (back === '/client/progress') return null
    return (
      <div className={`${card} flex flex-col gap-1.5`}>
        <p className="big text-[18px]">{t('Share to story')}</p>
        <p className="text-sm text-mut">{t('Nothing to share yet. Finish a workout, write your food or add a measurement, and your cards show up here.')}</p>
      </div>
    )
  }
  return (
    <div className={`${card} flex flex-col gap-2.5`}>
      <div className="flex items-center justify-between gap-2">
        <p className="big text-[18px]">{t('Share to story')}</p>
        <Link to={`/client/share?back=${back}`} className="flex h-9 items-center gap-1 text-sm font-bold text-pri-ink">
          <Icon name="share" className="h-4 w-4" />{t('Open')}
        </Link>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {data === null
          ? [0, 1, 2].map((i) => <div key={i} className="h-28 w-[76px] flex-none rounded-[12px] bg-field" />)
          : list.map((x) => (
            <Link key={x.kind} to={`/client/share?card=${x.kind}&back=${back}`} className="flex h-28 w-[76px] flex-none flex-col justify-between rounded-[12px] bg-hero p-2 text-white">
              <span className={`h-2 w-2 rounded-full ${x.dot}`} />
              <span>
                <span className="big block truncate text-[22px] leading-none">{x.n}</span>
                <span className="mt-1 block truncate text-[11px] text-hero-mut">{x.label}</span>
              </span>
            </Link>
          ))}
      </div>
    </div>
  )
}
