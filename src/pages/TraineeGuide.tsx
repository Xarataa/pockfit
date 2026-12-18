import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useKept } from '../lib/kept'
import { currentUser, supabase } from '../lib/supabase'
import { useFeature } from '../lib/features'
import { getMyClientRow } from '../lib/coach'
import { t } from '../lib/i18n'

// "Start here" for a new trainee on their own (Giorgi, 2026-12-12): most new solo trainees logged nothing
// and never came back, because Home showed empty cards and no first step. Same look as the coaches'
// CoachGuide: 3 steps that tick themselves from the trainee's own data (a program from the shop, one
// meal, one weight). Shown on Home and Today for the first 7 days of the account; × closes it for good
// (profiles.guide_closed_at, the same column the coaches' guide uses); when all are done it says so once.
type Done = { program: boolean; meal: boolean; weight: boolean }
const DAYS = 7

export default function TraineeGuide() {
  const shopOn = useFeature('program_shop')
  // null = still loading; true = closed, too old or not on their own
  const [closed, setClosed] = useKept<boolean | null>('TraineeGuide.closed', null)
  const [done, setDone] = useKept<Done>('TraineeGuide.done', { program: false, meal: false, weight: false })
  const [uid, setUid] = useState('')

  useEffect(() => {
    const run = async () => {
      const id = (await currentUser())?.id ?? ''
      if (!id) return
      setUid(id)
      const [{ data: me }, row, { data: shop }] = await Promise.all([
        supabase.from('profiles').select('created_at, guide_closed_at').eq('id', id).maybeSingle(),
        getMyClientRow(),
        supabase.rpc('my_shop_program'),
      ])
      const p = me as { created_at: string; guide_closed_at: string | null } | null
      const young = !!p && Date.now() - new Date(p.created_at).getTime() < DAYS * 86_400_000
      if (!p || p.guide_closed_at || !young || row?.status !== 'solo') return setClosed(true)
      // the access rules already limit these to my own rows
      const [{ count: meals }, { count: weights }] = await Promise.all([
        supabase.from('food_logs').select('id', { count: 'exact', head: true }).eq('client_row_id', row.id),
        supabase.from('measurements').select('id', { count: 'exact', head: true }).eq('client_row_id', row.id).not('weight_kg', 'is', null),
      ])
      const shopRow = Array.isArray(shop) ? shop[0] : shop
      setDone({ program: !!shopRow, meal: (meals ?? 0) > 0, weight: (weights ?? 0) > 0 })
      setClosed(false)
    }
    run()
  }, [setClosed, setDone])

  const list = [
    ...(shopOn ? [{ ok: done.program, title: t('Pick a free program'), hint: t('Ready plans from PockFit with videos. You get your workout for every day.'), to: '/client/programs', go: t('See the programs') }] : []),
    { ok: done.meal, title: t('Log your first meal'), hint: t('Search a food or scan a barcode. Georgian dishes are in the list too.'), to: '/client/nutrition', go: t('Open Nutrition') },
    { ok: done.weight, title: t('Add your weight'), hint: t('Your starting point, so you can see your progress later.'), to: '/client/progress', go: t('Open Progress') },
  ]
  const n = list.filter((s) => s.ok).length
  const allDone = n === list.length

  const close = async () => {
    setClosed(true)
    if (uid) await supabase.from('profiles').update({ guide_closed_at: new Date().toISOString() }).eq('id', uid)
  }

  // all done: the "well done" line shows this time and the guide is saved as closed for next time
  useEffect(() => {
    if (closed === false && allDone && uid) supabase.from('profiles').update({ guide_closed_at: new Date().toISOString() }).eq('id', uid)
  }, [closed, allDone, uid])

  if (closed !== false) return null
  const next = list.findIndex((s) => !s.ok)

  return (
    <section aria-labelledby="tguide-title" className="flex flex-col gap-2.5 rounded-[18px] bg-card p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p id="tguide-title" className="big text-[19px]">{t('Start here')}</p>
          <p className="text-[13px] text-mut">{t('{n} of {all} done', { n, all: list.length })}</p>
        </div>
        <button type="button" onClick={close} aria-label={t('Hide the guide')} className="flex h-9 min-h-0 w-9 flex-none items-center justify-center rounded-full text-xl text-mut">×</button>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-field" aria-hidden="true">
        <div className={`h-full rounded-full transition-[width] duration-500 ${allDone ? 'bg-ok' : 'bg-pri'}`} style={{ width: `${(n / list.length) * 100}%` }} />
      </div>
      {allDone ? (
        <p className="rounded-[14px] bg-ok-soft px-3 py-2.5 text-sm text-ok-ink">
          <b className="block text-base">{t('Well done, you are set up 🎉')}</b>
          {t('Come back tomorrow for your next workout. This card goes away by itself.')}
        </p>
      ) : (
        <ol className="flex flex-col">
          {list.map((s, i) => {
            const isNext = i === next
            return (
              <li key={s.to} className="flex items-start gap-3 border-t border-line py-2.5 first:border-t-0">
                <span aria-hidden="true" className={`mt-px flex h-7 w-7 flex-none items-center justify-center rounded-full border-2 text-[13px] font-extrabold ${s.ok ? 'border-ok bg-ok text-white' : isNext ? 'border-pri text-pri-ink' : 'border-line2 text-mut'}`}>
                  {s.ok ? '✓' : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className={`font-bold ${s.ok ? 'text-mut line-through decoration-line2' : ''}`}>
                    <span className="sr-only">{s.ok ? t('Done:') : ''} </span>{s.title}
                  </p>
                  {isNext && (
                    <>
                      <p className="mt-0.5 text-[13px] leading-snug text-mut">{s.hint}</p>
                      <div className="mt-2"><Link to={s.to} className={goBtn}>{s.go}</Link></div>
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
