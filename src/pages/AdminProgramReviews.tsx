import { useEffect, useState } from 'react'
import { t } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { card, errorBox, hint, pillOff, pillOn } from '../styles'
import { Chip } from '../ui'
import { Plate, PlateRow } from './AppRating'

// Admin → Programs: program ratings (135, mock-up marketing/mockups/shop-rating-my-programs.png screen 6).
// Comments wait here until the admin taps Show (on the program page with the first name) or Hide. The admin never
// edits a comment; a changed comment comes back here. Plates count in the average at once.
type Review = { buyer_id: string; shop_id: string; title: string; name: string; stars: number; comment: string; approved?: boolean }
type Data = { waiting: Review[]; shown: Review[]; programs: { title: string; avg: number; count: number }[] }

export default function AdminProgramReviews() {
  const [d, setD] = useState<Data | null>(null)
  const [view, setView] = useState<'waiting' | 'done'>('waiting')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    supabase.rpc('admin_program_reviews').then(({ data, error }) => {
      if (error) return setErr(error.message)
      setD(data as Data)
    })
  }, [tick])

  const answer = async (r: Review, show: boolean) => {
    setBusy(true)
    setErr('')
    const { error } = await supabase.rpc('admin_review_program_rating', { p_buyer: r.buyer_id, p_shop: r.shop_id, p_show: show })
    setBusy(false)
    if (error) return setErr(error.message)
    setTick((n) => n + 1)
  }

  if (!d) return err ? <p className={errorBox}>{err}</p> : null
  const list = view === 'waiting' ? d.waiting : d.shown

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div>
        <p className="text-lg font-extrabold">{t('Program ratings')}</p>
        <p className={hint}>{t('{n} comments waiting', { n: d.waiting.length })}</p>
      </div>

      {d.programs.length > 0 && (
        <div className="flex flex-col gap-1 rounded-[12px] bg-field p-3 text-sm">
          {d.programs.map((p) => (
            <p key={p.title} className="flex items-center justify-between gap-2">
              <span className="truncate">{p.title}</span>
              <span className="flex flex-none items-center gap-1 font-bold"><Plate on size={13} />{p.avg} <span className="font-medium text-mut">({p.count})</span></span>
            </p>
          ))}
          <p className="mt-1 text-xs text-mut">{t('The program page shows the average from 3 ratings.')}</p>
        </div>
      )}

      <div className="flex gap-2">
        <button type="button" aria-pressed={view === 'waiting'} onClick={() => setView('waiting')} className={`${view === 'waiting' ? pillOn : pillOff} px-4`}>
          {t('Waiting')} · {d.waiting.length}
        </button>
        <button type="button" aria-pressed={view === 'done'} onClick={() => setView('done')} className={`${view === 'done' ? pillOn : pillOff} px-4`}>
          {t('Checked')} · {d.shown.length}
        </button>
      </div>

      {list.length === 0 && <p className={hint}>{view === 'waiting' ? t('No comments waiting.') : t('Nothing checked yet.')}</p>}
      {list.map((r) => (
        <div key={`${r.buyer_id}-${r.shop_id}`} className="flex flex-col gap-2 border-t border-line pt-3">
          <p className="flex items-center justify-between gap-2 text-sm font-extrabold">
            <span className="truncate">{r.name || t('Trainee')} · {r.title}</span>
            <PlateRow n={r.stars} size={14} />
          </p>
          <p className="whitespace-pre-line text-sm">{r.comment}</p>
          {view === 'done' && <span className="self-start"><Chip tone={r.approved ? 'ok' : 'neutral'}>{r.approved ? t('Shown') : t('Hidden')}</Chip></span>}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy || (view === 'done' && r.approved)} onClick={() => answer(r, true)}
              className="flex h-11 items-center justify-center rounded-[12px] bg-ok font-extrabold text-white disabled:opacity-40">{t('Show')}</button>
            <button type="button" disabled={busy || (view === 'done' && !r.approved)} onClick={() => answer(r, false)}
              className="flex h-11 items-center justify-center rounded-[12px] border-[1.5px] border-line font-extrabold disabled:opacity-40">{t('Hide')}</button>
          </div>
        </div>
      ))}
      {err && <p className={errorBox}>{err}</p>}
    </div>
  )
}
