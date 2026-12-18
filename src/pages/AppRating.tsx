import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { currentUser, supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import { btn, btnSecondary, errorBox, hint, row, textarea } from '../styles'
import { BottomSheet, Icon, Switch } from '../ui'

// PockFit rating (109_app_rating.sql, switch 'app_rating'): coaches and trainees rate PockFit itself with
// 1-5 weight plates and an optional comment. The pop-up opens on the main tab for people who haven't
// rated yet (the server decides when: coach after 7 days, trainee after 3 workouts or 14 days; X = "not
// now", asked again after 21 days, at most 3 times). After saving comes a second question: may PockFit
// show it on the website (first name only)? Settings → "My PockFit rating" changes both.

type Mine = { due: boolean; stars: number | null; comment: string | null; public: boolean }

const WORDS = ['', 'Bad', 'Not great', 'Okay', 'I like it', 'I love it']

// one weight plate; "on" plates are coral
export function Plate({ on, size = 18 }: { on: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 44 44" width={size} height={size} aria-hidden="true" className="flex-none">
      <circle cx="22" cy="22" r="20" strokeWidth="2" className={on ? 'fill-pri stroke-pri-ink' : 'fill-field stroke-line2'} />
      <circle cx="22" cy="22" r="13" fill="none" strokeWidth="1.5" className={on ? 'stroke-card/40' : 'stroke-line2'} />
      <circle cx="22" cy="22" r="4.5" strokeWidth="1.5" className={on ? 'fill-card stroke-pri-ink' : 'fill-card stroke-line2'} />
    </svg>
  )
}

export function PlateRow({ n, size = 18 }: { n: number; size?: number }) {
  return (
    <span className="inline-flex gap-1" role="img" aria-label={t('{n} of 5 plates', { n })}>
      {[1, 2, 3, 4, 5].map((i) => <Plate key={i} on={i <= n} size={size} />)}
    </span>
  )
}

async function loadMine(): Promise<{ mine: Mine | null; name: string; role: string }> {
  const user = await currentUser()
  if (!user) return { mine: null, name: '', role: '' }
  const [r, p] = await Promise.all([
    supabase.rpc('my_app_rating'),
    supabase.from('profiles').select('full_name, role').eq('id', user.id).maybeSingle(),
  ])
  const mine = ((r.data as Mine[] | null) ?? [])[0] ?? null
  return { mine, name: (p.data?.full_name ?? '').trim().split(/\s+/)[0] ?? '', role: p.data?.role ?? '' }
}

// the sheet: step 1 = plates + comment, step 2 = "may we show it on the website?"
export function RatingSheet({ start, name, role, firstTime, onClose, onDone }: {
  start: Mine | null
  name: string
  role: string
  firstTime: boolean
  onClose: () => void
  onDone: () => void
}) {
  const [step, setStep] = useState<'rate' | 'ask'>('rate')
  const [stars, setStars] = useState(start?.stars ?? 0)
  const [comment, setComment] = useState(start?.comment ?? '')
  const [pub, setPub] = useState(start?.public ?? false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const save = async () => {
    setBusy(true)
    setErr('')
    const { error } = await supabase.rpc('save_my_app_rating', { p_stars: stars, p_comment: comment })
    if (!error && !firstTime) {
      // Settings: the website switch is saved together with the rating
      const res = await supabase.rpc('set_my_app_rating_public', { p_public: pub })
      setBusy(false)
      if (res.error) return setErr(t(res.error.message))
      return onDone()
    }
    setBusy(false)
    if (error) return setErr(t(error.message))
    setStep('ask')
  }

  const answer = async (yes: boolean) => {
    setBusy(true)
    const { error } = await supabase.rpc('set_my_app_rating_public', { p_public: yes })
    setBusy(false)
    if (error) return setErr(t(error.message))
    onDone()
  }

  const who = role === 'coach' ? t('Coach') : t('Trainee')
  const text = comment.trim()

  if (step === 'ask') {
    return (
      <BottomSheet title={t('Thank you! 🙌')} onClose={onDone}>
        <div className="flex flex-col gap-3">
          <p className="text-[15px] font-bold">{t('May PockFit show your rating on its website?')}</p>
          <p className={hint}>{t('Only your first name shows, no surname or photo. It would look like this:')}</p>
          <div className="rounded-[16px] border-[1.5px] border-line p-3">
            <PlateRow n={stars} />
            {text && <p className="mt-2 text-[14px]">„{text}“</p>}
            <p className="mt-2 text-[12px] font-extrabold text-mut">{name || t('Your first name')} · {who}</p>
          </div>
          {!text && <p className={hint}>{t('Without a comment, your plates count only in the average.')}</p>}
          {err && <p className={errorBox}>{err}</p>}
          <button type="button" disabled={busy} onClick={() => answer(true)} className={btn}>{t('Yes, you can')}</button>
          <button type="button" disabled={busy} onClick={() => answer(false)} className={btnSecondary}>{t('No, only for PockFit')}</button>
          <p className="text-center text-[11px] text-mut">{t('You can change your mind any time: Settings → My PockFit rating.')}</p>
        </div>
      </BottomSheet>
    )
  }

  return (
    <BottomSheet title={t('How do you like PockFit?')} sub={t('Your opinion helps us make PockFit better. 10 seconds.')} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className="flex justify-between" role="radiogroup" aria-label={t('Rating')}>
          {[1, 2, 3, 4, 5].map((i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={stars === i}
              aria-label={t(WORDS[i])}
              onClick={() => setStars(i)}
              className="flex h-14 w-14 items-center justify-center"
            >
              <Plate on={i <= stars} size={46} />
            </button>
          ))}
        </div>
        <p className={`text-center text-[13px] ${stars ? 'font-extrabold text-pri-ink' : 'font-bold text-mut'}`}>
          {stars ? t(WORDS[stars]) : t('Pick 1 to 5')}
        </p>
        <label htmlFor="app-rating-comment" className="sr-only">{t('Comment')}</label>
        <textarea
          id="app-rating-comment"
          className={textarea}
          maxLength={1000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t('What do you like, or what should we improve? (optional)')}
        />
        {!firstTime && (
          <div className="flex items-center gap-3">
            <span className="flex-1 text-sm font-semibold">{t('Show it on the PockFit website (first name only)')}</span>
            <Switch on={pub} onChange={setPub} label={t('Show it on the PockFit website (first name only)')} />
          </div>
        )}
        {err && <p className={errorBox}>{err}</p>}
        <button type="button" disabled={!stars || busy} onClick={save} className={btn}>
          {busy ? t('Saving…') : firstTime ? t('Confirm') : t('Save')}
        </button>
      </div>
    </BottomSheet>
  )
}

function Thanks({ onGone }: { onGone: () => void }) {
  useEffect(() => {
    const id = setTimeout(onGone, 3500)
    return () => clearTimeout(id)
  }, [onGone])
  return (
    <div role="status" className="fixed inset-x-0 bottom-24 z-30 mx-auto w-[calc(100%-32px)] max-w-[416px] rounded-[16px] bg-hero p-4 text-white shadow-lg">
      <b className="block text-[15px]">{t('Thanks for your rating! 🧡')}</b>
      <span className="text-[13px] text-hero-mut">{t('We read every comment.')}</span>
    </div>
  )
}

// the pop-up, inside the coach and trainee layouts; it only opens on the main tab
export function AppRatingPrompt() {
  const on = useFeature('app_rating')
  const { pathname } = useLocation()
  // the first screen: the list, or Home when the 'home' switch is on (it moves people to /coach/home, /client/home)
  const home = ['/coach', '/client', '/coach/home', '/client/home'].includes(pathname)
  const [data, setData] = useState<{ mine: Mine | null; name: string; role: string } | null>(null)
  const [open, setOpen] = useState(false)
  const [thanks, setThanks] = useState(false)

  useEffect(() => {
    if (!on || !home || data) return
    let live = true
    loadMine().then((d) => {
      if (!live) return
      setData(d)
      // a short pause, so the screen shows first
      if (d.mine?.due) setTimeout(() => live && setOpen(true), 1500)
    })
    return () => {
      live = false
    }
  }, [on, home, data])

  if (thanks) return <Thanks onGone={() => setThanks(false)} />
  if (!open || !data || !home) return null
  return (
    <RatingSheet
      start={data.mine}
      name={data.name}
      role={data.role}
      firstTime
      onClose={() => {
        setOpen(false)
        supabase.rpc('close_app_rating').then(() => {})
      }}
      onDone={() => {
        setOpen(false)
        setData({ ...data, mine: data.mine ? { ...data.mine, due: false } : null })
        setThanks(true)
      }}
    />
  )
}

// Settings → "My PockFit rating": rate any time, change it, or take back the website permission
export function MyAppRatingRow() {
  const on = useFeature('app_rating')
  const [data, setData] = useState<{ mine: Mine | null; name: string; role: string } | null>(null)
  const [open, setOpen] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!on) return
    let live = true
    loadMine().then((d) => live && setData(d))
    return () => {
      live = false
    }
  }, [on, tick])

  if (!on || !data) return null
  const stars = data.mine?.stars ?? 0
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${row} w-full text-left`}>
        <span className="flex-1">{t('My PockFit rating')}</span>
        {stars ? <PlateRow n={stars} size={16} /> : <span className="text-sm text-mut">{t('Rate')}</span>}
        <Icon name="next" className="h-5 w-5 text-mut" />
      </button>
      {open && (
        <RatingSheet
          start={data.mine}
          name={data.name}
          role={data.role}
          firstTime={!stars}
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false)
            setTick((n) => n + 1)
          }}
        />
      )}
    </>
  )
}
