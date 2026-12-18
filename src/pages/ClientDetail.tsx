import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { addDays, fmtDate, localDate, parseLocalDate } from '../lib/date'
import { type Asg, assignProgram, cancelPlanned, isCurrent, unassignProgram } from '../lib/program'
import { copyText } from '../lib/clipboard'
import { avatarUrl, currentUser, supabase } from '../lib/supabase'
import { btn, btnSecondary, btnSmall, card, errorBox, formBox, hint, infoBox, input, label, pillOff, pillOn } from '../styles'
import { Avatar, BottomSheet, Icon, IntakeSummary, Loading, Screen, TopBack, TopTabs, WeightChart } from '../ui'
import ClientExercises from './ClientExercises'
import LastWorkout from './LastWorkout'
import { ClientPlates } from './PlatesCards'
import { ClientHabits } from './HabitsCard'
import { ClientActivities, EatBackPicker } from './ActivitiesCard'
import { eatBackKcal } from '../lib/activities'
import ClientGoals from './ClientGoals'
import ExerciseNotes from './ExerciseNotes'
import ClientMeasurements from './ClientMeasurements'
import MacroFields from './MacroFields'
import ClientToday from './ClientToday'
import { type BodyGoal, changeTone, GOALS, goalLabel } from '../lib/goal'
import NutritionHistory from './NutritionHistory'
import { t } from '../lib/i18n'
import { useClientAvatars } from '../lib/coach'
import { useFeature } from '../lib/features'
import { fmtLiters } from '../lib/water'

// coach picks the client's goal and an optional target weight; can be changed any time
function GoalEditor({ clientId, value, onDone }: { clientId: string; value: { goal: BodyGoal | null; kg: number | null }; onDone: (g: { goal: BodyGoal | null; kg: number | null } | null) => void }) {
  const [goal, setGoal] = useState<BodyGoal | null>(value.goal)
  const [kg, setKg] = useState(value.kg != null ? String(value.kg) : '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const n = kg.trim() === '' ? null : Number(kg.replace(',', '.'))
    if (n != null && (!Number.isFinite(n) || n < 30 || n > 300)) return setErr(t('Target weight must be 30 to 300 kg.'))
    setBusy(true)
    setErr('')
    const { error } = await supabase.from('clients').update({ body_goal: goal, goal_weight_kg: n }).eq('id', clientId)
    setBusy(false)
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    onDone({ goal, kg: n })
  }
  return (
    <div className="flex flex-col gap-3 rounded-[14px] bg-field p-3">
      <div className="flex flex-wrap gap-2">
        {GOALS.map((g) => (
          <button key={g.key} type="button" aria-pressed={goal === g.key} onClick={() => setGoal(goal === g.key ? null : g.key)} className={goal === g.key ? pillOn : pillOff}>{t(g.label)}</button>
        ))}
      </div>
      <div>
        <label htmlFor="goal-kg" className={label}>{t('Target weight, kg (optional)')}</label>
        <input id="goal-kg" className={input} inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5))} placeholder={t('e.g. 75')} />
      </div>
      {err && <p className={errorBox}>{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onDone(null)} className={btnSecondary}>{t('Cancel')}</button>
        <button type="button" disabled={busy} onClick={save} className={`${btn} h-11`}>{busy ? t('Saving…') : t('Save')}</button>
      </div>
    </div>
  )
}

// water today against the goal, and a note when the last 7 full days were under 70% (coach only, no notification)
function WaterToday({ goalMl, today, week }: { goalMl: number; today: number; week: number }) {
  if (!(goalMl > 0)) return null
  const pct = Math.min(100, (today / goalMl) * 100)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-mut">{t('Water today')}</span>
        <b className="tabular-nums">{fmtLiters(today)} / {fmtLiters(goalMl)} {t('L')}</b>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-field"><div className="h-full rounded-full bg-water" style={{ width: `${pct}%` }} /></div>
      {week < goalMl * 7 * 0.7 && (
        <p className="rounded-[12px] bg-warn-soft px-3 py-2 text-sm font-bold text-warn-ink">
          {t('Low water this week: {got} L of {want} L', { got: fmtLiters(week), want: fmtLiters(goalMl * 7) })}
        </p>
      )}
    </div>
  )
}

// ownerId: the client's own account (activities belong to the person, 81); only while active or paused
function NutritionTargets({ clientId, ownerId, name }: { clientId: string; ownerId: string | null; name: string }) {
  const [kcal, setKcal] = useKept(`ClientDetail.NutritionTargets.kcal.${clientId}`, '2100')
  const [p, setP] = useKept(`ClientDetail.NutritionTargets.p.${clientId}`, '150')
  const [c, setC] = useKept(`ClientDetail.NutritionTargets.c.${clientId}`, '210')
  const [f, setF] = useKept(`ClientDetail.NutritionTargets.f.${clientId}`, '65')
  const [note, setNote] = useKept(`ClientDetail.NutritionTargets.note.${clientId}`, '')
  const [msg, setMsg] = useState('')
  const [editing, setEditing] = useState(false)
  // the saved numbers when Edit was pressed, so Cancel can put them back
  const [before, setBefore] = useState({ kcal: '', p: '', c: '', f: '', note: '', water: '' })
  const startEdit = () => { setBefore({ kcal, p, c, f, note, water }); setEatBackBefore(eatBack); setMsg(''); setEditing(true) }
  const cancelEdit = () => { setKcal(before.kcal); setP(before.p); setC(before.c); setF(before.f); setNote(before.note); setWater(before.water); setEatBack(eatBackBefore); setEditing(false) }
  // newest body weight, for "Fill from body weight" in the calculator
  const [weightKg, setWeightKg] = useKept<number | null>(`ClientDetail.NutritionTargets.weightKg.${clientId}`, null)
  // what the client logged today (their food log), to compare with the targets
  const [eaten, setEaten] = useKept<{ kcal: number; protein_g: number; carbs_g: number; fat_g: number; count: number }>(`ClientDetail.NutritionTargets.eaten.${clientId}`, { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, count: 0 })
  // water (67, switch 'water_reminders'): the daily goal in litres, today's water, and the last 7 full days
  const waterOn = useFeature('water_reminders')
  const [water, setWater] = useKept(`ClientDetail.NutritionTargets.water.${clientId}`, '')
  const [waterMl, setWaterMl] = useKept(`ClientDetail.NutritionTargets.waterMl.${clientId}`, { today: 0, week: 0 })
  // hobbies (81, switch 'activities'): eat back 0 / 50 / 100 % and today's activity calories
  const actOn = useFeature('activities')
  const [eatBack, setEatBack] = useKept(`ClientDetail.NutritionTargets.eatBack.${clientId}`, 0)
  const [actToday, setActToday] = useKept(`ClientDetail.NutritionTargets.actToday.${clientId}`, 0)
  const [eatBackBefore, setEatBackBefore] = useState(0)

  useEffect(() => {
    const run = async () => {
      if (!clientId) return
      const today = localDate()
      const [{ data }, { data: logs }, { data: w }, { data: wl }, { data: al }] = await Promise.all([
        supabase.from('nutrition_targets').select('*').eq('client_row_id', clientId).single(),
        supabase.from('food_logs').select('kcal,protein_g,carbs_g,fat_g').eq('client_row_id', clientId).eq('logged_on', today),
        supabase.from('measurements').select('weight_kg').eq('client_row_id', clientId).not('weight_kg', 'is', null).order('measured_on', { ascending: false }).order('created_at', { ascending: false }).limit(1),
        supabase.from('water_logs').select('ml,logged_on').eq('client_row_id', clientId).gte('logged_on', addDays(today, -7)),
        ownerId ? supabase.from('activity_logs').select('kcal').eq('owner_id', ownerId).eq('day', today) : Promise.resolve({ data: [] }),
      ])
      setActToday(((al as { kcal: number }[] | null) ?? []).reduce((n, r) => n + r.kcal, 0))
      const wrows = (wl as { ml: number; logged_on: string }[]) ?? []
      setWaterMl({
        today: wrows.filter((r) => r.logged_on === today).reduce((n, r) => n + r.ml, 0),
        week: wrows.filter((r) => r.logged_on < today).reduce((n, r) => n + r.ml, 0),
      })
      setWeightKg(Number(w?.[0]?.weight_kg) || null)
      const rows = (logs as { kcal: number; protein_g: number; carbs_g: number; fat_g: number }[]) ?? []
      setEaten({
        kcal: rows.reduce((n, r) => n + (r.kcal || 0), 0),
        protein_g: rows.reduce((n, r) => n + (r.protein_g || 0), 0),
        carbs_g: rows.reduce((n, r) => n + (r.carbs_g || 0), 0),
        fat_g: rows.reduce((n, r) => n + (r.fat_g || 0), 0),
        count: rows.length,
      })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (data) {
        setKcal(String((data as any).kcal))
        setP(String((data as any).protein_g))
        setC(String((data as any).carbs_g))
        setF(String((data as any).fat_g))
        setNote((data as any).coach_note ?? '')
        setWater((data as any).water_ml ? fmtLiters((data as any).water_ml) : '')
        setEatBack(Number((data as any).eat_back) || 0)
      }
    }
    run()
  }, [clientId, ownerId])

  const save = async () => {
    // water goal in litres (empty = no goal, no reminders); only while the update is on
    const wl = water.trim() === '' ? null : Number(water.replace(',', '.'))
    if (waterOn && wl != null && !(wl >= 0.25 && wl <= 8)) return setMsg(t('Type a goal between 0.25 and 8 litres.'))
    const { error } = await supabase.from('nutrition_targets').upsert(
      {
        client_row_id: clientId, kcal: parseInt(kcal) || 0, protein_g: parseInt(p) || 0, carbs_g: parseInt(c) || 0, fat_g: parseInt(f) || 0, coach_note: note || null,
        ...(waterOn ? { water_ml: wl == null ? null : Math.round(wl * 1000) } : {}),
        ...(actOn ? { eat_back: eatBack } : {}),
      },
      { onConflict: 'client_row_id' }
    )
    setMsg(error ? error.message : t('Targets saved.'))
    if (!error) setEditing(false)
  }


  return (
    <>
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center justify-between">
        <p className="big text-[19px]">{t('Nutrition targets')}</p>
        {!editing && (
          <button type="button" onClick={startEdit} className="px-1 font-extrabold text-pri-ink">{t('Edit')}</button>
        )}
      </div>
      {!editing ? (
        <>
          <p className="text-sm text-mut">{eaten.count > 0 ? t('Eaten today') : t('Nothing logged today yet')}</p>
          <IntakeSummary
            eaten={eaten}
            target={{ kcal: (parseInt(kcal) || 0) + (actOn ? eatBackKcal(actToday, eatBack) : 0), protein_g: parseInt(p) || 0, carbs_g: parseInt(c) || 0, fat_g: parseInt(f) || 0 }}
          />
          {actOn && eatBackKcal(actToday, eatBack) > 0 && <p className="text-[13px] tabular-nums text-mut">{t('Target {base} + {n} kcal from activities', { base: (parseInt(kcal) || 0).toLocaleString('en-US'), n: eatBackKcal(actToday, eatBack).toLocaleString('en-US') })}</p>}
          {note && <p className="rounded-[14px] bg-pri-soft px-3 py-2.5 text-sm"><b className="text-pri-ink">{t('Tip:')}</b> {note}</p>}
          {waterOn && water && <WaterToday goalMl={Math.round(Number(water.replace(',', '.')) * 1000)} today={waterMl.today} week={waterMl.week} />}
        </>
      ) : (
        <>
          <MacroFields
            idPrefix="nt"
            weightKg={weightKg}
            calc={{ key: `client.${clientId}`, name: name.trim().split(' ')[0] || undefined }}
            value={{ kcal, protein_g: p, carbs_g: c, fat_g: f }}
            onChange={(m) => { setKcal(m.kcal); setP(m.protein_g); setC(m.carbs_g); setF(m.fat_g) }}
          />
          <div>
            <label htmlFor="nt-note" className={label}>{t('Tip for your client')}</label>
            <input id="nt-note" className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('e.g. 30 g protein at breakfast')} />
          </div>
          {actOn && <EatBackPicker value={eatBack} onChange={setEatBack} coach />}
          {waterOn && (
            <div>
              <label htmlFor="nt-water" className={label}>{t('Water goal, litres a day (optional)')}</label>
              <input id="nt-water" className={input} inputMode="decimal" value={water} onChange={(e) => setWater(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 4))} placeholder={t('e.g. 2')} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={cancelEdit} className={btnSecondary}>{t('Cancel')}</button>
            <button type="button" onClick={save} className={`${btn} h-11`}>{t('Save')}</button>
          </div>
        </>
      )}
      {msg && <p className="text-sm font-semibold text-mut">{msg}</p>}
    </div>
    {ownerId && <ClientActivities ownerId={ownerId} eatBack={eatBack} />}
    </>
  )
}

// pick one of your programs (not archived) and a start date; the client sees it in Today from that date
function AssignProgram({ clientId, clientName, onDone, onCancel }: { clientId: string; clientName: string; onDone: () => void; onCancel: () => void }) {
  const [programs, setPrograms] = useState<{ id: string; name: string; archived?: boolean }[]>([])
  const [pick, setPick] = useState('')
  const [startDate, setStartDate] = useState(localDate())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    const run = async () => {
      const u = { user: await currentUser() }
      const { data } = await supabase.from('programs').select('*').eq('coach_id', u.user?.id ?? '').order('created_at', { ascending: false })
      setPrograms(((data as { id: string; name: string; archived?: boolean }[]) ?? []).filter((p) => !p.archived))
    }
    run()
  }, [])

  const assign = async () => {
    if (!pick) return setErr(t('Choose a program.'))
    setBusy(true)
    setErr('')
    const error = await assignProgram(clientId, pick, startDate)
    setBusy(false)
    if (error) return setErr(t('Could not assign:') + ' ' + error.message)
    onDone()
  }

  return (
    <div className={formBox}>
      <p className="big text-[20px]">{t('Assign a program to {name}', { name: clientName })}</p>
      {programs.length === 0 ? (
        <p className={hint}>
          No programs yet. <Link to="/coach/programs" className="font-extrabold text-pri-ink">{t('Build one in Programs')}</Link>.
        </p>
      ) : (
        <>
          <div>
            <label htmlFor="cd-prog" className={label}>{t('Program')}</label>
            <select id="cd-prog" className={input} value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">{t('Choose a program…')}</option>
              {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="cd-start" className={label}>{t('Start date')}</label>
            <input id="cd-start" type="date" className={input} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <p className={`mt-1.5 ${hint}`}>{t('From this day it replaces their current program in Today. Their history stays.')}</p>
          </div>
        </>
      )}
      {err && <p className={errorBox}>{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className={btnSecondary}>{t('Cancel')}</button>
        <button type="button" disabled={busy || programs.length === 0} onClick={assign} className={`${btn} h-11`}>
          {busy ? t('Assigning…') : t('Assign')}
        </button>
      </div>
    </div>
  )
}

// the "•••" menu: invite link, rename, pause/resume, end/restart, delete
function ClientMenu({
  id,
  name,
  status,
  joined,
  inviteToken,
  restart,
  onChange,
  onClose,
}: {
  id: string
  name: string
  status: string
  joined: boolean
  inviteToken: string
  restart: { asked: string | null; declined: string | null }
  onChange: (fields: { display_name?: string; status?: string }) => void
  onClose: () => void
}) {
  const nav = useNavigate()
  const [mode, setMode] = useState<'menu' | 'rename' | 'end' | 'delete'>('menu')
  const [newName, setNewName] = useState(name)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState('')
  const [showLink, setShowLink] = useState(false)

  // the same link works until someone joins with it; after that only for this client's own account
  const inviteLink = `${window.location.origin}/join/${inviteToken}`
  const copyLink = async () => {
    setErr('')
    const ok = await copyText(inviteLink)
    setCopied(ok ? t('Link copied. Send it to your client.') : t('Could not copy. Press and hold the link to copy it.'))
    setShowLink(!ok)
  }

  const update = async (fields: { display_name?: string; status?: string }) => {
    setBusy(true)
    setErr('')
    const { error } = await supabase.from('clients').update(fields).eq('id', id)
    setBusy(false)
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    onChange(fields)
    onClose()
  }

  const rename = () => {
    const n = newName.trim()
    if (n.length < 1) return setErr(t('Type a name.'))
    update({ display_name: n.slice(0, 80) })
  }

  // delete photo files first (the database rows go with the client), then the client and all their data
  const remove = async () => {
    setBusy(true)
    setErr('')
    const { data: photos } = await supabase.from('progress_photos').select('storage_path').eq('client_row_id', id)
    const paths = ((photos as { storage_path: string }[]) ?? []).map((p) => p.storage_path)
    if (paths.length > 0) await supabase.storage.from('progress-photos').remove(paths)
    const { error } = await supabase.from('clients').delete().eq('id', id)
    setBusy(false)
    if (error) return setErr(t('Could not delete:') + ' ' + error.message)
    nav('/coach')
  }

  // restarting an ended client: the invite link works again; a client who had joined is asked on their
  // Today screen (or opens the link). A joined client can be asked once every 30 days (56).
  const restartStatus = 'invited'
  const day = (iso: string) => fmtDate(new Date(iso), { day: 'numeric', month: 'short' })
  const nextAsk = joined && restart.asked ? new Date(Date.parse(restart.asked) + 30 * 86400000) : null
  const askLocked = nextAsk != null && nextAsk.getTime() > Date.now()

  // one row of the floating menu: icon, label, optional small line under it
  const item = (icon: string, text: string, onClick: () => void, sub?: string, danger = false, disabled = false) => (
    <button type="button" role="menuitem" disabled={disabled} onClick={onClick} className={`flex w-full items-start gap-3 rounded-[10px] px-3 py-3 text-left disabled:opacity-60 ${danger ? 'text-danger' : 'text-ink'}`}>
      <Icon name={icon} className={`mt-px h-[18px] w-[18px] flex-none ${danger ? '' : 'text-mut'}`} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-tight">{text}</span>
        {sub && <span className="mt-0.5 block text-xs leading-snug text-mut">{sub}</span>}
      </span>
    </button>
  )
  const back = () => { setErr(''); setMode('menu') }
  const sheetTitle = mode === 'rename' ? t('Rename') : mode === 'end' ? t('End coaching') : t('Delete client')

  if (mode === 'menu') return (
    <div className="fixed inset-0 z-30">
      <button type="button" aria-label={t('Close menu')} tabIndex={-1} onClick={onClose} className="absolute inset-0 cursor-default bg-hero/45" />
      <div className="relative mx-auto max-w-md">
        <div role="menu" aria-label={t('More options')} className="absolute right-4 top-[68px] flex w-[272px] flex-col rounded-[16px] bg-card p-1.5 shadow-[0_18px_40px_color-mix(in_srgb,var(--color-hero)_32%,transparent)]">
          {err && <p className={`m-1.5 ${errorBox}`}>{err}</p>}
          {copied && <p className={`m-1.5 ${infoBox}`}>{copied}</p>}
          {showLink && <p className="m-1.5 select-all break-all rounded-[12px] bg-field p-3 text-sm">{inviteLink}</p>}
          {status !== 'ended' && inviteToken && item('link', t('Copy invite link'), copyLink,
            joined && status === 'invited' ? t('Send it to restart: they open it to say yes.') : joined ? t('They already joined. The link only opens their own account.') : t('Send it again if they lost it.'))}
          {item('pen', t('Rename'), () => setMode('rename'))}
          {status === 'active' && item('pause', t('Pause coaching'), () => update({ status: 'paused' }), t('Holiday or injury. They can still train; no "Check in" nudges.'), false, busy)}
          {status === 'paused' && item('play', t('Resume coaching'), () => update({ status: 'active' }), undefined, false, busy)}
          {status === 'invited' && joined && (
            <p className="px-3 py-2 text-xs text-mut">{t('Waiting for {name} to answer on their Today screen (up to 7 days).', { name })}</p>
          )}
          {status !== 'ended'
            ? item('leave', t('End coaching'), () => setMode('end'))
            : item('play', t('Restart coaching'), () => update({ status: restartStatus }),
              askLocked && nextAsk
                ? (restart.declined ? t('They said no on {date}. ', { date: day(restart.declined) }) : '') + t('You can ask again from {date}.', { date: fmtDate(nextAsk, { day: 'numeric', month: 'short' }) })
                : joined ? t('They get a question on their Today screen. Once every 30 days.') : t('The invite link works again.'),
              false, busy || askLocked)}
          <div aria-hidden="true" className="mx-2 my-1 h-px bg-line" />
          {item('trash', t('Delete client'), () => setMode('delete'), undefined, true)}
        </div>
      </div>
    </div>
  )

  return (
    <BottomSheet title={sheetTitle} onClose={onClose}>
    <div className="flex flex-col gap-3">
      {err && <p className={errorBox}>{err}</p>}
      {mode === 'rename' && (
        <div className="flex flex-col gap-3">
          <div>
            <label htmlFor="cd-name" className={label}>{t('Client name')}</label>
            <input id="cd-name" className={input} value={newName} maxLength={80} onChange={(e) => setNewName(e.target.value)} />
            <p className={`mt-1.5 ${hint}`}>{t('Only you see this name.')}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={back} className={btnSecondary}>{t('Back')}</button>
            <button type="button" disabled={busy} onClick={rename} className={`${btn} h-11`}>{t('Save')}</button>
          </div>
        </div>
      )}

      {mode === 'end' && (
        <div className="flex flex-col gap-3">
          <p className="font-extrabold">{t('End coaching with {name}?', { name })}</p>
          <ul className={`flex list-disc flex-col gap-1 pl-5 ${hint}`}>
            <li>{t('You keep all their history.')}</li>
            <li>{t('They keep seeing their own history, but no workout videos.')}</li>
            <li>{t('They can join another coach. Their invite link stops working.')}</li>
            <li>{t('You can restart coaching later from this menu.')}</li>
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={back} className={btnSecondary}>{t('Back')}</button>
            <button type="button" disabled={busy} onClick={() => update({ status: 'ended' })} className={`${btn} h-11`}>{t('End coaching')}</button>
          </div>
        </div>
      )}

      {mode === 'delete' && (
        <div className="flex flex-col gap-3">
          <p className="font-extrabold text-danger">{t('Delete {name} for good?', { name })}</p>
          <p className={hint}>
            {t('This deletes all their workouts, weights, photos, food log, messages and sessions. It can\'t be undone. Their account stays, with no coach. To keep the history, use "End coaching" instead.')}
          </p>
          <div>
            <label htmlFor="cd-confirm" className={label}>{t('Type {name} to confirm', { name })}</label>
            <input id="cd-confirm" className={input} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={back} className={btnSecondary}>{t('Back')}</button>
            <button
              type="button"
              disabled={busy || typed.trim() !== name.trim()}
              onClick={remove}
              className="flex h-11 items-center justify-center rounded-[12px] bg-danger px-4 font-bold text-white disabled:opacity-40"
            >
              {busy ? t('Deleting…') : t('Delete')}
            </button>
          </div>
        </div>
      )}
    </div>
    </BottomSheet>
  )
}

export default function ClientDetail() {
  const { id } = useParams()
  const [name, setName] = useKept(`ClientDetail.ClientDetail.name.${id}`, '')
  const [status, setStatus] = useKept(`ClientDetail.ClientDetail.status.${id}`, '')
  const [joined, setJoined] = useKept(`ClientDetail.ClientDetail.joined.${id}`, false)
  // the client's account, for their own exercise notes (53_exercise_notes.sql)
  const [clientUid, setClientUid] = useKept<string | null>(`ClientDetail.ClientDetail.clientUid.${id}`, null)
  // when the coach last asked to restart, and when the client said no (56_restart_question.sql)
  const [restart, setRestart] = useKept<{ asked: string | null; declined: string | null }>(`ClientDetail.ClientDetail.restart.${id}`, { asked: null, declined: null })
  const [inviteToken, setInviteToken] = useKept(`ClientDetail.ClientDetail.inviteToken.${id}`, '')
  // body goal (39_body_goal.sql), set by the coach
  const [goal, setGoal] = useKept<{ goal: BodyGoal | null; kg: number | null }>(`ClientDetail.ClientDetail.goal.${id}`, { goal: null, kg: null })
  const [editGoal, setEditGoal] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const clientPhotos = useClientAvatars()
  const [weights, setWeights] = useKept<{ measured_on: string; weight_kg: number | null }[]>(`ClientDetail.ClientDetail.weights.${id}`, [])
  const [prog, setProg] = useKept<{ id: string; name: string } | null>(`ClientDetail.ClientDetail.prog.${id}`, null)
  const [last7, setLast7] = useState<{ performed_on: string; completed: boolean; partial?: boolean }[]>([])
  const [loaded, setLoaded] = useKept(`ClientDetail.ClientDetail.loaded.${id}`, false)
  const [nextProg, setNextProg] = useState<{ id: string; name: string; start: string } | null>(null)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [progErr, setProgErr] = useState('')
  const [showAssign, setShowAssign] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    // cleaned: an old restart question was just closed (never loops)
    const run = async (cleaned = false) => {
      if (!id) return
      const since = new Date()
      since.setDate(since.getDate() - 6)
      // all at the same time (it used to be 5 requests one after another; each takes ~0.4 s from Georgia)
      const [{ data: c }, { data: m }, { data: asgs }, { data: lg }] = await Promise.all([
        supabase.from('clients').select('display_name,status,client_id,invite_token,body_goal,goal_weight_kg,restart_asked_at,restart_declined_at').eq('id', id).single(),
        // newest first: by day, then by save time (two check-ins on one day), the same order as the client's Progress
        supabase.from('measurements').select('measured_on,weight_kg,created_at').eq('client_row_id', id).order('measured_on', { ascending: false }).order('created_at', { ascending: false }).limit(20),
        // with the program names, so no second request is needed
        supabase.from('assignments').select('id,program_id,start_date,ended_on,programs(name)').eq('client_row_id', id).order('start_date', { ascending: false }).order('id', { ascending: false }).limit(10),
        // last 7 days of workouts from all of this client's programs
        supabase.from('workout_logs').select('*, assignments!inner(client_row_id)').eq('assignments.client_row_id', id).gte('performed_on', localDate(since)).order('performed_on', { ascending: false }),
      ])
      // a restart question with no answer for 7 days closes (56_restart_question.sql); only when there is one
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cr = c as any
      if (!cleaned && cr && cr.status === 'invited' && cr.client_id && cr.restart_asked_at && Date.now() - Date.parse(cr.restart_asked_at) >= 7 * 86400000) {
        await supabase.rpc('close_old_restarts')
        return run(true)
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (c) { setName((c as any).display_name); setStatus((c as any).status); setJoined(!!(c as any).client_id); setClientUid((c as any).client_id ?? null); setInviteToken((c as any).invite_token ?? ''); setRestart({ asked: (c as any).restart_asked_at ?? null, declined: (c as any).restart_declined_at ?? null }); setGoal({ goal: (c as any).body_goal ?? null, kg: (c as any).goal_weight_kg ?? null }) }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setWeights(((m as any[]) ?? []))
      // current program = newest one that has started; a future one shows as "next"
      const all = (asgs as unknown as (Asg & { programs: { name: string } | null })[]) ?? []
      const today = localDate()
      const current = all.find((x) => isCurrent(x, today))
      const upcoming = all.filter((x) => x.start_date > today && !x.ended_on).sort((x, y) => x.start_date.localeCompare(y.start_date))[0]
      setProg(current ? { id: current.id, name: current.programs?.name ?? t('Program') } : null)
      setNextProg(upcoming ? { id: upcoming.id, name: upcoming.programs?.name ?? t('Program'), start: upcoming.start_date } : null)
      setConfirmEnd(false)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setLast7(((lg as any[]) ?? []).filter((l) => !l.missed))
      setLoaded(true)
    }
    run()
  }, [id, reload])

  // unassign the current program, or cancel a planned one
  const endProgram = async (run: () => Promise<unknown>) => {
    setProgErr('')
    const error = await run()
    if (error) return setProgErr(t('Could not change the program. Check net and tap again.'))
    setReload((n) => n + 1)
  }

  const withWeight = weights.filter((w) => w.weight_kg != null)
  const lw = withWeight[0]?.weight_kg
  const firstW = withWeight[withWeight.length - 1]?.weight_kg
  const change = lw != null && firstW != null && withWeight.length > 1 ? Number(lw) - Number(firstW) : null
  const points = withWeight.slice().reverse().map((w) => ({ t: parseLocalDate(w.measured_on).getTime(), kg: Number(w.weight_kg) }))

  // last 7 days, oldest first
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    const ymd = localDate(d)
    const day = last7.filter((l) => l.completed && l.performed_on === ymd)
    // partial = finished with sets skipped, or closed unfinished when the window ran out
    return { ymd, label: fmtDate(d, { weekday: 'short' }), done: day.length > 0, partial: day.length > 0 && day.every((l) => l.partial) }
  })
  const doneCount = days.filter((d) => d.done).length
  const lastDone = last7.find((l) => l.completed)?.performed_on
  const lastText = !lastDone ? null : lastDone === localDate() ? t('Today') : fmtDate(parseLocalDate(lastDone), { month: 'short', day: 'numeric' })

  // the page in three tabs (Giorgi, 2026-11-16): training · food · body; remembered between visits
  const [tab, setTab] = useKept<'train' | 'food' | 'body'>('ClientDetail.tab', 'train')

  if (!loaded && !name) return <Loading />

  const statusTag =
    status === 'active' ? <span className="rounded-[8px] bg-ok/20 px-2.5 py-1 text-xs font-bold text-ok-soft">{t('Active')}</span>
      : status === 'paused' ? <span className="rounded-[8px] bg-warn-soft px-2.5 py-1 text-xs font-bold text-warn-ink">{t('Paused')}</span>
      : status ? <span className="rounded-[8px] bg-white/12 px-2.5 py-1 text-xs font-bold text-white">{status === 'invited' ? t('Invited') : status === 'ended' ? t('Ended') : status}</span>
      : null

  return (
    <Screen
      top={
        <>
          <TopBack
            to="/coach"
            right={
              <button
                type="button"
                aria-label={menuOpen ? t('Close menu') : t('More options')}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(!menuOpen)}
                className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-white/10 text-white"
              >
                <Icon name={menuOpen ? 'x' : 'dots'} className="h-5 w-5" />
              </button>
            }
          />
          <div className="mt-4 flex items-center gap-3.5">
            <Avatar name={name || t('Client')} size={64} src={avatarUrl(id ? clientPhotos[id] : null)} />
            <div className="min-w-0">
              <h1 className="big truncate text-[30px]">{name || 'Client'}</h1>
              <div className="mt-2">{statusTag}</div>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/12 pt-4">
            <div>
              <p className="big text-[22px]">{doneCount}<span className="text-[15px] font-medium text-hero-mut"> / 7</span></p>
              <p className="mt-1.5 text-[13px] text-hero-mut">{t('Days trained')}</p>
            </div>
            <div>
              {/* nothing logged yet: a short light sentence, not a big dash that looks like an error */}
              {lw != null ? (
                <p className="big text-[22px]">{lw}<span className="text-[15px] font-medium text-hero-mut"> {t('kg')}</span></p>
              ) : (
                <p className="flex min-h-[22px] items-end text-[14px] font-semibold leading-tight text-hero-mut">{t('Not logged yet')}</p>
              )}
              <p className={`mt-1.5 text-[13px] font-semibold ${changeTone(goal.goal, 'weight', change) === 'ok' ? 'text-ok' : changeTone(goal.goal, 'weight', change) === 'warn' ? 'text-warn-soft' : 'text-hero-mut'}`}>
                {change == null ? t('Weight') : `${change > 0 ? '+' : ''}${change.toFixed(1)} ${t('kg')}`}
              </p>
            </div>
            <div>
              {lastText ? <p className="big text-[22px]">{lastText}</p> : <p className="flex min-h-[22px] items-end text-[14px] font-semibold leading-tight text-hero-mut">{t('No workout yet')}</p>}
              <p className="mt-1.5 text-[13px] text-hero-mut">{t('Last workout')}</p>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <Link to={`/coach/inbox?c=${id}`} className="flex h-12 items-center justify-center gap-2 rounded-[12px] bg-white/12 text-[15px] font-semibold text-white">
              <Icon name="message" className="h-[18px] w-[18px]" />{t('Message')}
            </Link>
            <button type="button" onClick={() => setShowAssign(!showAssign)} disabled={status === 'ended'} aria-expanded={showAssign} className="flex h-12 items-center justify-center rounded-[12px] bg-pri text-[15px] font-bold text-on-pri disabled:bg-field disabled:text-mut">
              {t('Assign program')}
            </button>
          </div>
          <div className="mt-5">
            <TopTabs
              label={t('Client page')}
              value={tab}
              onChange={setTab}
              items={[{ value: 'train', label: t('Workout') }, { value: 'food', label: t('Nutrition') }, { value: 'body', label: t('Progress') }]}
            />
          </div>
        </>
      }
    >
      {menuOpen && id && (
        <ClientMenu
          id={id}
          name={name}
          status={status}
          joined={joined}
          inviteToken={inviteToken}
          restart={restart}
          onChange={(f) => {
            if (f.display_name) setName(f.display_name)
            if (f.status) setStatus(f.status)
            if (f.status === 'invited' && joined) setRestart({ asked: new Date().toISOString(), declined: null })
          }}
          onClose={() => setMenuOpen(false)}
        />
      )}
      {showAssign && id && (
        <AssignProgram
          clientId={id}
          clientName={name}
          onDone={() => {
            setShowAssign(false)
            setReload((n) => n + 1)
          }}
          onCancel={() => setShowAssign(false)}
        />
      )}
      {/* the tabs stay mounted (only hidden), so nothing reloads when you switch */}
      <div className={tab === 'train' ? 'flex flex-col gap-3' : 'hidden'}>
      <div className={`${card} flex flex-col gap-2`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm text-mut">{t('Program')}</p>
            <p className="truncate font-extrabold">{prog?.name ?? t('No program yet')}</p>
            <p className="text-xs text-mut">{prog ? t('Runs until you assign a new one or unassign it.') : ''}</p>
          </div>
          {prog && !confirmEnd && (
            <button type="button" onClick={() => setConfirmEnd(true)} className={`${btnSmall} flex-none`}>{t('Unassign')}</button>
          )}
        </div>
        {prog && confirmEnd && (
          <div className="flex flex-col gap-2 rounded-[14px] bg-field p-3">
            <p className="text-sm font-bold">{t('Unassign {name}? The client sees no program until you assign one. Their workout history stays.', { name: prog.name })}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setConfirmEnd(false)} className={btnSecondary}>{t('Cancel')}</button>
              <button type="button" onClick={() => endProgram(() => unassignProgram(prog.id))} className={`${btn} h-11`}>{t('Unassign')}</button>
            </div>
          </div>
        )}
        {nextProg && (
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 text-sm text-mut">
              {t('Next: {name} from {date}', { name: nextProg.name, date: fmtDate(parseLocalDate(nextProg.start), { month: 'short', day: 'numeric' }) })}
            </p>
            <button type="button" onClick={() => endProgram(() => cancelPlanned(nextProg.id))} className="h-10 flex-none text-sm font-bold text-pri-ink">{t('Cancel')}</button>
          </div>
        )}
        {progErr && <p className={errorBox}>{progErr}</p>}
      </div>
      {id && <ClientToday clientId={id} onChange={() => setReload((n) => n + 1)} />}
      {id && <ClientGoals clientId={id} />}
      {clientUid && <ExerciseNotes ownerId={clientUid} />}
      {clientUid && (status === 'active' || status === 'paused') && <ClientHabits ownerId={clientUid} name={name} />}
      {id && <ClientPlates clientId={id} name={name} />}
      {id && <LastWorkout clientId={id} reload={reload} />}
      {id && <ClientExercises clientId={id} reload={reload} />}
      <div className={card}>
        <p className="big text-[19px]">{t('Last 7 days')}</p>
        <div className="mt-3 grid grid-cols-7 gap-1.5 text-center text-xs text-mut">
          {days.map((d) => (
            <div key={d.ymd}>
              <div className={`h-8 rounded-[10px] ${d.partial ? 'border-2 border-pri bg-pri-soft' : d.done ? 'bg-pri' : 'bg-field'}`} />
              <p className="mt-1">{d.label}</p>
            </div>
          ))}
        </div>
        {days.some((d) => d.partial) && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-mut">
            <span className="inline-block h-3 w-3 rounded-[4px] border-2 border-pri bg-pri-soft" /> {t('Not fully done (sets skipped)')}
          </p>
        )}
      </div>
      </div>
      <div className={tab === 'food' ? 'flex flex-col gap-3' : 'hidden'}>
      <NutritionTargets clientId={id ?? ''} name={name} ownerId={clientUid && (status === 'active' || status === 'paused') ? clientUid : null} />
      {id && <NutritionHistory clientId={id} showLate />}
      </div>
      <div className={tab === 'body' ? 'flex flex-col gap-3' : 'hidden'}>
      <div className={`${card} flex flex-col gap-2`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="big text-[19px]">{t('Body weight')}</p>
            <p className="text-sm text-mut">
              {goal.goal ? `${t('Goal:')} ${t(goalLabel(goal.goal) ?? '')}${goal.kg ? ` · ${t('target {kg} kg', { kg: Number(goal.kg) })}` : ''}` : t('No goal set yet.')}
            </p>
          </div>
          {!editGoal && (
            <button type="button" onClick={() => setEditGoal(true)} className={`${btnSmall} flex-none`}>{goal.goal ? t('Change goal') : t('Set goal')}</button>
          )}
        </div>
        {editGoal && id && (
          <GoalEditor
            clientId={id}
            value={goal}
            onDone={(g) => {
              if (g) setGoal(g)
              setEditGoal(false)
            }}
          />
        )}
        <WeightChart points={points} goalKg={goal.kg} />
      </div>
      {id && <ClientMeasurements clientId={id} goal={goal.goal} />}
      </div>
    </Screen>
  )
}
