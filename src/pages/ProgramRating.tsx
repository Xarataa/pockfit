import { useEffect, useState } from 'react'
import { t } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { btn, errorBox, hint, textarea } from '../styles'
import { BottomSheet, Icon } from '../ui'
import { type MyRating, RATE_WORDS as WORDS, loadMyRating } from '../lib/shop'
import { Plate } from './AppRating'

// Program shop ratings (135, mock-up marketing/mockups/shop-rating-my-programs.png): 1-5 weight plates + an optional
// comment, only from people who started the program; one per person per program, changeable. The plates count in
// the average at once (shown from 3 ratings); a comment shows on the program page after the admin's OK.

type Ask = { shop_id: string; title: string; done: number; needed: number }


// five big plates to pick from
function PlatePicker({ value, onPick }: { value: number; onPick: (n: number) => void }) {
  return (
    <>
      <div className="flex justify-between" role="radiogroup" aria-label={t('Rating')}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={t(WORDS[i])} onClick={() => onPick(i)}
            className="flex h-14 w-14 items-center justify-center">
            <Plate on={i <= value} size={44} />
          </button>
        ))}
      </div>
      <p className={`text-center text-[13px] ${value ? 'font-extrabold text-pri-ink' : 'font-bold text-mut'}`}>
        {value ? t(WORDS[value]) : t('Tap a plate')}
      </p>
    </>
  )
}

// plates + comment + save; used by the sheet and by the "Program finished" screen
function RateForm({ shop, start, compact, onSaved }: { shop: string; start: MyRating | null; compact?: boolean; onSaved: () => void }) {
  const [stars, setStars] = useState(start?.stars ?? 0)
  const [comment, setComment] = useState(start?.comment ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const save = async () => {
    setBusy(true)
    setErr('')
    const { error } = await supabase.rpc('rate_program', { shop, p_stars: stars, p_comment: comment })
    setBusy(false)
    if (error) return setErr(t('Could not save. Check net and tap again.'))
    onSaved()
  }

  return (
    <div className="flex flex-col gap-2">
      <PlatePicker value={stars} onPick={setStars} />
      <label htmlFor={`rate-${shop}`} className="sr-only">{t('Comment')}</label>
      <textarea id={`rate-${shop}`} className={textarea} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)}
        placeholder={t('What did you like, what should we improve? (optional)')} />
      {!compact && (
        <p className="rounded-[12px] bg-field p-3 text-xs text-mut">
          {t('Your comment shows on the program page with your first name, after PockFit checks it. The plates count in the average at once.')}
        </p>
      )}
      {err && <p className={errorBox}>{err}</p>}
      <button type="button" disabled={!stars || busy} onClick={save} className={`${btn} disabled:opacity-40`}>
        {busy ? t('Saving…') : compact ? t('Send') : t('Save')}
      </button>
    </div>
  )
}

export function ProgramRateSheet({ shop, title, start, onClose, onDone }: {
  shop: string; title: string; start: MyRating | null; onClose: () => void; onDone: () => void
}) {
  return (
    <BottomSheet title={t('Rate „{a}"', { a: title })} sub={t('It helps others choose and the author improve.')} onClose={onClose}>
      <RateForm shop={shop} start={start} onSaved={onDone} />
    </BottomSheet>
  )
}

// the "Program finished" screen: the rating right there; after sending, a thank-you line
export function FinishedRateCard({ shop }: { shop: string }) {
  const [mine, setMine] = useState<MyRating | null | undefined>(undefined)
  const [sent, setSent] = useState(false)
  useEffect(() => { loadMyRating(shop).then(setMine) }, [shop])
  if (!mine?.can_rate) return null
  if (sent || mine.stars) {
    return (
      <p className="flex items-center gap-2 rounded-[16px] bg-card p-4 text-sm font-bold text-ok-ink">
        <Icon name="check" className="h-5 w-5" strokeWidth={3} />{sent ? t('Thank you for your rating! 🧡') : t('You rated this program.')}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-2 rounded-[16px] bg-card p-4">
      <p className="font-extrabold">{t('How would you rate the program?')}</p>
      <RateForm shop={shop} start={mine} compact onSaved={() => setSent(true)} />
    </div>
  )
}

// Today: once, at about a quarter of the program; ✕ = not again (the finished screen still asks)
export function RateAskCard() {
  const [ask, setAsk] = useState<Ask | null>(null)
  const [stars, setStars] = useState(0)
  const [sent, setSent] = useState(false)
  useEffect(() => {
    supabase.rpc('program_rate_ask').then(({ data }) => setAsk((data as Ask | null) ?? null))
  }, [])
  if (!ask) return null
  if (sent) return <p className="rounded-[16px] bg-ok-soft p-4 text-sm font-bold text-ok-ink">{t('Thank you for your rating! 🧡')}</p>

  const close = () => {
    setAsk(null)
    supabase.rpc('dismiss_rate_ask', { shop: ask.shop_id })
  }
  return (
    <div className="flex flex-col gap-2 rounded-[16px] bg-card p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-extrabold">{t('How is „{a}" going?', { a: ask.title })}</p>
          <p className={hint}>{t('{n} workouts done. Rate it, 5 seconds.', { n: ask.done })}</p>
        </div>
        <button type="button" onClick={close} aria-label={t('Close')} className="-mr-2 -mt-2 flex h-11 w-11 flex-none items-center justify-center text-mut">
          <Icon name="x" className="h-5 w-5" />
        </button>
      </div>
      <PlatePicker value={stars} onPick={setStars} />
      {stars > 0 && (
        <ProgramRateSheet shop={ask.shop_id} title={ask.title} start={{ can_rate: true, stars, comment: null, waiting: null }}
          onClose={() => setStars(0)} onDone={() => setSent(true)} />
      )}
    </div>
  )
}
