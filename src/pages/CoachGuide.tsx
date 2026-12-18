import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useKept } from '../lib/kept'
import { currentUser, supabase } from '../lib/supabase'
import { useFeature } from '../lib/features'
import { t } from '../lib/i18n'

// First-time guide for new coaches (68_coach_guide.sql, switch 'coach_guide'): "Get started" on the
// Clients screen with 4 steps that tick themselves from the coach's own data. × closes it for good (any
// phone); after the last step it says "You're all set" once and closes itself.
type ClientRow = { id: string; display_name: string; status: string; invite_token: string }
type Done = { program: boolean; assigned: boolean }

export default function CoachGuide({ rows, onAddClient, onCopy }: { rows: ClientRow[]; onAddClient: () => void; onCopy: (r: ClientRow) => void }) {
  const on = useFeature('coach_guide')
  // null = still loading; true = closed (or an older coach, closed by SQL 68)
  const [closed, setClosed] = useKept<boolean | null>('CoachGuide.closed', null)
  const [done, setDone] = useKept<Done>('CoachGuide.done', { program: false, assigned: false })
  const [uid, setUid] = useState('')

  useEffect(() => {
    if (!on) return
    const run = async () => {
      const id = (await currentUser())?.id ?? ''
      setUid(id)
      // the access rules already limit these to my own programs and my own clients
      const [{ data: me }, { count: exCount }, { count: asgCount }] = await Promise.all([
        supabase.from('profiles').select('guide_closed_at').eq('id', id).maybeSingle(),
        supabase.from('program_exercises').select('id', { count: 'exact', head: true }),
        supabase.from('assignments').select('id', { count: 'exact', head: true }),
      ])
      setDone({ program: (exCount ?? 0) > 0, assigned: (asgCount ?? 0) > 0 })
      // before SQL 68 runs there is no column: treat it as closed so nothing shows
      setClosed(!me || !!(me as { guide_closed_at: string | null }).guide_closed_at)
    }
    run()
    // rows change when a client is added or joins
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, rows])

  const steps = [
    rows.length > 0,
    done.program,
    done.assigned,
    rows.some((r) => r.status === 'active' || r.status === 'paused'),
  ]
  const n = steps.filter(Boolean).length
  const allDone = n === steps.length

  const close = async () => {
    setClosed(true)
    if (uid) await supabase.from('profiles').update({ guide_closed_at: new Date().toISOString() }).eq('id', uid)
  }

  // all done: "You're all set" shows this time and is saved as closed for next time
  useEffect(() => {
    if (on && closed === false && allDone && uid) supabase.from('profiles').update({ guide_closed_at: new Date().toISOString() }).eq('id', uid)
  }, [on, closed, allDone, uid])

  if (!on || closed !== false) return null

  const first = rows.find((r) => r.status === 'invited') ?? rows[0]
  const invited = rows.find((r) => r.status === 'invited')
  const list = [
    { title: t('Add your first client'), hint: t('Tap "Add client" and type their name. You get an invite link.'), action: <button type="button" onClick={onAddClient} className={goBtn}>{t('Add client')}</button> },
    { title: t('Make your first program'), hint: t('Programs → New program → add days and exercises.'), action: <Link to="/coach/programs" className={goBtn}>{t('Open Programs')}</Link> },
    { title: t('Assign it to your client'), hint: t('Open the client → Assign program → pick a start date.'), action: first && <Link to={`/coach/clients/${first.id}`} className={goBtn}>{t('Open {name}', { name: first.display_name })}</Link> },
    { title: t('Send the invite link'), hint: t('Copy the link and send it on WhatsApp or Instagram. This ticks when your client joins.'), action: invited && <button type="button" onClick={() => onCopy(invited)} className={goBtn}>{t('Copy link')}</button> },
  ]
  const next = steps.findIndex((x) => !x)

  return (
    <section aria-labelledby="guide-title" className="flex flex-col gap-2.5 rounded-[18px] bg-card p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p id="guide-title" className="big text-[19px]">{t('Get started')}</p>
          <p className="text-[13px] text-mut">{t('{n} of 4 done', { n })}</p>
        </div>
        <button type="button" onClick={close} aria-label={t('Hide the guide')} className="flex h-9 min-h-0 w-9 flex-none items-center justify-center rounded-full text-xl text-mut">×</button>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-field" aria-hidden="true">
        <div className={`h-full rounded-full transition-[width] duration-500 ${allDone ? 'bg-ok' : 'bg-pri'}`} style={{ width: `${(n / 4) * 100}%` }} />
      </div>
      {allDone ? (
        <p className="rounded-[14px] bg-ok-soft px-3 py-2.5 text-sm text-ok-ink">
          <b className="block text-base">{t("You're all set 🎉")}</b>
          {t('Your client has a program and is in the app. This guide goes away by itself.')}
        </p>
      ) : (
        <ol className="flex flex-col">
          {list.map((s, i) => {
            const isDone = steps[i], isNext = i === next
            return (
              <li key={i} className="flex items-start gap-3 border-t border-line py-2.5 first:border-t-0">
                <span aria-hidden="true" className={`mt-px flex h-7 w-7 flex-none items-center justify-center rounded-full border-2 text-[13px] font-extrabold ${isDone ? 'border-ok bg-ok text-white' : isNext ? 'border-pri text-pri-ink' : 'border-line2 text-mut'}`}>
                  {isDone ? '✓' : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`font-bold ${isDone ? 'text-mut line-through decoration-line2' : ''}`}>
                    <span className="sr-only">{isDone ? t('Done:') : ''} </span>{s.title}
                  </p>
                  {isNext && (
                    <>
                      <p className="mt-0.5 text-[13px] leading-snug text-mut">{s.hint}</p>
                      {s.action && <div className="mt-2">{s.action}</div>}
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

const goBtn = 'inline-flex h-10 items-center rounded-[12px] bg-hero px-3.5 text-sm font-extrabold text-white'
