import { useEffect, useState } from 'react'
import { type AltEx, altName, starterExercises, systemPick } from '../lib/swap'
import { pillOff, pillOn } from '../styles'
import { Chip, Icon } from '../ui'
import { muscleGroup, t } from '../lib/i18n'
import { isPlace, placeIcon, placeName, STARTER_GROUPS as GROUPS } from '../lib/place'

// "Taken?" → do this instead today: the coach's pick and the system's pick, then the starter exercises
// of the same muscle group to browse (other groups one tap away). No search: trainees often don't know
// exercise names (Giorgi, 2026-11-06). Used on Today and in the coach's "Log sets".
export default function TakenPicker({ original, coachPick, onPick, onClose }: {
  original: AltEx | null; coachPick: AltEx | null; onPick: (e: AltEx) => void; onClose: () => void
}) {
  const [list, setList] = useState<AltEx[] | null>(null)
  const og = original?.muscle_group?.trim().toLowerCase()
  const own = og === 'legs' ? 'Quads' : GROUPS.find((g) => g.toLowerCase() === og) ?? ''
  const [group, setGroup] = useState(own || GROUPS[0])

  useEffect(() => {
    starterExercises().then(setList)
  }, [])

  const sys = list ? systemPick(original, coachPick?.id ?? null, list) : null
  const skip = [original?.id, coachPick?.id, sys?.id].filter((x): x is string => !!x)
  const more = (list ?? []).filter((e) => e.muscle_group === group && !skip.includes(e.id))
  const groups = GROUPS.filter((g) => (list ?? []).some((e) => e.muscle_group === g))

  const option = (e: AltEx, tag?: string) => (
    <button key={e.id} type="button" onClick={() => onPick(e)} className="flex min-h-12 w-full items-center gap-3 rounded-[12px] bg-card px-3 py-2 text-left">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{altName(e)}</span>
        {(e.muscle_group || isPlace(e.place)) && (
          <span className="block truncate text-xs text-mut">
            {[e.muscle_group && muscleGroup(e.muscle_group), isPlace(e.place) && `${placeIcon(e.place)} ${placeName(e.place)}`].filter(Boolean).join(' · ')}
          </span>
        )}
      </span>
      {tag && <Chip tone="sec">{tag}</Chip>}
      <Icon name="next" className="h-4 w-4 flex-none text-mut" />
    </button>
  )

  return (
    <div className="flex flex-col gap-2 rounded-[14px] bg-field p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-extrabold">{t('Do this instead today:')}</p>
        <button type="button" onClick={onClose} aria-label={t('Close')} className="flex h-9 min-h-0 w-9 items-center justify-center rounded-full text-mut">
          <Icon name="x" className="h-5 w-5" />
        </button>
      </div>
      {coachPick && option(coachPick, t("Coach's pick"))}
      {sys && option(sys)}
      {list && (
        <>
          <p className="mt-1 text-sm font-extrabold">{t('More {group} exercises', { group: muscleGroup(group) })}</p>
          <div className="flex flex-wrap gap-1.5">
            {groups.map((g) => (
              <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={`${group === g ? pillOn : pillOff} px-3`}>{muscleGroup(g)}</button>
            ))}
          </div>
          {more.map((e) => option(e))}
          {more.length === 0 && <p className="text-sm text-mut">{t('No other exercises in this group.')}</p>}
        </>
      )}
      <p className="text-xs text-mut">{t('Today only. Your program stays the same.')}</p>
    </div>
  )
}
