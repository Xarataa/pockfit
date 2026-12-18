import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { btnSmall, card, errorBox, hint } from '../styles'
import { Chip, Icon } from '../ui'
import { StarRow } from './Reviews'
import { resultUrl } from '../lib/market'
import { fmtDate } from '../lib/date'

// Admin → Reviews (69_reviews.sql): coaches with reviews or private notes. Alerts first: a low rating
// (3+ reviews, average under 3) or new private notes. Open a coach to read everything and hide a review.
// To talk to, block or delete the coach, use the Coaches tab.

type CoachRow = { coach_id: string; full_name: string | null; email: string | null; reviews: number; average: number | null; low: boolean; new_notes: number; notes: number; last_at: string | null }
type Item = { kind: 'review' | 'note'; id: string; from_name: string | null; shown_as: string | null; stars: number | null; body: string | null; reply: string | null; hidden: boolean; at: string; read_at: string | null }

const when = (iso: string) => fmtDate(new Date(iso), { month: 'short', day: 'numeric', year: 'numeric' })

export default function AdminReviews() {
  const [rows, setRows] = useState<CoachRow[] | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<CoachRow | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    supabase.rpc('admin_review_coaches').then(({ data, error }) => {
      if (error) return setErr(error.message)
      setRows((data as CoachRow[]) ?? [])
    })
  }, [tick])

  if (open) return <CoachReviews c={open} onBack={() => { setOpen(null); setTick((n) => n + 1) }} />

  const alerts = (rows ?? []).filter((r) => r.low || r.new_notes > 0).length
  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div>
        <p className="font-extrabold">{t('Reviews')}</p>
        <p className={hint}>{alerts ? t('{n} coaches need a look.', { n: alerts }) : t('Low ratings and private notes from clients show up here.')}</p>
      </div>
      {err && <p className={errorBox}>{t(err)}</p>}
      {rows && rows.length === 0 && <p className="text-sm text-mut">{t('No reviews yet.')}</p>}
      {rows?.map((r) => (
        <button key={r.coach_id} type="button" onClick={() => setOpen(r)} className="flex items-center gap-3 border-t border-line pt-3 text-left first:border-t-0 first:pt-0">
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold">{r.full_name || '—'}</p>
            <p className="truncate text-xs text-mut">{r.email ?? '—'}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
              {r.reviews > 0 ? (
                <span className="font-bold tabular-nums">★ {Number(r.average).toFixed(1)} <span className="font-medium text-mut">· {r.reviews === 1 ? t('1 review') : t('{n} reviews', { n: r.reviews })}</span></span>
              ) : (
                <span className="text-mut">{t('No reviews')}</span>
              )}
              {r.low && <Chip tone="danger">{t('Low rating')}</Chip>}
              {r.new_notes > 0 && <Chip tone="sec">{r.new_notes === 1 ? t('1 new note') : t('{n} new notes', { n: r.new_notes })}</Chip>}
            </div>
          </div>
          <Icon name="next" className="h-5 w-5 flex-none text-mut" />
        </button>
      ))}
    </div>
  )
}

function CoachReviews({ c, onBack }: { c: CoachRow; onBack: () => void }) {
  const [items, setItems] = useState<Item[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    supabase.rpc('admin_coach_reviews', { coach: c.coach_id }).then(({ data, error }) => {
      if (error) return setErr(error.message)
      setItems((data as Item[]) ?? [])
    })
  }, [c.coach_id, tick])
  // opening the coach marks the notes as read
  useEffect(() => {
    if (c.new_notes > 0) supabase.rpc('admin_mark_notes_read', { coach: c.coach_id }).then(() => {})
  }, [c.coach_id, c.new_notes])

  const toggle = async (it: Item) => {
    setBusy(it.id)
    const { error } = await supabase.rpc('admin_set_review_hidden', { review: it.id, hide: !it.hidden })
    setBusy(null)
    if (error) return setErr(error.message)
    setTick((n) => n + 1)
  }

  const notes = (items ?? []).filter((i) => i.kind === 'note')
  const reviews = (items ?? []).filter((i) => i.kind === 'review')
  return (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={onBack} className={`${btnSmall} self-start`}>
        <Icon name="back" className="h-4 w-4" /> {t('All coaches')}
      </button>
      <div className={card}>
        <p className="text-lg font-extrabold">{c.full_name || '—'}</p>
        <p className="truncate text-sm text-mut">{c.email ?? '—'}</p>
        <p className={`mt-1 ${hint}`}>{t('To talk to, block or delete this coach, use the Coaches tab.')}</p>
      </div>
      {err && <p className={errorBox}>{t(err)}</p>}

      <div className={`${card} flex flex-col gap-3`}>
        <p className="font-extrabold">{t('Private notes')}</p>
        {notes.length === 0 && <p className="text-sm text-mut">{t('No private notes.')}</p>}
        {notes.map((n, i) => (
          <div key={n.id} className={`flex flex-col gap-1 ${i ? 'border-t border-line pt-3' : ''}`}>
            <div className="flex items-baseline justify-between gap-2">
              <b className="truncate">{n.from_name || t('Client')}</b>
              <span className="flex flex-none items-center gap-1.5 text-xs text-mut">
                {!n.read_at && <Chip tone="sec">{t('New')}</Chip>}
                {when(n.at)}
              </span>
            </div>
            <p className="whitespace-pre-wrap break-words text-[15px]">{n.body}</p>
          </div>
        ))}
      </div>

      <AdminResults coachId={c.coach_id} />

      <div className={`${card} flex flex-col gap-3`}>
        <p className="font-extrabold">{t('Reviews')}</p>
        {reviews.length === 0 && <p className="text-sm text-mut">{t('No reviews yet.')}</p>}
        {reviews.map((r, i) => (
          <div key={r.id} className={`flex flex-col gap-1.5 ${i ? 'border-t border-line pt-3' : ''} ${r.hidden ? 'opacity-60' : ''}`}>
            <div className="flex items-baseline justify-between gap-2">
              <b className="min-w-0 truncate">{r.from_name || '—'}</b>
              <span className="flex-none text-xs text-mut">{when(r.at)}</span>
            </div>
            <p className="text-xs text-mut">{t('Shown as {name}', { name: r.shown_as || t('Client') })}</p>
            <StarRow n={r.stars ?? 0} />
            {r.body && <p className="whitespace-pre-wrap break-words text-[15px]">{r.body}</p>}
            {r.reply && <p className="rounded-[10px] bg-field px-3 py-2 text-[13px]"><b className="block text-xs text-mut">{t('Coach reply')}</b>{r.reply}</p>}
            <div className="flex items-center gap-2">
              {r.hidden && <Chip tone="warn">{t('Hidden')}</Chip>}
              <button type="button" disabled={busy === r.id} onClick={() => toggle(r)} className={btnSmall}>
                {r.hidden ? t('Show again') : t('Hide review')}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// the coach's before & afters from Find a coach (75): hide a reported one
type AdminResult = { id: string; before_path: string; after_path: string; caption: string; client_name: string | null; hidden: boolean; created_at: string }

function AdminResults({ coachId }: { coachId: string }) {
  const [rows, setRows] = useState<AdminResult[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [sure, setSure] = useState<string | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    supabase.rpc('admin_coach_results', { coach: coachId }).then(({ data, error }) => setRows(error ? [] : ((data as AdminResult[]) ?? [])))
  }, [coachId, tick])
  if (!rows || rows.length === 0) return null
  const toggle = async (r: AdminResult) => {
    setBusy(r.id)
    await supabase.rpc('admin_set_result_hidden', { result: r.id, hide: !r.hidden })
    setBusy(null)
    setTick((n) => n + 1)
  }
  // for good (76): the two photo files first, then the row, so no old link keeps working
  const remove = async (r: AdminResult) => {
    setBusy(r.id)
    setErr('')
    const { error: fileErr } = await supabase.storage.from('coach-results').remove([r.before_path, r.after_path])
    if (fileErr) {
      setBusy(null)
      return setErr(t('Could not delete the photos. Try again.'))
    }
    const { error } = await supabase.rpc('admin_delete_result', { result: r.id })
    setBusy(null)
    setSure(null)
    if (error) return setErr(t(error.message))
    setTick((n) => n + 1)
  }
  return (
    <div className={`${card} flex flex-col gap-3`}>
      <p className="font-extrabold">{t('Before & after')}</p>
      {err && <p className={errorBox}>{err}</p>}
      {rows.map((r, i) => (
        <div key={r.id} className={`flex items-center gap-3 ${i ? 'border-t border-line pt-3' : ''} ${r.hidden ? 'opacity-60' : ''}`}>
          <div className="grid w-[84px] flex-none grid-cols-2 gap-1">
            {[r.before_path, r.after_path].map((p) => <img key={p} src={resultUrl(p)} alt="" className="aspect-[3/4] w-full rounded-[8px] bg-field object-cover" />)}
          </div>
          <div className="min-w-0 flex-1">
            <b className="block break-words text-sm">{r.caption}</b>
            <span className="text-xs text-mut">{r.client_name || t('Client')}</span>
            {r.hidden && <span className="ml-2"><Chip tone="warn">{t('Hidden')}</Chip></span>}
          </div>
          <div className="flex flex-none flex-col gap-1">
            <button type="button" disabled={busy === r.id} onClick={() => toggle(r)} className={btnSmall}>{r.hidden ? t('Show again') : t('Hide')}</button>
            {sure === r.id ? (
              <button type="button" disabled={busy === r.id} onClick={() => remove(r)} className={`${btnSmall} text-danger`}>{t('Yes, delete')}</button>
            ) : (
              <button type="button" onClick={() => setSure(r.id)} className={`${btnSmall} text-danger`}>{t('Delete photos')}</button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
