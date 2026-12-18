import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { currentUser, supabase } from '../lib/supabase'
import { btn, btnDark, btnSecondary, btnSmall, card, errorBox, formBox, input, label, pill, pillOff, pillOn, textarea } from '../styles'
import { Chip, ExThumb, Icon, LibraryTabs, RoundButton, Screen, TopTitle } from '../ui'
import VideoPicker from './VideoPicker'
import { videoExt, videoType } from '../lib/video'
import { exText, muscleGroup, t } from '../lib/i18n'
import { isPlace, type Place, PLACES, placeIcon, placeName, placeOn, placeTone, STARTER_GROUPS } from '../lib/place'
import { useKeepInPlace } from '../lib/keepPlace'

type Ex = {
  id: string
  name: string
  muscle_group: string | null
  instructions: string | null
  name_ka: string | null
  instructions_ka: string | null
  video_path: string | null
  coach_id: string | null
  place: string | null
}

export default function Exercises() {
  const [rows, setRows] = useKept<Ex[]>('Exercises.Exercises.rows', [])
  const [q, setQ] = useState('')
  const [name, setName] = useState('')
  const [muscle, setMuscle] = useState('')
  const [instr, setInstr] = useState('')
  const [place, setPlace] = useState<Place | null>(null)
  // filter: where the exercise is done ('' = everywhere)
  const [where, setWhere] = useState<Place | ''>('')
  const [file, setFile] = useState<File | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [playUrl, setPlayUrl] = useState<{ id: string; url: string } | null>(null)
  // ?new=1 (Home → Quick actions) opens the form right away
  const [showNew, setShowNew] = useState(() => new URLSearchParams(window.location.search).has('new'))
  const [group, setGroup] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const keep = useKeepInPlace(openId)
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const [delMsg, setDelMsg] = useState<{ id: string; text: string } | null>(null)
  // editing one of my own exercises: its fields, a new video, or removing the old one
  const [editId, setEditId] = useState<string | null>(null)
  const [draft, setDraft] = useState<{ name: string; muscle: string; instr: string; place: Place | null }>({ name: '', muscle: '', instr: '', place: null })
  const [editFile, setEditFile] = useState<File | null>(null)
  const [dropVideo, setDropVideo] = useState(false)
  const [editErr, setEditErr] = useState('')

  const load = async () => {
    const u = { user: await currentUser() }
    const uid = u.user?.id
    if (!uid) return
    const { data } = await supabase
      .from('exercises')
      .select('*')
      .or(`coach_id.eq.${uid},coach_id.is.null`)
      .order('created_at', { ascending: false })
    if (data) setRows((data as Ex[]).map(exText))
  }

  useEffect(() => {
    load()
  }, [])

  const play = async (row: Ex) => {
    if (!row.video_path) return
    const { data, error } = await supabase.storage
      .from('exercise-videos')
      .createSignedUrl(row.video_path, 3600)
    if (error) return setMsg(t('Cannot open video:') + ' ' + error.message)
    setPlayUrl({ id: row.id, url: data.signedUrl })
  }

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg('')
    if (name.trim().length < 2) return setMsg(t('Type exercise name.'))
    setBusy(true)
    try {
      const u = { user: await currentUser() }
      const uid = u.user?.id
      if (!uid) throw new Error(t('Not logged in.'))
      let video_path: string | null = null
      if (file) {
        video_path = `${uid}/${crypto.randomUUID()}.${videoExt(file)}`
        const { error: upErr } = await supabase.storage.from('exercise-videos').upload(video_path, file, { contentType: videoType(file) })
        if (upErr) throw upErr
      }
      const { error } = await supabase.from('exercises').insert({
        coach_id: uid,
        name: name.trim(),
        muscle_group: muscle.trim() || null,
        instructions: instr.trim() || null,
        video_path,
        place,
      })
      if (error) throw error
      setName('')
      setMuscle('')
      setInstr('')
      setPlace(null)
      setFile(null)
      await load()
      setShowNew(false)
      setMsg(t('Exercise saved.'))
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setMsg((err as any)?.message ?? t('Save failed.'))
    } finally {
      setBusy(false)
    }
  }

  const startEdit = (r: Ex) => {
    setEditId(r.id)
    setDraft({ name: r.name, muscle: r.muscle_group ?? '', instr: r.instructions ?? '', place: isPlace(r.place) ? r.place : null })
    setEditFile(null)
    setDropVideo(false)
    setEditErr('')
    setConfirmDel(null)
  }

  const saveEdit = async (r: Ex) => {
    setEditErr('')
    if (draft.name.trim().length < 2) return setEditErr(t('Type exercise name.'))
    setBusy(true)
    try {
      const uid = (await currentUser())?.id
      if (!uid) throw new Error(t('Not logged in.'))
      let video_path = dropVideo ? null : r.video_path
      if (editFile) {
        video_path = `${uid}/${crypto.randomUUID()}.${videoExt(editFile)}`
        const { error: upErr } = await supabase.storage.from('exercise-videos').upload(video_path, editFile, { contentType: videoType(editFile) })
        if (upErr) throw upErr
      }
      const { error } = await supabase.from('exercises').update({
        name: draft.name.trim(),
        muscle_group: draft.muscle.trim() || null,
        instructions: draft.instr.trim() || null,
        video_path,
        place: draft.place,
      }).eq('id', r.id)
      if (error) throw error
      // the old video file goes once the change is saved
      if (r.video_path && r.video_path !== video_path) await supabase.storage.from('exercise-videos').remove([r.video_path])
      setEditId(null)
      setPlayUrl(null)
      setMsg(t('Exercise saved.'))
      await load()
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setEditErr((err as any)?.message ?? t('Save failed.'))
    } finally {
      setBusy(false)
    }
  }

  // an exercise used in a program can't go (workout history points at it); say which programs use it
  const remove = async (r: Ex) => {
    setConfirmDel(null)
    setDelMsg(null)
    const { data: uses } = await supabase.from('program_exercises').select('day_id').eq('exercise_id', r.id).eq('hidden', false)
    const dayIds = [...new Set(((uses as { day_id: string }[]) ?? []).map((u) => u.day_id))]
    if (dayIds.length > 0) {
      const { data: days } = await supabase.from('program_days').select('program_id').in('id', dayIds)
      const progIds = [...new Set(((days as { program_id: string }[]) ?? []).map((d) => d.program_id))]
      const { data: progs } = await supabase.from('programs').select('name').in('id', progIds)
      const names = ((progs as { name: string }[]) ?? []).map((p) => `"${p.name}"`).join(', ')
      return setDelMsg({ id: r.id, text: progIds.length === 1 ? t('Used in {names}. Remove it from that program first.', { names }) : t('Used in {names}. Remove it from those programs first.', { names }) })
    }
    const { error } = await supabase.from('exercises').delete().eq('id', r.id)
    // still in clients' workout history (removed from a program but logged before)
    if (error?.code === '23503') return setDelMsg({ id: r.id, text: t("Clients already logged this exercise, so it stays in their history and can't be deleted.") })
    if (error) return setDelMsg({ id: r.id, text: t('Could not delete:') + ' ' + error.message })
    if (r.video_path) await supabase.storage.from('exercise-videos').remove([r.video_path])
    setOpenId(null)
    setMsg(t('Deleted "{name}".', { name: r.name }))
    load()
  }

  // muscle-group filter chips come from the library itself: the starter groups in their order, then the coach's own
  const present = new Set(rows.map((r) => r.muscle_group?.trim()).filter((g): g is string => !!g))
  const groups = [...STARTER_GROUPS.filter((g) => present.has(g)), ...[...present].filter((g) => !STARTER_GROUPS.includes(g)).sort()]
  const filtered = rows.filter((r) => {
    if (!r.name.toLowerCase().includes(q.toLowerCase())) return false
    if (where && r.place !== where) return false
    if (group === 'mine') return r.coach_id != null
    if (group) return r.muscle_group?.trim() === group
    return true
  })

  return (
    <Screen
      top={
        <>
          <TopTitle right={<RoundButton label={t('New exercise')} onClick={() => setShowNew(!showNew)} icon={showNew ? 'x' : 'plus'} />}>{t('Programs')}</TopTitle>
          <div className="mt-5"><LibraryTabs active="exercises" /></div>
        </>
      }
    >

      {showNew && (
        <form onSubmit={add} className={formBox}>
          <p className="font-extrabold">{t('New exercise')}</p>
          <div>
            <label htmlFor="ex-name" className={label}>{t('Name')}</label>
            <input id="ex-name" className={input} placeholder={t('e.g. Goblet squat')} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label htmlFor="ex-muscle" className={label}>{t('Muscle group')}</label>
            <input id="ex-muscle" className={input} placeholder={t('e.g. Legs, Chest, Back')} value={muscle} onChange={(e) => setMuscle(e.target.value)} />
          </div>
          <PlacePicker value={place} onChange={setPlace} />
          <div>
            <label htmlFor="ex-instr" className={label}>{t('How to do it')}</label>
            <textarea id="ex-instr" className={textarea} placeholder={t('Short cues your client will read')} value={instr} onChange={(e) => setInstr(e.target.value)} />
          </div>
          <div>
            <p className={label}>{t('Video (optional)')}</p>
            <VideoPicker id="ex-video" file={file} onChange={setFile} />
          </div>
          <button disabled={busy} className={btn}>{busy ? t('Saving…') : t('Save exercise')}</button>
        </form>
      )}
      {msg && <p className="text-sm font-semibold text-mut">{msg}</p>}

      <label className="flex h-12 items-center gap-2.5 rounded-[14px] border border-line bg-card px-4 text-mut">
        <Icon name="search" className="h-5 w-5 flex-none" />
        <span className="sr-only">{t('Search exercises')}</span>
        <input className="h-full min-w-0 flex-1 bg-transparent text-ink placeholder:text-mut focus:outline-none" placeholder={t('Search exercises')} value={q} onChange={(e) => setQ(e.target.value)} />
      </label>

      {/* one row you swipe sideways, so the exercises show right away (Giorgi, 2026-11-16) */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>button]:flex-none">
        <button type="button" aria-pressed={group === ''} onClick={() => setGroup('')} className={group === '' ? pillOn : pillOff}>{t('All')}</button>
        {groups.map((g) => (
          <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={group === g ? pillOn : pillOff}>{muscleGroup(g)}</button>
        ))}
        <button type="button" aria-pressed={group === 'mine'} onClick={() => setGroup('mine')} className={group === 'mine' ? pillOn : pillOff}>{t('Mine')}</button>
      </div>
      {/* where it's done (99_exercise_place.sql); works together with the muscle group */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>button]:flex-none">
        <button type="button" aria-pressed={where === ''} onClick={() => setWhere('')} className={`${where === '' ? pillOn : pillOff}`}>{t('Everywhere')}</button>
        {PLACES.map((p) => (
          <button key={p} type="button" aria-pressed={where === p} onClick={() => setWhere(p)} className={`${where === p ? `${pill} ${placeOn(p)}` : pillOff} gap-1`}>
            <span aria-hidden>{placeIcon(p)}</span>{placeName(p)}
          </button>
        ))}
      </div>

      {filtered.length > 0 ? (
        <div className="flex flex-col gap-2">
          {filtered.map((r) => (
            <div key={r.id} className="rounded-[16px] bg-card">
              <button
                type="button"
                aria-expanded={openId === r.id}
                onClick={(e) => keep(e.currentTarget, () => setOpenId(openId === r.id ? null : r.id))}
                className="flex w-full items-center gap-3 px-3 py-3 text-left"
              >
                <ExThumb place={r.place} video={!!r.video_path} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{r.name}</span>
                  <span className="block text-sm text-mut">{[r.muscle_group && muscleGroup(r.muscle_group), r.coach_id ? t('yours') : t('starter')].filter(Boolean).join(' · ')}</span>
                  {isPlace(r.place) && <span className="mt-1 inline-block"><Chip tone={placeTone(r.place)}>{placeIcon(r.place)} {placeName(r.place)}</Chip></span>}
                </span>
                <Icon name={openId === r.id ? 'up' : 'down'} className="h-5 w-5 text-mut" />
              </button>
              {openId === r.id && editId === r.id && (
                <div className="flex flex-col gap-3 px-3 pb-3">
                  <div>
                    <label htmlFor={`ed-name-${r.id}`} className={label}>{t('Name')}</label>
                    <input id={`ed-name-${r.id}`} className={input} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                  </div>
                  <div>
                    <label htmlFor={`ed-muscle-${r.id}`} className={label}>{t('Muscle group')}</label>
                    <input id={`ed-muscle-${r.id}`} className={input} value={draft.muscle} onChange={(e) => setDraft({ ...draft, muscle: e.target.value })} />
                  </div>
                  <PlacePicker value={draft.place} onChange={(p) => setDraft({ ...draft, place: p })} />
                  <div>
                    <label htmlFor={`ed-instr-${r.id}`} className={label}>{t('How to do it')}</label>
                    <textarea id={`ed-instr-${r.id}`} className={textarea} value={draft.instr} onChange={(e) => setDraft({ ...draft, instr: e.target.value })} />
                  </div>
                  <div className="flex flex-col gap-2">
                    <p className={label}>{t('Video (optional)')}</p>
                    {r.video_path && !dropVideo && !editFile && (
                      <button type="button" onClick={() => setDropVideo(true)} className={`${btnSmall} self-start text-danger`}>{t('Remove video')}</button>
                    )}
                    {dropVideo && <p className="text-sm text-mut">{t('The video will be removed when you save.')}</p>}
                    <VideoPicker id={`ed-video-${r.id}`} file={editFile} onChange={(f) => { setEditFile(f); if (f) setDropVideo(false) }} hint={r.video_path ? t('A new video replaces the old one.') : undefined} />
                  </div>
                  {editErr && <p className={errorBox}>{editErr}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setEditId(null)} className={btnSecondary}>{t('Cancel')}</button>
                    <button type="button" disabled={busy} onClick={() => saveEdit(r)} className={`${btn} h-11`}>{busy ? t('Saving…') : t('Save')}</button>
                  </div>
                </div>
              )}
              {openId === r.id && editId !== r.id && (
                <div className="flex flex-col gap-2 px-3 pb-3">
                  {r.instructions ? <p className="text-sm text-mut">{r.instructions}</p> : <p className="text-sm text-mut">{t('No instructions yet.')}</p>}
                  {r.video_path && playUrl?.id !== r.id && (
                    <button type="button" onClick={() => play(r)} className={`${btnDark} self-start`}>
                      <Icon name="play" className="h-4 w-4" /> {t('Play video')}
                    </button>
                  )}
                  {playUrl?.id === r.id && <video src={playUrl.url} controls className="w-full rounded-[14px]" playsInline />}
                  {r.coach_id && confirmDel !== r.id && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => startEdit(r)} className={btnSmall}>
                        {t('Edit exercise')}
                      </button>
                      <button type="button" onClick={() => { setConfirmDel(r.id); setDelMsg(null) }} className={`${btnSmall} text-danger`}>
                        {t('Delete exercise')}
                      </button>
                    </div>
                  )}
                  {confirmDel === r.id && (
                    <div className="flex flex-col gap-2 rounded-[14px] bg-field p-3">
                      <p className="text-sm font-semibold">{r.video_path ? t('Delete "{name}" and its video? This can\'t be undone.', { name: r.name }) : t('Delete "{name}"? This can\'t be undone.', { name: r.name })}</p>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setConfirmDel(null)} className={`${btnSmall} bg-card`}>{t('Cancel')}</button>
                        <button type="button" onClick={() => remove(r)} className={`${btnSmall} bg-danger text-white`}>{t('Delete')}</button>
                      </div>
                    </div>
                  )}
                  {delMsg?.id === r.id && <p className={errorBox}>{delMsg.text}</p>}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className={`${card} text-center`}>
          <p className="font-extrabold">{rows.length === 0 ? t('No exercises yet') : t('Nothing matches')}</p>
          <p className="mt-1 text-sm text-mut">{rows.length === 0 ? t('Tap + to add your first exercise.') : t('Try another search or filter.')}</p>
        </div>
      )}
    </Screen>
  )
}

// optional "where it's done" for a coach's own exercise; tap again to clear
function PlacePicker({ value, onChange }: { value: Place | null; onChange: (p: Place | null) => void }) {
  return (
    <div>
      <p className={label}>{t('Where it is done (optional)')}</p>
      <div className="grid grid-cols-3 gap-2">
        {PLACES.map((p) => (
          <button key={p} type="button" aria-pressed={value === p} onClick={() => onChange(value === p ? null : p)}
            className={`flex min-h-[54px] flex-col items-center justify-center rounded-[12px] border-[1.5px] px-1 text-xs font-bold ${value === p ? placeOn(p) : 'border-line bg-card text-ink'}`}>
            <span aria-hidden className="text-base leading-none">{placeIcon(p)}</span>{placeName(p)}
          </button>
        ))}
      </div>
    </div>
  )
}
