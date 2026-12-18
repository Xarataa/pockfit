import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { fmtDate as fmtDay, localDate, parseLocalDate } from '../lib/date'
import { exText, muscleGroup, t } from '../lib/i18n'
import { currentUser, supabase } from '../lib/supabase'
import { fmtKg } from '../lib/targets'
import { btn, btnSecondary, card, errorBox, input, label, pillOff, pillOn } from '../styles'
import { Chip, Icon } from '../ui'
import { isPlace, placeIcon, placeName, placeTone, STARTER_GROUPS as GROUP_ORDER } from '../lib/place'

type Ex = { id: string; name: string; name_ka: string | null; muscle_group: string | null; instructions: string | null; instructions_ka: string | null; place: string | null; video_path?: string | null }
type Note = { id: string; exercise_id: string; logged_on: string; sets: number | null; reps: number | null; weight_kg: number | null; note: string | null }

const fmtDate = (ymd: string) => fmtDay(parseLocalDate(ymd), { month: 'short', day: 'numeric' })
const noteText = (n: Note) =>
  [n.sets && n.reps ? `${n.sets} × ${n.reps}` : n.sets ? t('{n} sets', { n: n.sets }) : n.reps ? t('{n} reps', { n: n.reps }) : '', n.weight_kg != null ? fmtKg(Number(n.weight_kg)) : '', n.note ?? '']
    .filter(Boolean).join(' · ')

// "My exercises" notes (53_exercise_notes.sql). `canWrite` (a client with no coach, on Today): the starter
// exercises, tap one to write sets × reps × kg. Without it: a read-only list of the notes, hidden when empty
// (the client's own Progress page, or the coach's client page with `ownerId`).
export default function ExerciseNotes({ ownerId, canWrite = false }: { ownerId?: string; canWrite?: boolean }) {
  const [exs, setExs] = useKept<Ex[]>(`ExerciseNotes.ExerciseNotes.exs.${ownerId ?? 'me'}`, [])
  const [notes, setNotes] = useKept<Note[]>(`ExerciseNotes.ExerciseNotes.notes.${ownerId ?? 'me'}`, [])
  const [loaded, setLoaded] = useKept(`ExerciseNotes.ExerciseNotes.loaded.${ownerId ?? 'me'}`, false)
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [form, setForm] = useState({ sets: '', reps: '', kg: '', note: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)
  const [showAll, setShowAll] = useState(false)
  // starter videos the admin uploaded (starter/ folder, readable by everyone, 47_admin_starter_exercises.sql);
  // a link is made when the exercise opens (Giorgi, 2026-11-24: trainees without a coach never saw them)
  const [videoUrls, setVideoUrls] = useState<Record<string, string>>({})

  useEffect(() => {
    const run = async () => {
      const owner = ownerId ?? (await currentUser())?.id
      if (!owner) return
      const [{ data: e }, { data: n }] = await Promise.all([
        supabase.from('exercises').select('id,name,name_ka,name_ru,muscle_group,instructions,instructions_ka,instructions_ru,place,video_path').is('coach_id', null).order('name'),
        supabase.from('exercise_notes').select('id,exercise_id,logged_on,sets,reps,weight_kg,note').eq('owner_id', owner)
          .order('logged_on', { ascending: false }).order('created_at', { ascending: false }).limit(500),
      ])
      setExs(((e as Ex[]) ?? []).map(exText))
      setNotes((n as Note[]) ?? [])
      setLoaded(true)
    }
    run()
  }, [ownerId, tick])

  // `last`: the newest note of this exercise, so its sets, reps, kg and note are already filled in
  const open = (key: string, last?: Note) => {
    setErr('')
    setForm({ sets: last?.sets != null ? String(last.sets) : '', reps: last?.reps != null ? String(last.reps) : '', kg: last?.weight_kg != null ? String(Number(last.weight_kg)) : '', note: last?.note ?? '' })
    setOpenId(openId === key ? null : key)
    const vp = exs.find((x) => key.endsWith(`:${x.id}`))?.video_path
    if (openId !== key && vp && !videoUrls[vp]) {
      supabase.storage.from('exercise-videos').createSignedUrl(vp, 3600).then(({ data }) => {
        if (data) setVideoUrls((v) => ({ ...v, [vp]: data.signedUrl }))
      })
    }
  }

  const save = async (exId: string) => {
    const int = (v: string) => (v.trim() === '' ? null : parseInt(v))
    const kg = form.kg.trim() === '' ? null : Number(form.kg.replace(',', '.'))
    const row = { exercise_id: exId, logged_on: localDate(), sets: int(form.sets), reps: int(form.reps), weight_kg: kg, note: form.note.trim().slice(0, 300) || null }
    if (row.sets == null && row.reps == null && kg == null && !row.note) return setErr(t('Write the sets, reps or kg first.'))
    if (row.sets != null && !(row.sets > 0 && row.sets <= 100)) return setErr(t('Sets should be between 1 and 100.'))
    if (row.reps != null && !(row.reps > 0 && row.reps <= 1000)) return setErr(t('Reps should be between 1 and 1000.'))
    if (kg != null && !(Number.isFinite(kg) && kg >= 0 && kg <= 1000)) return setErr(t('Type the weight in kg, like 14 or 12.5.'))
    setBusy(true)
    setErr('')
    const { error } = await supabase.from('exercise_notes').insert(row)
    setBusy(false)
    if (error) return setErr(`${t('Could not save:')} ${error.message}`)
    setForm({ sets: '', reps: '', kg: '', note: '' })
    setTick((n) => n + 1)
  }

  const remove = async (id: string) => {
    const { error } = await supabase.from('exercise_notes').delete().eq('id', id)
    if (error) return setErr(`${t('Could not delete:')} ${error.message}`)
    setTick((n) => n + 1)
  }

  if (!loaded) return null
  const byEx = (id: string) => notes.filter((n) => n.exercise_id === id)
  const nameOf = (id: string) => exs.find((e) => e.id === id)?.name ?? t('Exercise')

  // read-only: the exercises that have notes, newest first
  if (!canWrite) {
    if (notes.length === 0) return null
    const ids = [...new Set(notes.map((n) => n.exercise_id))]
    return (
      <div className={`${card} flex flex-col gap-3`}>
        <div>
          <p className="big text-[19px]">{t('My exercise notes')}</p>
          {ownerId && <p className="text-sm text-mut">{t('Written by the client before or outside your programs.')}</p>}
        </div>
        <ul className="flex flex-col gap-2">
          {ids.map((id) => (
            <li key={id} className="rounded-[14px] bg-field p-3">
              <p className="font-extrabold">{nameOf(id)}</p>
              {byEx(id).slice(0, 5).map((n) => (
                <p key={n.id} className="text-sm"><span className="text-mut">{fmtDate(n.logged_on)}</span> · {noteText(n)}</p>
              ))}
            </li>
          ))}
        </ul>
      </div>
    )
  }

  const q = search.trim().toLowerCase()
  // muscle-group buttons (Giorgi, 2026-11-13): only the groups that have exercises
  const groups = [...new Set(exs.map((e) => e.muscle_group).filter((g): g is string => !!g))]
    .sort((a, b) => (GROUP_ORDER.indexOf(a) + 99) % 99 - (GROUP_ORDER.indexOf(b) + 99) % 99 || a.localeCompare(b))
  const shown = exs.filter((e) => (!group || e.muscle_group === group) && (!q || exText(e).name.toLowerCase().includes(q) || e.name.toLowerCase().includes(q) || (e.muscle_group ?? '').toLowerCase().includes(q)))

  // Today without a coach (Giorgi, 2026-11-22; mock-up marketing/profile-today-mockup.png): what I did today,
  // the last exercises I did (last numbers filled in), and the whole list behind one button
  const today = localDate()
  const doneToday = notes.filter((n) => n.logged_on === today)
  const recentIds = [...new Set(notes.map((n) => n.exercise_id))].filter((id) => exs.some((e) => e.id === id)).slice(0, 5)

  // one exercise row; `where` keeps the same exercise in "Done before" and the full list apart
  const item = (e: Ex, where: string) => {
    const key = `${where}:${e.id}`
    const isOpen = openId === key
    const list = byEx(e.id)
    return (
      <li key={key} className="rounded-[14px] bg-field">
        <button type="button" aria-expanded={isOpen} onClick={() => open(key, list[0])} className="flex w-full items-center gap-3 p-3 text-left">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-extrabold">{e.name}</span>
            <span className="block truncate text-sm text-mut">
              {list[0] ? `${fmtDate(list[0].logged_on)} · ${noteText(list[0])}` : e.muscle_group ? muscleGroup(e.muscle_group) : t('No notes yet')}
            </span>
            {where === 'all' && isPlace(e.place) && <span className="mt-1 inline-block"><Chip tone={placeTone(e.place)}>{placeIcon(e.place)} {placeName(e.place)}</Chip></span>}
          </span>
          <Icon name={isOpen ? 'up' : 'down'} className="h-5 w-5 flex-none text-mut" />
        </button>
        {isOpen && (
          <div className="flex flex-col gap-2 px-3 pb-3">
            {/* how to do it (Giorgi, 2026-11-19: a trainee with no coach saw only the name) */}
            {e.video_path && videoUrls[e.video_path] && <video key={e.video_path} src={videoUrls[e.video_path]} controls className="w-full rounded-[14px] bg-hero" playsInline />}
            {e.instructions && <p className="text-sm text-mut">{e.instructions}</p>}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor={`n-sets-${key}`} className={label}>{t('Sets')}</label>
                <input id={`n-sets-${key}`} className={input} inputMode="numeric" value={form.sets} onChange={(ev) => setForm({ ...form, sets: ev.target.value.replace(/\D/g, '').slice(0, 3) })} placeholder="3" />
              </div>
              <div>
                <label htmlFor={`n-reps-${key}`} className={label}>{t('Reps')}</label>
                <input id={`n-reps-${key}`} className={input} inputMode="numeric" value={form.reps} onChange={(ev) => setForm({ ...form, reps: ev.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="10" />
              </div>
              <div>
                <label htmlFor={`n-kg-${key}`} className={label}>{t('kg')}</label>
                <input id={`n-kg-${key}`} className={input} inputMode="decimal" value={form.kg} onChange={(ev) => setForm({ ...form, kg: ev.target.value.slice(0, 7) })} placeholder="40" />
              </div>
            </div>
            <label htmlFor={`n-note-${key}`} className="sr-only">{t('Note (optional)')}</label>
            <input id={`n-note-${key}`} className={input} maxLength={300} value={form.note} onChange={(ev) => setForm({ ...form, note: ev.target.value })} placeholder={t('Note (optional)')} />
            {err && <p className={errorBox}>{err}</p>}
            <button type="button" disabled={busy} onClick={() => save(e.id)} className={`${btn} h-11`}>{busy ? t('Saving…') : t('Save')}</button>
            {list.length > 0 && (
              <ul className="flex flex-col gap-1 pt-1">
                {list.slice(0, 10).map((n) => (
                  <li key={n.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 truncate"><span className="text-mut">{fmtDate(n.logged_on)}</span> · {noteText(n)}</span>
                    <button type="button" aria-label={t('Delete note')} onClick={() => remove(n.id)} className="flex h-8 min-h-0 w-8 flex-none items-center justify-center rounded-full text-mut">
                      <Icon name="x" className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </li>
    )
  }

  // one card (Giorgi 2026-11-28, mock-up marketing/mockups/week-list-solo-today.png C): today, the last exercises
  // (one tap to save today) and "Other exercise" for the whole list
  const short = !showAll && !q && !group
  const listBody = (
    <>
      <label htmlFor="ex-notes-search" className="sr-only">{t('Search exercises')}</label>
      <input id="ex-notes-search" className={input} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Search exercises')} autoComplete="off" />
      {groups.length > 1 && (
        // one row you swipe sideways, so the exercises show right away (Giorgi, 2026-11-16)
        <div role="group" aria-label={t('Muscle group')} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>button]:flex-none">
          <button type="button" aria-pressed={group === ''} onClick={() => setGroup('')} className={`${group === '' ? pillOn : pillOff} px-3`}>{t('All')}</button>
          {groups.map((g) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(group === g ? '' : g)} className={`${group === g ? pillOn : pillOff} px-3`}>{muscleGroup(g)}</button>
          ))}
        </div>
      )}
      {shown.length === 0 && <p className="text-sm text-mut">{t('No exercises here.')}</p>}
      {/* the first 5, so habits and streaks below aren't buried (Giorgi, 2026-12-05); search and the muscle
          buttons always look in the whole list */}
      <ul className="flex flex-col gap-2">{(short ? shown.slice(0, 5) : shown).map((e) => item(e, 'all'))}</ul>
      {short && shown.length > 5 && (
        <button type="button" onClick={() => setShowAll(true)} className={`${btnSecondary} flex items-center justify-center gap-2`}>
          <Icon name="down" className="h-[18px] w-[18px]" />{t('Show all {n} exercises', { n: shown.length })}
        </button>
      )}
    </>
  )

  // nothing written yet: the list straight away
  if (notes.length === 0) {
    return (
      <div className={`${card} flex flex-col gap-3`}>
        <div>
          <p className="big text-[19px]">{t('My exercises')}</p>
          <p className="text-sm text-mut">{t('Tap an exercise and write what you did. Only you can see it, and your future coach.')}</p>
        </div>
        {listBody}
      </div>
    )
  }

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-2">
        <p className="big text-[19px]">{t('What I did today')}</p>
        {doneToday.length > 0
          ? <span className="rounded-full bg-ok-soft px-2.5 py-1 text-xs font-extrabold text-ok-ink">{t('{n} exercises', { n: new Set(doneToday.map((n) => n.exercise_id)).size })}</span>
          : <span className="text-xs text-mut">{t('Nothing yet')}</span>}
      </div>
      {doneToday.length > 0 && (
        <ul className="flex flex-col">
          {doneToday.map((n) => (
            <li key={n.id} className="flex items-center justify-between gap-3 border-b border-line py-2 text-sm last:border-b-0">
              <span className="min-w-0 truncate font-bold">{nameOf(n.exercise_id)}</span>
              <span className="flex-none text-mut">{noteText(n)}</span>
            </li>
          ))}
        </ul>
      )}
      {recentIds.length > 0 && !showAll && (
        <>
          <p className="text-[13px] text-mut">{t('Done before: tap one and save today.')}</p>
          <ul className="flex flex-col gap-2">{recentIds.map((id) => item(exs.find((e) => e.id === id)!, 'recent'))}</ul>
        </>
      )}
      {showAll ? (
        <div className="flex flex-col gap-3 border-t border-line pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-extrabold">{t('All exercises')}</p>
            <button type="button" onClick={() => setShowAll(false)} className="h-9 flex-none text-sm font-extrabold text-pri-ink">{t('Hide')}</button>
          </div>
          {listBody}
        </div>
      ) : (
        <button type="button" onClick={() => setShowAll(true)} className={`${btnSecondary} flex items-center justify-center gap-2`}>
          <Icon name="search" className="h-[18px] w-[18px]" />{t('Other exercise ({n})', { n: exs.length })}
        </button>
      )}
    </div>
  )
}
