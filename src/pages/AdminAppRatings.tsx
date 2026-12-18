import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { btnSmall, card, errorBox, hint } from '../styles'
import { Chip } from '../ui'
import { PlateRow } from './AppRating'
import { fmtDate } from '../lib/date'

// Admin → Reviews, top card: every PockFit rating (109_app_rating.sql). The admin can hide a public card
// from the website (for example rude words) but never change what people wrote.

type Rating = { user_id: string; full_name: string | null; role: 'coach' | 'client'; stars: number; comment: string | null; public: boolean; hidden: boolean; updated_at: string }

const when = (iso: string) => fmtDate(new Date(iso), { month: 'short', day: 'numeric', year: 'numeric' })

export default function AdminAppRatings() {
  const [rows, setRows] = useState<Rating[] | null>(null)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    supabase.rpc('admin_app_ratings').then(({ data, error }) => {
      if (error) return setErr(error.message)
      setRows((data as Rating[]) ?? [])
    })
  }, [tick])

  const toggle = async (r: Rating) => {
    const { error } = await supabase.rpc('admin_set_app_rating_hidden', { person: r.user_id, hide: !r.hidden })
    if (error) return setErr(error.message)
    setTick((n) => n + 1)
  }

  const list = rows ?? []
  const avg = list.length ? Math.round((list.reduce((s, r) => s + r.stars, 0) / list.length) * 10) / 10 : 0
  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div>
        <p className="font-extrabold">{t('PockFit ratings')}</p>
        <p className={hint}>
          {list.length
            ? t('{avg} / 5 from {n} ratings. {p} allowed the website.', { avg: avg.toFixed(1), n: list.length, p: list.filter((r) => r.public).length })
            : t('Ratings of PockFit from coaches and trainees show up here.')}
        </p>
      </div>
      {err && <p className={errorBox}>{t(err)}</p>}
      {list.map((r) => (
        <div key={r.user_id} className="flex flex-col gap-1.5 border-t border-line pt-3 first:border-t-0 first:pt-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold">{r.full_name || '—'}</span>
            <Chip tone={r.role === 'coach' ? 'sec' : 'neutral'}>{r.role === 'coach' ? t('Coach') : t('Trainee')}</Chip>
            {r.public && !r.hidden && <Chip tone="ok">{t('On the website')}</Chip>}
            {r.hidden && <Chip tone="danger">{t('Hidden')}</Chip>}
          </div>
          <div className="flex items-center gap-2 text-xs text-mut">
            <PlateRow n={r.stars} size={15} /> {when(r.updated_at)}
          </div>
          {r.comment && <p className="text-sm">„{r.comment}“</p>}
          {r.public && (
            <button type="button" onClick={() => toggle(r)} className={`${btnSmall} self-start`}>
              {r.hidden ? t('Show on the website') : t('Hide from the website')}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
