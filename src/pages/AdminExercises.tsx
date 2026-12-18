import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { supabase } from '../lib/supabase'
import { btn, btnDark, btnSecondary, btnSmall, card, errorBox, input, label, pillOff, pillOn, textarea } from '../styles'
import { Chip, ExThumb, Icon } from '../ui'
import VideoPicker from './VideoPicker'
import { videoExt, videoType } from '../lib/video'
import { muscleGroup, t } from '../lib/i18n'
import { isPlace, type Place, PLACES, placeIcon, placeName, placeOn, STARTER_GROUPS as GROUPS } from '../lib/place'

// Admin panel, step 7 (47_admin_starter_exercises.sql): starter exercises every coach sees, in English
// and Georgian, with videos in the "starter/" storage folder. Coaches can't change them.
// alt_exercise_id = the system's pick when this one is taken (64_taken_alternatives.sql)
type Ex = { id: string; name: string; name_ka: string | null; muscle_group: string | null; instructions: string | null; instructions_ka: string | null; name_ru: string | null; instructions_ru: string | null; video_path: string | null; alt_exercise_id: string | null; place: string | null }
type Draft = { id: string | null; name: string; name_ka: string; muscle_group: string; instructions: string; instructions_ka: string; name_ru: string; instructions_ru: string; video_path: string | null; alt: string; place: Place | null }

const blank: Draft = { id: null, name: '', name_ka: '', muscle_group: 'Chest', instructions: '', instructions_ka: '', name_ru: '', instructions_ru: '', video_path: null, alt: '', place: null }

export default function AdminExercises() {
  const [list, setList] = useKept<Ex[]>('AdminExercises.AdminExercises.list', [])
  const [q, setQ] = useState('')
  // the list starts closed so the page stays short; searching opens it
  const [listOpen, setListOpen] = useState(false)
  const [group, setGroup] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [msg, setMsg] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const run = async () => {
      const { data, error } = await supabase.from('exercises')
        .select('id,name,name_ka,name_ru,muscle_group,instructions,instructions_ka,instructions_ru,video_path,alt_exercise_id,place')
        .is('coach_id', null).order('muscle_group').order('name')
      if (error) setMsg(error.message)
      setList((data as Ex[]) ?? [])
    }
    run()
  }, [tick])

  const query = q.trim().toLowerCase()
  const shown = list.filter((x) =>
    (!group || x.muscle_group === group) &&
    (!query || x.name.toLowerCase().includes(query) || (x.name_ka ?? '').toLowerCase().includes(query) || (x.name_ru ?? '').toLowerCase().includes(query)))

  const open = (x: Ex) => setDraft({
    id: x.id, name: x.name, name_ka: x.name_ka ?? '', muscle_group: x.muscle_group ?? 'Chest',
    instructions: x.instructions ?? '', instructions_ka: x.instructions_ka ?? '', name_ru: x.name_ru ?? '', instructions_ru: x.instructions_ru ?? '', video_path: x.video_path, alt: x.alt_exercise_id ?? '', place: isPlace(x.place) ? x.place : null,
  })

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-extrabold">{t('Starter exercises')}</p>
        {!draft && <button type="button" onClick={() => { setDraft(blank); setMsg('') }} className={btnSmall}>{t('+ New')}</button>}
      </div>
      {msg && <p className="text-sm font-semibold text-ok-ink">{msg}</p>}

      {draft ? (
        <Editor
          draft={draft}
          all={list}
          onClose={(saved) => {
            setDraft(null)
            if (saved) {
              setMsg(saved)
              setTick((n) => n + 1)
            }
          }}
        />
      ) : (
        <>
          <label className="flex h-11 items-center gap-2 rounded-[14px] border border-line bg-field px-3 text-mut">
            <Icon name="search" className="h-5 w-5 flex-none" />
            <span className="sr-only">{t('Search exercises')}</span>
            <input className="h-full min-w-0 flex-1 bg-transparent text-ink placeholder:text-mut focus:outline-none" placeholder={t('Search exercises')} value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setListOpen(false) }} />
          </label>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" aria-pressed={group === ''} onClick={() => setGroup('')} className={`${group === '' ? pillOn : pillOff} px-3`}>{t('All')} {list.length}</button>
            {GROUPS.map((g) => (
              <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={`${group === g ? pillOn : pillOff} px-3`}>
                {muscleGroup(g)} {list.filter((x) => x.muscle_group === g).length}
              </button>
            ))}
          </div>
          <button type="button" aria-expanded={listOpen || !!query} onClick={() => { if (listOpen || query) { setListOpen(false); setQ('') } else setListOpen(true) }} className="flex h-10 items-center gap-1.5 self-start text-sm font-extrabold text-pri-ink">
            <Icon name={listOpen || query ? 'up' : 'down'} className="h-4 w-4" />
            {listOpen || query ? t('Hide list') : t('Show list ({n})', { n: shown.length })}
          </button>
          {(listOpen || !!query) && (
            <div className="flex flex-col">
              {shown.map((x) => (
                <button key={x.id} type="button" onClick={() => { open(x); setMsg('') }} className="flex items-center gap-3 border-t border-line py-2.5 text-left first:border-t-0">
                  <ExThumb place={x.place} video={!!x.video_path} small />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold">{x.name}</span>
                    <span className="block truncate text-sm text-mut">{x.name_ka || t('No Georgian name yet')}</span>
                  </span>
                  {x.muscle_group && <Chip>{muscleGroup(x.muscle_group)}</Chip>}
                </button>
              ))}
              {shown.length === 0 && <p className="text-sm text-mut">{t('Nothing matches')}</p>}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// add or edit one starter exercise; the video uploads to starter/ and replaces the old one
function Editor({ draft, all, onClose }: { draft: Draft; all: Ex[]; onClose: (saved: string | null) => void }) {
  const [d, setD] = useState<Draft>(draft)
  const [file, setFile] = useState<File | null>(null)
  const [removeVideo, setRemoveVideo] = useState(false)
  const [playUrl, setPlayUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (p: Partial<Draft>) => setD({ ...d, ...p })

  const play = async () => {
    if (!d.video_path) return
    const { data, error } = await supabase.storage.from('exercise-videos').createSignedUrl(d.video_path, 3600)
    if (error) return setErr(t('Cannot open video:') + ' ' + error.message)
    setPlayUrl(data.signedUrl)
  }

  const save = async () => {
    setErr('')
    if (d.name.trim().length < 2) return setErr(t('Type exercise name.'))
    setBusy(true)
    try {
      let video_path = removeVideo ? null : d.video_path
      if (file) {
        video_path = `starter/${crypto.randomUUID()}.${videoExt(file)}`
        const { error: upErr } = await supabase.storage.from('exercise-videos').upload(video_path, file, { contentType: videoType(file) })
        if (upErr) throw upErr
      }
      const row = {
        name: d.name.trim().slice(0, 120),
        name_ka: d.name_ka.trim().slice(0, 120) || null,
        muscle_group: d.muscle_group,
        instructions: d.instructions.trim().slice(0, 1000) || null,
        instructions_ka: d.instructions_ka.trim().slice(0, 1000) || null,
        name_ru: d.name_ru.trim().slice(0, 120) || null,
        instructions_ru: d.instructions_ru.trim().slice(0, 1000) || null,
        video_path,
        alt_exercise_id: d.alt && d.alt !== d.id ? d.alt : null,
        place: d.place,
      }
      const { error } = d.id
        ? await supabase.from('exercises').update(row).eq('id', d.id).is('coach_id', null)
        : await supabase.from('exercises').insert({ ...row, coach_id: null })
      if (error) throw error
      // the old video file goes once the new one is saved (or the video was removed)
      if (draft.video_path && draft.video_path !== video_path && draft.video_path.startsWith('starter/')) {
        await supabase.storage.from('exercise-videos').remove([draft.video_path])
      }
      onClose(d.id ? t('Saved "{name}".', { name: row.name }) : t('Added "{name}".', { name: row.name }))
    } catch (e: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setErr(t('Could not save:') + ' ' + ((e as any)?.message ?? ''))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-bold text-mut">{d.id ? t('Edit starter exercise') : t('New starter exercise')}</p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="ax-name" className={label}>{t('Name (English)')}</label>
          <input id="ax-name" className={input} maxLength={120} value={d.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div>
          <label htmlFor="ax-name-ka" className={label}>{t('Name (Georgian)')}</label>
          <input id="ax-name-ka" className={input} maxLength={120} value={d.name_ka} onChange={(e) => set({ name_ka: e.target.value })} />
        </div>
      </div>
      <div>
        <label htmlFor="ax-name-ru" className={label}>{t('Name (Russian)')}</label>
        <input id="ax-name-ru" className={input} maxLength={120} value={d.name_ru} onChange={(e) => set({ name_ru: e.target.value })} />
      </div>
      <div>
        <p className={label}>{t('Muscle group')}</p>
        <div className="flex flex-wrap gap-1.5">
          {GROUPS.map((g) => (
            <button key={g} type="button" aria-pressed={d.muscle_group === g} onClick={() => set({ muscle_group: g })} className={`${d.muscle_group === g ? pillOn : pillOff} px-3`}>{muscleGroup(g)}</button>
          ))}
        </div>
      </div>
      <div>
        <p className={label}>{t('Where it is done')}</p>
        <div className="grid grid-cols-3 gap-2">
          {PLACES.map((p) => (
            <button key={p} type="button" aria-pressed={d.place === p} onClick={() => set({ place: d.place === p ? null : p })}
              className={`flex min-h-[54px] flex-col items-center justify-center rounded-[12px] border-[1.5px] px-1 text-xs font-bold ${d.place === p ? placeOn(p) : 'border-line bg-card text-ink'}`}>
              <span aria-hidden className="text-base leading-none">{placeIcon(p)}</span>{placeName(p)}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="ax-instr" className={label}>{t('How to do it (English)')}</label>
        <textarea id="ax-instr" className={textarea} maxLength={1000} value={d.instructions} onChange={(e) => set({ instructions: e.target.value })} />
      </div>
      <div>
        <label htmlFor="ax-instr-ka" className={label}>{t('How to do it (Georgian)')}</label>
        <textarea id="ax-instr-ka" className={textarea} maxLength={1000} value={d.instructions_ka} onChange={(e) => set({ instructions_ka: e.target.value })} />
      </div>
      <div>
        <label htmlFor="ax-instr-ru" className={label}>{t('How to do it (Russian)')}</label>
        <textarea id="ax-instr-ru" className={textarea} maxLength={1000} value={d.instructions_ru} onChange={(e) => set({ instructions_ru: e.target.value })} />
      </div>
      <div>
        <label htmlFor="ax-alt" className={label}>{t('Alternative when taken')}</label>
        <select id="ax-alt" className={input} value={d.alt} onChange={(e) => set({ alt: e.target.value })}>
          <option value="">{t('Same muscle group (automatic)')}</option>
          {/* the same muscle group first */}
          {[...all].filter((x) => x.id !== d.id).sort((a, b) => Number(b.muscle_group === d.muscle_group) - Number(a.muscle_group === d.muscle_group) || a.name.localeCompare(b.name)).map((x) => (
            <option key={x.id} value={x.id}>{x.name}{x.muscle_group ? ` · ${muscleGroup(x.muscle_group)}` : ''}</option>
          ))}
        </select>
        <p className="mt-1 text-xs text-mut">{t('Suggested on Today when this exercise is taken (the "Taken?" update).')}</p>
      </div>
      <div className="flex flex-col gap-2 rounded-[14px] bg-field p-3">
        <p className="text-sm font-bold">{t('Video')}</p>
        {d.video_path && !removeVideo && !file && (
          <div className="flex flex-wrap gap-2">
            {playUrl ? (
              <video src={playUrl} controls playsInline className="w-full rounded-[12px] bg-hero" />
            ) : (
              <button type="button" onClick={play} className={btnDark}><Icon name="play" className="h-4 w-4" /> {t('Play video')}</button>
            )}
            <button type="button" onClick={() => setRemoveVideo(true)} className={`${btnSmall} text-danger`}>{t('Remove video')}</button>
          </div>
        )}
        {removeVideo && <p className="text-sm text-mut">{t('The video will be removed when you save.')}</p>}
        <VideoPicker id="ax-video" file={file} onChange={(f) => { setFile(f); if (f) setRemoveVideo(false) }} hint={d.video_path ? t('A new video replaces the old one.') : undefined} />
      </div>
      {err && <p className={errorBox}>{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onClose(null)} className={btnSecondary}>{t('Cancel')}</button>
        <button type="button" disabled={busy} onClick={save} className={`${btn} h-11`}>{busy ? t('Saving…') : t('Save')}</button>
      </div>
    </div>
  )
}
