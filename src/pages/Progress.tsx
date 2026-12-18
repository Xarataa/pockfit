import { didSomething } from '../lib/firstAction'
import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { Link } from 'react-router-dom'
import { localDate, parseLocalDate } from '../lib/date'
import { getMyClientRow } from '../lib/coach'
import { changeText, DEFAULT_TRACKED, labelOf, type MRow, partSummary, unitOf } from '../lib/measure'
import { currentUser, supabase } from '../lib/supabase'
import { boardMut, btn, card, formBox, input, label } from '../styles'
import { Chip, Icon, MeasurePicker, Screen, TopTitle, WeightChart } from '../ui'
import { changeTone, goalLabel } from '../lib/goal'
import BodyShape from './BodyShape'
import ClientGoals from './ClientGoals'
import ExerciseNotes from './ExerciseNotes'
import ShareStrip from './ShareStrip'
import { t } from '../lib/i18n'
import { StepsCard } from './Steps'

type M = MRow
type Photo = { id: string; storage_path: string; url?: string }

async function resizeImage(file: File, maxW = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, maxW / bmp.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  return new Promise((res) => canvas.toBlob((b) => res(b!), 'image/jpeg', 0.85))
}

// when a measurement was taken: its date, plus time of day from created_at so same-day entries keep their order
function measuredAt(r: M): number {
  const day = parseLocalDate(r.measured_on)
  if (r.created_at) {
    const c = new Date(r.created_at)
    day.setHours(c.getHours(), c.getMinutes(), c.getSeconds())
  }
  return day.getTime()
}

// points for the chart, oldest first
const weightPoints = (rows: M[]) =>
  rows.filter((r) => r.weight_kg != null).map((r) => ({ t: measuredAt(r), kg: Number(r.weight_kg) })).sort((a, b) => a.t - b.t)

export default function Progress() {
  const [rows, setRows] = useKept<M[]>('Progress.rows', [])
  // my body goal, set by my coach (39_body_goal.sql)
  const [goal, setGoal] = useKept<{ goal: string | null; kg: number | null }>('Progress.goal', { goal: null, kg: null })
  const [photos, setPhotos] = useKept<Photo[]>('Progress.photos', [])
  // per weekday: '' nothing, 'done', or 'partial' (finished with sets skipped)
  const [week, setWeek] = useKept<string[]>('Progress.week', ['', '', '', '', '', '', ''])
  const [showForm, setShowForm] = useState(false)
  // check-in messages show in the weight card, next to the form
  const [checkMsg, setCheckMsg] = useState('')
  const [weight, setWeight] = useState('')
  // measurements this client chose to track, and the check-in values typed for them
  const [tracked, setTracked] = useKept<string[]>('Progress.tracked', DEFAULT_TRACKED)
  const [vals, setVals] = useState<Record<string, string>>({})
  const [editTrack, setEditTrack] = useState(false)
  const [msg, setMsg] = useState('')
  const [myRowId, setMyRowId] = useKept<string | null>('Progress.myRowId', null)
  // no coach (52_solo_clients.sql): photos are only mine, so the text says "Only you"
  const [solo, setSolo] = useKept('Progress.solo', false)

  const soloNow = { v: false }
  const myClientId = async (): Promise<string | null> => {
    const row = await getMyClientRow()
    soloNow.v = row?.status === 'solo'
    setSolo(soloNow.v)
    return row?.id ?? null
  }

  const load = async () => {
    const cid = await myClientId()
    if (!cid) return setMsg(t('No client link yet.'))
    setMyRowId(cid)
    // this week, Monday to Sunday, for the weekly strip
    const monday = new Date()
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7)) // JS 0=Sun, so Mon=0 here
    const nextMonday = new Date(monday)
    nextMonday.setDate(nextMonday.getDate() + 7)
    // all at the same time (each request takes ~0.4 s from Georgia; it used to be 6-7 one after another)
    const [{ data: crow }, { data: m }, { data: ph }, { data: logs }] = await Promise.all([
      supabase.from('clients').select('*').eq('id', cid).maybeSingle(),
      supabase.from('measurements').select('*').eq('client_row_id', cid).order('created_at', { ascending: false }).limit(60),
      supabase.from('progress_photos').select('*').eq('client_row_id', cid).order('taken_on', { ascending: false }).order('created_at', { ascending: false }).limit(12),
      // finished workouts this week from all my programs (in case the coach reassigned mid-week)
      supabase.from('workout_logs').select('performed_on, partial, assignments!inner(client_row_id)').eq('assignments.client_row_id', cid).eq('completed', true).eq('missed', false).gte('performed_on', localDate(monday)).lt('performed_on', localDate(nextMonday)),
    ])
    setTracked((crow as { tracked_measurements?: string[] } | null)?.tracked_measurements ?? DEFAULT_TRACKED)
    setGoal({ goal: (crow as { body_goal?: string | null } | null)?.body_goal ?? null, kg: (crow as { goal_weight_kg?: number | null } | null)?.goal_weight_kg ?? null })
    const mRows = ((m as M[]) ?? [])
    // newest first: by day, then by save time (two check-ins on one day), the same order as the coach sees
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    mRows.sort((a: any, b: any) => {
      if (a.measured_on !== b.measured_on) return a.measured_on < b.measured_on ? 1 : -1
      if (a.created_at && b.created_at) return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      return 0
    })
    setRows(mRows)
    const byDay: Record<number, string> = {}
    for (const l of (logs as { performed_on: string; partial?: boolean }[]) ?? []) {
      const wd = parseLocalDate(l.performed_on).getDay()
      byDay[wd] = byDay[wd] === 'done' || !l.partial ? 'done' : 'partial'
    }
    // no coach: the days I logged at least one exercise on Today count too (Giorgi, 2026-11-16)
    if (soloNow.v) {
      const uid = (await currentUser())?.id
      const { data: notes } = uid
        ? await supabase.from('exercise_notes').select('logged_on').eq('owner_id', uid).gte('logged_on', localDate(monday)).lt('logged_on', localDate(nextMonday))
        : { data: null }
      for (const n of (notes as { logged_on: string }[]) ?? []) byDay[parseLocalDate(n.logged_on).getDay()] = 'done'
    }
    setWeek([1, 2, 3, 4, 5, 6, 0].map((d) => byDay[d] ?? ''))
    const list = ((ph as Photo[]) ?? [])
    // all 1-hour photo links in one request instead of one per photo
    if (list.length > 0) {
      const { data: signed } = await supabase.storage.from('progress-photos').createSignedUrls(list.map((p) => p.storage_path), 3600)
      const urlOf: Record<string, string> = {}
      for (const s of signed ?? []) if (s.path && s.signedUrl) urlOf[s.path] = s.signedUrl
      for (const p of list) p.url = urlOf[p.storage_path]
    }
    setPhotos(list)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const cid = await myClientId()
    if (!cid) return
    const num = (v: string) => Number(v.replace(',', '.'))
    const parts: Record<string, number> = {}
    for (const k of tracked) {
      const v = (vals[k] ?? '').trim()
      if (v !== '' && Number.isFinite(num(v))) parts[k] = num(v)
    }
    const w = weight.trim() === '' ? null : num(weight)
    if (w == null && Object.keys(parts).length === 0) return setCheckMsg(t('Fill in at least one box.'))
    const { error } = await supabase.from('measurements').insert({ client_row_id: cid, measured_on: localDate(), weight_kg: w, parts })
    if (error) return setCheckMsg(error.message)
    didSomething()
    setWeight('')
    setVals({})
    setShowForm(false)
    setCheckMsg(t('Saved.'))
    load()
  }

  const upload = async (f: File) => {
    const cid = await myClientId()
    if (!cid) return
    setMsg(t('Uploading…'))
    const small = await resizeImage(f)
    const path = `${cid}/${crypto.randomUUID()}.jpg`
    const { error: upErr } = await supabase.storage.from('progress-photos').upload(path, small)
    if (upErr) return setMsg(upErr.message)
    const { error: rowErr } = await supabase.from('progress_photos').insert({ client_row_id: cid, storage_path: path, taken_on: localDate() })
    if (rowErr) {
      // file is up but not listed: remove it so it does not sit there unseen
      await supabase.storage.from('progress-photos').remove([path])
      return setMsg(t('Photo not saved. Check net and try again.'))
    }
    setMsg(solo ? t('Photo saved. Only you see it.') : t('Photo saved. Only you + coach see it.'))
    load()
  }

  const saveTracked = async (list: string[]) => {
    const { error } = await supabase.rpc('set_my_tracked_measurements', { list })
    if (error) return error.message
    setTracked(list)
    setEditTrack(false)
    return null
  }

  // newest minus oldest weight, as a short badge
  const weights = rows.map((r) => r.weight_kg).filter((v) => v != null).map(Number)
  const lw = weights[0] ?? null
  const wDiff = weights.length > 1 ? weights[0] - weights[weights.length - 1] : null
  const wChange = wDiff == null ? null : { text: changeText(wDiff, 'kg') ?? '', tone: changeTone(goal.goal, 'weight', wDiff) }
  const doneThisWeek = week.filter(Boolean).length
  const todayIdx = (new Date().getDay() + 6) % 7 // Mon = 0
  const measureFields: [string, string, string, (v: string) => void][] = [
    ['pg-weight', t('Weight (kg)'), weight, setWeight],
    ...tracked.map((k, i): [string, string, string, (v: string) => void] => [
      `pg-m-${i}`,
      `${labelOf(k)} (${unitOf(k)})`,
      vals[k] ?? '',
      (v: string) => setVals((p) => ({ ...p, [k]: v })),
    ]),
  ]

  return (
    <Screen
      top={
        <>
          <TopTitle
            right={
              <Link to="/client/settings" aria-label={t('Your profile')} className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-white/10 text-white">
                <Icon name="users" />
              </Link>
            }
          >
            {t('Progress')}
          </TopTitle>
          <div className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <p className={`text-sm ${boardMut}`}>{t('Body weight')}</p>
          {!showForm && (
            <button type="button" onClick={() => { setShowForm(true); setCheckMsg('') }} className="h-9 rounded-[10px] bg-pri px-3.5 text-[13px] font-bold text-on-pri">{t('Update data')}</button>
          )}
        </div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="big text-[52px] leading-none">{lw != null ? `${lw} kg` : '—'}</p>
          {wChange && <Chip tone={wChange.tone}>{wChange.text}</Chip>}
        </div>
        {goal.goal && (
          <p className={`mt-1 text-sm font-bold ${boardMut}`}>
            {t('Goal:')} {t(goalLabel(goal.goal) ?? '')}{goal.kg ? ` · ${t('target {kg} kg', { kg: Number(goal.kg) })}` : ''}
          </p>
        )}
        <div className="mt-2"><WeightChart points={weightPoints(rows)} goalKg={goal.kg} dark /></div>
          </div>
        </>
      }
    >
      {/* steps from Apple Health, iPhone app only (Steps.tsx) */}
      <StepsCard />
      <ShareStrip />
      {(showForm || checkMsg) && (
        <div className={showForm ? formBox : ''}>
        {showForm && (
          <form onSubmit={save} className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="big text-[20px]">{t('Update data')}</p>
              <button type="button" aria-label={t('Close')} onClick={() => setShowForm(false)} className="flex h-9 min-h-0 w-9 items-center justify-center rounded-full text-mut"><Icon name="x" /></button>
            </div>
            <p className="text-sm text-mut">{t('Fill in what you measured. Empty boxes are skipped.')}</p>
            <div className="grid grid-cols-2 gap-2">
              {measureFields.map(([fid, lbl, v, set]) => (
                <div key={fid}>
                  <label htmlFor={fid} className={label}>{lbl}</label>
                  <input id={fid} className={input} inputMode="decimal" value={v} onChange={(e) => set(e.target.value)} />
                </div>
              ))}
            </div>
            <button className={btn}>{t('Save')}</button>
          </form>
        )}
        {checkMsg && <p className="text-sm font-semibold text-mut">{checkMsg}</p>}
        </div>
      )}

      {editTrack ? (
        <div className={formBox}>
          <p className="big text-[20px]">{t('What do you measure?')}</p>
          <MeasurePicker value={tracked} onSave={saveTracked} onCancel={() => setEditTrack(false)} />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <p className="big text-[19px]">{t('Measurements')}</p>
            <button type="button" onClick={() => setEditTrack(true)} className="text-sm font-extrabold text-pri-ink">{t('Change what I track')}</button>
          </div>
          {tracked.length === 0 ? (
            <p className={`${card} text-center text-sm text-mut`}>{t('Only weight for now. Tap "Change what I track" to add body measurements.')}</p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {tracked.map((k) => {
                const { latest: v, change: diff } = partSummary(rows, k)
                const c = changeText(diff, unitOf(k))
                return (
                  <div key={k} className="min-w-0 rounded-[16px] bg-card p-3">
                    <p className="truncate text-xs text-mut">{labelOf(k)}</p>
                    <p className="big text-[24px]">{v != null ? `${v} ${unitOf(k)}` : '—'}</p>
                    {c && <span className="mt-1 inline-block"><Chip tone={changeTone(goal.goal, k, diff)}>{c}</Chip></span>}
                  </div>
                )
              })}
            </div>
          )}
          {tracked.length > 0 && <BodyShape rows={rows} goal={goal.goal} box={card} />}
        </div>
      )}

      {myRowId && <ClientGoals clientId={myRowId} isClient />}
      <ExerciseNotes />

      <div className={card}>
        <div className="flex items-center justify-between">
          <p className="big text-[19px]">{t('This week')}</p>
          <span className="text-sm text-mut">{solo ? t('{n} days trained', { n: doneThisWeek }) : `${doneThisWeek} ${doneThisWeek === 1 ? t('workout') : t('workouts')}`}</span>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-xs text-mut">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => (
            <div key={d}>
              <div className={`h-8 rounded-[10px] ${week[i] === 'partial' ? 'border-2 border-pri bg-pri-soft' : week[i] ? 'bg-pri' : i === todayIdx ? 'border-2 border-dashed border-line2 bg-card' : 'bg-field'}`} />
              <p className="mt-1">{t(d)}</p>
            </div>
          ))}
        </div>
      </div>

      {msg && <p className="text-center text-sm font-semibold text-mut">{msg}</p>}

      <div className={card}>
        <div className="flex items-center justify-between">
          <p className="big text-[19px]">{t('Private photos')}</p>
          <span className="text-sm text-mut">{solo ? t('Only you') : t('Only you and your coach')}</span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <label className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-[14px] border-[1.5px] border-dashed border-line2 text-mut">
            <Icon name="camera" className="h-6 w-6" />
            <span className="text-xs font-bold">{t('Add photo')}</span>
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f) }} />
          </label>
          {photos.map((p) => p.url && <img key={p.id} src={p.url} alt="Progress photo" className="h-24 w-full rounded-[14px] object-cover" />)}
        </div>
      </div>
    </Screen>
  )
}
