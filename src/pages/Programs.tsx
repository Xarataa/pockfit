import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { Link } from 'react-router-dom'
import { currentUser, supabase } from '../lib/supabase'
import { notEnded } from '../lib/program'
import { btn, btnSmall, card, formBox, input, label } from '../styles'
import { Icon, LibraryTabs, RoundButton, Screen, TopTitle } from '../ui'
import { t } from '../lib/i18n'

type P = { id: string; name: string; created_at: string; archived?: boolean }

export default function Programs() {
  const [rows, setRows] = useKept<P[]>('Programs.rows', [])
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  // ?new=1 (Home → Quick actions) opens the form right away
  const [showNew, setShowNew] = useState(() => new URLSearchParams(window.location.search).has('new'))
  const [menu, setMenu] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [stats, setStats] = useKept<{ days: Record<string, number>; clients: Record<string, number> }>('Programs.stats', { days: {}, clients: {} })

  const load = async () => {
    const u = { user: await currentUser() }
    const uid = u.user?.id
    if (!uid) return
    // programs, their days and their current clients at the same time (~0.4 s per request from Georgia;
    // it used to be 3 one after another): days and assignments come with their program's coach
    const [{ data }, { data: dRows }, { data: aRows }] = await Promise.all([
      supabase.from('programs').select('*').eq('coach_id', uid).order('created_at', { ascending: false }),
      supabase.from('program_days').select('program_id, programs!inner(coach_id)').eq('programs.coach_id', uid),
      supabase.from('assignments').select('program_id,client_row_id, programs!inner(coach_id)').eq('programs.coach_id', uid).or(notEnded()),
    ])
    if (data) setRows(data as P[])
    // days and clients per program, for the subtitle
    const days: Record<string, number> = {}
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const r of ((dRows as any[]) ?? [])) days[r.program_id] = (days[r.program_id] ?? 0) + 1
    const seen: Record<string, Set<string>> = {}
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const r of ((aRows as any[]) ?? [])) (seen[r.program_id] ??= new Set()).add(r.client_row_id)
    const clients: Record<string, number> = {}
    for (const k of Object.keys(seen)) clients[k] = seen[k].size
    setStats({ days, clients })
  }
  useEffect(() => {
    load()
  }, [])

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) return setMsg(t('Type a program name.'))
    const u = { user: await currentUser() }
    const uid = u.user?.id
    if (!uid) return
    const { error } = await supabase.from('programs').insert({ coach_id: uid, name: name.trim(), is_template: true })
    if (error) return setMsg(error.message)
    setName('')
    setShowNew(false)
    load()
  }

  const duplicate = async (id: string) => {
    setMsg(t('Copying…'))
    // load program + days + exercises, then re-insert
    const { data: prog } = await supabase.from('programs').select('*').eq('id', id).single()
    if (!prog) return setMsg(t('Copy failed. Check net and try again.'))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const u = { user: await currentUser() }
    const uid = (u as any).user?.id
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: newProg, error } = await supabase.from('programs').insert({ coach_id: uid, name: (prog as any).name + ' copy', is_template: true, weekly: !!(prog as any).weekly,
      // 122: the program rule (loop/stop, weight increase) is copied too
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      after_last: (prog as any).after_last ?? 'loop', add_kg: (prog as any).add_kg ?? 0, add_every: (prog as any).add_every ?? 2 }).select().single()
    if (error || !newProg) return setMsg(error?.message ?? t('Copy failed'))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const newId = (newProg as any).id
    const { data: days } = await supabase.from('program_days').select('*').eq('program_id', id).order('day_number')
    let failed = 0 // days or exercise lists that did not copy
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    for (const d of ((days as any[]) ?? [])) {
      const { data: nd } = await supabase.from('program_days').insert({ program_id: newId, day_number: d.day_number, name: d.name, week: d.week ?? null, rest: !!d.rest }).select().single()
      if (!nd) {
        failed++
        continue
      }
      const { data: exs } = await supabase.from('program_exercises').select('*').eq('day_id', d.id).eq('hidden', false).order('position')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rows = ((exs as any[]) ?? []).map((ex) => ({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        day_id: (nd as any).id,
        exercise_id: ex.exercise_id,
        position: ex.position,
        sets: ex.sets,
        reps: ex.reps,
        notes: ex.notes,
        // 121: time/distance, supersets and drop sets stay in the copy
        measure: ex.measure ?? 'reps',
        link_next: !!ex.link_next,
        drops: ex.drops ?? 0,
      }))
      // one insert per day instead of one per exercise
      if (rows.length > 0) {
        const { error: exErr } = await supabase.from('program_exercises').insert(rows)
        if (exErr) failed++
      }
    }
    setMsg(failed === 0
      ? t('Copied. Good.')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      : t('Copy is missing some days or exercises. Open "{name} copy" and check it, or try Duplicate again.', { name: (prog as any).name }))
    load()
  }

  // only a program nobody was ever assigned can be deleted; an assigned one holds workout history
  const remove = async (p: P) => {
    setConfirmDel(null)
    setMenu(null)
    const { error } = await supabase.from('programs').delete().eq('id', p.id)
    if (error) return setMsg(t("Could not delete \"{name}\". It holds clients' workout history, so archive it instead.", { name: p.name }))
    setMsg(t('Deleted "{name}".', { name: p.name }))
    load()
  }

  const setArchived = async (p: P, archived: boolean) => {
    setMenu(null)
    const { error } = await supabase.from('programs').update({ archived }).eq('id', p.id)
    if (error) return setMsg(t('Could not save:') + ' ' + error.message)
    setMsg(archived ? t('Archived "{name}". Clients on it keep their workouts and history.', { name: p.name }) : t('"{name}" is back in your list.', { name: p.name }))
    load()
  }

  // the archived view closes by itself once nothing is archived
  const viewArchived = showArchived && rows.some((r) => r.archived)

  const subtitle = (id: string) => {
    const d = stats.days[id] ?? 0
    const c = stats.clients[id] ?? 0
    return `${d === 1 ? t('1 day') : t('{n} days', { n: d })} · ${c === 0 ? t('not assigned') : c === 1 ? t('1 client') : t('{n} clients', { n: c })}`
  }

  return (
    <Screen
      top={
        <>
          <TopTitle right={<RoundButton label={t('New program')} onClick={() => setShowNew(!showNew)} icon={showNew ? 'x' : 'plus'} />}>{t('Programs')}</TopTitle>
          <div className="mt-5"><LibraryTabs active="programs" /></div>
        </>
      }
    >
      {showNew && (
        <form onSubmit={create} className={formBox}>
          <div>
            <label htmlFor="new-program" className={label}>{t('Program name')}</label>
            <input id="new-program" className={input} placeholder={t('e.g. Beginner strength')} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <button className={btn}>{t('Create program')}</button>
        </form>
      )}
      {msg && <p className="text-sm font-semibold text-mut">{msg}</p>}
      <div className="flex flex-col gap-2.5">
        {rows.filter((r) => !!r.archived === viewArchived).map((r) => (
          <div key={r.id} className={card}>
            <div className="flex items-center gap-3">
              <Link to={`/coach/programs/${r.id}`} className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-extrabold">{r.name}</span>
                <span className="block text-sm text-mut">{subtitle(r.id)}</span>
              </Link>
              <button
                type="button"
                aria-label={t('Options for {name}', { name: r.name })}
                aria-expanded={menu === r.id}
                onClick={() => setMenu(menu === r.id ? null : r.id)}
                className="flex h-11 w-11 items-center justify-center rounded-full text-mut"
              >
                <Icon name="dots" />
              </button>
            </div>
            {menu === r.id && confirmDel !== r.id && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                <button type="button" onClick={() => { setMenu(null); duplicate(r.id) }} className={btnSmall}>{t('Duplicate')}</button>
                <Link to={`/coach/programs/${r.id}`} className={btnSmall}>{t('Open')}</Link>
                <button type="button" onClick={() => setArchived(r, !r.archived)} className={btnSmall}>{r.archived ? t('Unarchive') : t('Archive')}</button>
                {(stats.clients[r.id] ?? 0) === 0 && (
                  <button type="button" onClick={() => setConfirmDel(r.id)} className={`${btnSmall} text-danger`}>{t('Delete')}</button>
                )}
              </div>
            )}
            {confirmDel === r.id && (
              <div className="mt-3 flex flex-col gap-2 border-t border-line pt-3">
                <p className="text-sm font-semibold">{t('Delete "{name}" and all its days? This can\'t be undone.', { name: r.name })}</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setConfirmDel(null)} className={btnSmall}>{t('Cancel')}</button>
                  <button type="button" onClick={() => remove(r)} className={`${btnSmall} bg-danger text-white`}>{t('Delete')}</button>
                </div>
              </div>
            )}
          </div>
        ))}
        {rows.some((r) => r.archived) && (
          <button type="button" onClick={() => { setShowArchived(!viewArchived); setMenu(null) }} className="h-11 text-sm font-extrabold text-pri-ink">
            {viewArchived ? t('Back to my programs') : t('Show archived ({n})', { n: rows.filter((r) => r.archived).length })}
          </button>
        )}
        {viewArchived && <p className="text-center text-sm text-mut">{t('Archived programs are hidden from your list. Clients on them keep training.')}</p>}
        {rows.length === 0 && !showNew && (
          // empty: the button is right here, not only the + at the top (Giorgi, 2026-11-16)
          <div className={`${card} flex flex-col items-center gap-2 py-6 text-center`}>
            <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-pri-soft text-pri-ink"><Icon name="clipboard" className="h-6 w-6" /></span>
            <p className="font-extrabold">{t('No programs yet')}</p>
            <p className="text-sm text-mut">{t('Build it once and give it to many clients.')}</p>
            <button type="button" onClick={() => { setShowNew(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className={`${btn} mt-2`}>
              + {t('Create your first program')}
            </button>
          </div>
        )}
      </div>
    </Screen>
  )
}
