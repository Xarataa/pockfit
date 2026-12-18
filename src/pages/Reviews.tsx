import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { btn, btnDark, btnSmall, card, errorBox, hint, label, textarea } from '../styles'
import { Segmented } from '../ui'
import { type Review, average } from '../lib/reviews'
import { fmtDate } from '../lib/date'

// Client reviews of coaches (69_reviews.sql, Update 2, switch 'reviews').
// RateCoach: the client's card on "Your coach" (wait 2 weeks → rate → change it any time).
// ReviewsBlock: the average and the reviews, on "Your coach", the invite page and the coach's preview
// (where the coach can reply once).


const WORDS = ['', 'Bad', 'Not great', 'Okay', 'Good', 'Excellent']

function StarIcon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z" />
    </svg>
  )
}

export function StarRow({ n, size = 'h-4 w-4' }: { n: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={t('{n} of 5 stars', { n })}>
      {[1, 2, 3, 4, 5].map((i) => <StarIcon key={i} className={`${size} ${i <= n ? 'text-pri' : 'text-line2'}`} />)}
    </span>
  )
}

const when = (iso: string) => fmtDate(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric' })


// ---------- the client's card ----------
type Status = { days_left: number; stars: number | null; comment: string | null; show_name: boolean | null; reply: string | null; updated_at: string | null }

export function RateCoach({ coachName, myName, onSaved }: { coachName: string; myName: string; onSaved: () => void }) {
  const [st, setSt] = useState<Status | null>(null)
  const [editing, setEditing] = useState(false)
  const [stars, setStars] = useState(0)
  const [comment, setComment] = useState('')
  const [named, setNamed] = useState(true)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [thanks, setThanks] = useState(false)

  const load = () =>
    supabase.rpc('my_review_status').then(({ data }) => {
      const s = ((data as Status[] | null) ?? [])[0] ?? null
      setSt(s)
      if (s?.stars) {
        setStars(s.stars)
        setComment(s.comment ?? '')
        setNamed(s.show_name ?? true)
      }
    })
  useEffect(() => {
    load()
  }, [])

  // switch off, or no current coach: nothing to show
  if (!st) return null
  const first = coachName.split(' ')[0] || t('your coach')

  if (st.days_left > 0) {
    const done = 14 - st.days_left
    return (
      <div className={`${card} flex flex-col gap-3`}>
        <div>
          <p className="big text-[19px]">{st.days_left === 1 ? t('Rate {name} tomorrow', { name: first }) : t('Rate {name} in {n} days', { name: first, n: st.days_left })}</p>
          <p className={`mt-1 ${hint}`}>{t('You can leave a review after 2 weeks together. Then you can rate any time and change it later.')}</p>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-field">
          <i className="block h-full rounded-full bg-pri" style={{ width: `${(done / 14) * 100}%` }} />
        </div>
        <p className="text-xs text-mut">{t('Day {n} of 14', { n: Math.max(1, done) })}</p>
      </div>
    )
  }

  const save = async () => {
    if (!stars) return setMsg(t('Pick 1 to 5 stars.'))
    setBusy(true)
    setMsg('')
    const { error } = await supabase.rpc('save_my_review', { p_stars: stars, p_comment: comment, p_show_name: named, p_note: note })
    setBusy(false)
    if (error) return setMsg(t(error.message))
    setNote('')
    setEditing(false)
    setThanks(true)
    await load()
    onSaved()
  }

  // already rated: a short summary with "Change"
  if (st.stars && !editing) {
    return (
      <div className={`${card} flex flex-col gap-2.5`}>
        {thanks && (
          <p className="rounded-[14px] bg-ok-soft px-4 py-3 text-sm font-semibold text-ok-ink">
            {t('Thanks, review posted ✓')} {t('{name} can see it now.', { name: first })}
          </p>
        )}
        <div className="flex items-center justify-between gap-3">
          <p className="big text-[19px]">{t('Your review')}</p>
          <StarRow n={st.stars} />
        </div>
        {st.comment && <p className="whitespace-pre-wrap break-words text-[15px]">{st.comment}</p>}
        <p className={hint}>{st.show_name ? t('Shown with your name') : t('Shown as "Client"')}</p>
        {st.reply && (
          <div className="rounded-r-[10px] border-l-[3px] border-line2 bg-field px-3 py-2 text-[13px]">
            <b className="block text-xs text-mut">{t('Reply from {name}', { name: first })}</b>
            <span className="whitespace-pre-wrap break-words">{st.reply}</span>
          </div>
        )}
        <button type="button" className={btnSmall} onClick={() => { setThanks(false); setEditing(true) }}>{t('Change my review')}</button>
      </div>
    )
  }

  const parts = myName.trim().split(/\s+/).filter(Boolean)
  const shownName = parts.length > 1 ? `${parts[0]} ${parts[1][0].toUpperCase()}.` : parts[0] || t('My name')

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <p className="big text-[19px]">{t('How is coaching with {name}?', { name: first })}</p>
      <div>
        <div className="flex gap-1.5" role="group" aria-label={t('Stars')}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={t('{n} of 5 stars', { n })} aria-pressed={n <= stars} onClick={() => setStars(n)} className="h-11 w-11">
              <StarIcon className={`h-full w-full ${n <= stars ? 'text-pri' : 'text-line2'}`} />
            </button>
          ))}
        </div>
        <p className="mt-1 min-h-5 text-sm font-bold text-pri-ink">{stars ? t(WORDS[stars]) : ''}</p>
      </div>
      <div>
        <label htmlFor="review-comment" className={label}>{t('Comment (optional)')}</label>
        <textarea id="review-comment" className={textarea} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('What do you like? What could be better?')} />
      </div>
      <div>
        <p className={label}>{t('Show as')}</p>
        <Segmented options={[{ value: 'name', label: shownName }, { value: 'client', label: t('Client') }]} value={named ? 'name' : 'client'} onChange={(v) => setNamed(v === 'name')} />
      </div>
      <div className="flex flex-col gap-2 rounded-[14px] bg-sec-soft p-3">
        <p className="text-sm font-bold text-sec-ink">🔒 {t('Private note to PockFit')}</p>
        <p className="text-[13px] text-ink">{t('Only the PockFit team reads this. {name} never sees it.', { name: first })}</p>
        <label htmlFor="review-note" className="sr-only">{t('Private note to PockFit')}</label>
        <textarea id="review-note" className={`${textarea} min-h-16 border-transparent`} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Anything wrong? Tell us here (optional)')} />
      </div>
      {msg && <p className={errorBox}>{msg}</p>}
      <button type="button" className={btn} disabled={busy} onClick={save}>{busy ? t('Saving…') : st.stars ? t('Save review') : t('Post review')}</button>
      {st.stars && <button type="button" className="h-11 text-[15px] font-bold text-mut" onClick={() => { setEditing(false); setMsg('') }}>{t('Cancel')}</button>}
    </div>
  )
}

// ---------- average + list ----------
export function ReviewsBlock({ rows, coachName, coach = false, max, onReplied }: { rows: Review[]; coachName: string; coach?: boolean; max?: number; onReplied?: () => void }) {
  const first = coachName.split(' ')[0] || t('Coach')
  const shown = max ? rows.slice(0, max) : rows
  const avg = average(rows)
  return (
    <>
      <div className={`${card} flex flex-col gap-3`}>
        <p className="big text-[19px]">{t('Reviews')}</p>
        {coach && rows.length < 3 && <p className={hint}>{t('Clients see your rating from 3 reviews on. You have {n}.', { n: rows.length })}</p>}
        {rows.length > 0 && (
          <div className="flex items-center gap-4">
            <div>
              <p className="big text-[44px] leading-none tabular-nums">{avg.toFixed(1)}</p>
              <p className="mt-1 text-xs text-mut">{rows.length === 1 ? t('1 review') : t('{n} reviews', { n: rows.length })}</p>
            </div>
            <div className="flex flex-1 flex-col gap-1">
              {[5, 4, 3, 2, 1].map((s) => {
                const c = rows.filter((r) => r.stars === s).length
                return (
                  <div key={s} className="grid grid-cols-[12px_1fr_22px] items-center gap-2 text-xs tabular-nums text-mut">
                    <span>{s}</span>
                    <div className="h-1.5 overflow-hidden rounded-full bg-field"><i className="block h-full rounded-full bg-pri" style={{ width: `${(c / rows.length) * 100}%` }} /></div>
                    <span className="text-right">{c}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
      {shown.length > 0 && (
        <div className={`${card} flex flex-col gap-3`}>
          {shown.map((r, i) => <ReviewItem key={r.id} r={r} first={first} coach={coach} divider={i > 0} onReplied={onReplied} />)}
        </div>
      )}
    </>
  )
}

function ReviewItem({ r, first, coach, divider, onReplied }: { r: Review; first: string; coach: boolean; divider: boolean; onReplied?: () => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const send = async () => {
    setBusy(true)
    setMsg('')
    const { error } = await supabase.rpc('reply_to_review', { review: r.id, body: text })
    setBusy(false)
    if (error) return setMsg(t(error.message))
    setOpen(false)
    onReplied?.()
  }
  return (
    <div className={`flex flex-col gap-1.5 ${divider ? 'border-t border-line pt-3' : ''}`}>
      <div className="flex items-baseline justify-between gap-2">
        <b className="break-words text-[15px]">{r.name ?? t('Client')}</b>
        <span className="whitespace-nowrap text-xs text-mut">{when(r.updated_at)}</span>
      </div>
      <StarRow n={r.stars} />
      {r.comment && <p className="whitespace-pre-wrap break-words text-[15px]">{r.comment}</p>}
      {r.reply && (
        <div className="ml-3 rounded-r-[10px] border-l-[3px] border-line2 bg-field px-3 py-2 text-[13px]">
          <b className="block text-xs text-mut">{t('Reply from {name}', { name: first })}</b>
          <span className="whitespace-pre-wrap break-words">{r.reply}</span>
        </div>
      )}
      {coach && !r.reply && !open && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={`${btnDark} h-9`} onClick={() => setOpen(true)}>{t('Reply')}</button>
          <span className="text-xs text-mut">{t('You can reply once.')}</span>
        </div>
      )}
      {coach && open && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`reply-${r.id}`} className={label}>{t('Your reply')}</label>
          <textarea id={`reply-${r.id}`} className={textarea} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
          {msg && <p className={errorBox}>{msg}</p>}
          <div className="flex gap-2">
            <button type="button" className={btnDark} disabled={busy || !text.trim()} onClick={send}>{busy ? t('Sending…') : t('Send reply')}</button>
            <button type="button" className={btnSmall} onClick={() => setOpen(false)}>{t('Cancel')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
