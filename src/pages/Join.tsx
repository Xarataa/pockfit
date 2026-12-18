import { isWeakPasswordError, passwordProblem, weakPasswordText } from '../lib/password'
import { useEffect, useState } from 'react'
import CheckEmail from './CheckEmail'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { boardMut, btn, errorBox, input, label, link } from '../styles'
import { Avatar, Checkbox, Icon, LangSwitch, AuthScreen } from '../ui'
import { LEGAL } from '../lib/legal'
import { t } from '../lib/i18n'
import { ReviewsBlock, StarRow } from './Reviews'
import { type Review, average } from '../lib/reviews'
import { cameByInvite } from '../lib/source'

export default function Join() {
  const { token } = useParams()
  const nav = useNavigate()
  const [coachName, setCoachName] = useState('')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  // Terms / Privacy (health data) consent, required like on Sign up; no age tick here (Giorgi, 2026-11-22)
  const [agreed, setAgreed] = useState(false)
  // sign-up done, the email link not tapped yet ("Confirm email" on): the check-your-email screen
  const [sent, setSent] = useState(false)
  // already logged in (e.g. signed up before getting this link): join with one tap
  const [meEmail, setMeEmail] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setMeEmail(data.session?.user.email ?? ''))
    cameByInvite()
  }, [])

  useEffect(() => {
    const run = async () => {
      if (!token) return
      const { data, error } = await supabase.rpc('get_invite_info', { token })
      if (error) {
        setMsg(t('Bad link. Ask coach for new link.'))
        return
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const arr = data as any[]
      if (arr && arr.length > 0) setCoachName(arr[0].coach_name || t('Your coach'))
      else setMsg(t('Bad link. Ask coach for new link.'))
    }
    run()
  }, [token])

  // the coach's reviews (69): shown from 3 reviews on, when the coach has the switch on
  const [reviews, setReviews] = useState<Review[]>([])
  useEffect(() => {
    if (!token) return
    supabase.rpc('invite_reviews', { token }).then(({ data, error }) => !error && setReviews((data as Review[] | null) ?? []))
  }, [token])

  const join = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg('')
    setBusy(true)
    try {
      if (!token) throw new Error(t('No token.'))
      if (fullName.trim().length < 2) throw new Error(t('Type your name.'))
      const pw = passwordProblem(password)
      if (pw) throw new Error(pw)
      if (!agreed) throw new Error(t('Please accept the terms and the privacy policy.'))
      // when and which version they accepted, kept with the account as proof of consent (same as Signup.tsx)
      const consent = { terms_accepted_at: new Date().toISOString(), terms_version: LEGAL.updated }
      // 1. make account as client
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName.trim(), role: 'client', came_from: 'invite', ...consent } },
      })
      if (error) {
        if (/already registered/i.test(error.message)) throw new Error(t('You already have an account with this email. Tap "Log in" below, and you will come back here to join.'))
        throw isWeakPasswordError(error) ? new Error(weakPasswordText()) : error
      }
      // 2. if no session (email confirm ON), ask to login
      let uid = data.session?.user.id
      if (!uid) {
        // try login right away (works when confirm OFF)
        const { data: login, error: lErr } = await supabase.auth.signInWithPassword({ email, password })
        if (lErr) {
          setSent(true)
          return
        }
        uid = login.session?.user.id
      }
      if (!uid) throw new Error(t('Please log in and open this link again.'))
      // 3. link client row (server also sends coach's welcome message, see 12_welcome_on_join.sql)
      const { error: aErr } = await supabase.rpc('accept_invite', { token })
      if (aErr) throw aErr
      nav('/client')
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setMsg(t((err as any)?.message ?? 'Join failed.'))
    } finally {
      setBusy(false)
    }
  }

  const joinAsMe = async () => {
    setMsg('')
    setBusy(true)
    const { error } = await supabase.rpc('accept_invite', { token })
    setBusy(false)
    if (error) setMsg(t(error.message))
    else nav('/client')
  }

  const logout = async () => {
    await supabase.auth.signOut()
    setMeEmail('')
    setMsg('')
  }

  const firstName = coachName.split(' ')[0] || t('your coach')

  // the code from the email logs them in here; then the invite is accepted like after a normal join
  const afterCode = async () => {
    const { error } = await supabase.rpc('accept_invite', { token })
    if (error) throw error
    nav('/client')
  }
  if (sent) return <CheckEmail email={email} invite loginTo={`/login?next=/join/${token}`} onBack={() => setSent(false)} onVerified={afterCode} />

  return (
    <AuthScreen
      top={
        <div>
      <div className="flex items-center gap-3.5">
        <Avatar name={coachName || t('Coach')} size={56} />
        <div>
          <p className={`text-sm ${boardMut}`}>{t('Your coach')}</p>
          <p className="text-lg font-extrabold">{coachName || '…'}</p>
          {reviews.length >= 3 && (
            <p className="mt-0.5 flex items-center gap-1.5 text-sm font-bold">
              <StarRow n={1} /> {average(reviews).toFixed(1)} <span className={`font-semibold ${boardMut}`}>· {t('{n} reviews', { n: reviews.length })}</span>
            </p>
          )}
        </div>
      </div>
      <h1 className="big mt-5 text-[34px]">
        {coachName ? t('{name} invited you to train together', { name: firstName }) : t('You are invited to train together')}
      </h1>
      <ul className="mt-4 flex flex-col gap-2.5 text-[15px]">
        {[t('Workouts with short videos'), t('Your progress in one place'), t('Chat with {name} any time', { name: firstName })].map((item) => (
          <li key={item} className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ok text-white">
              <Icon name="check" className="h-3.5 w-3.5" strokeWidth={3} />
            </span>
            {item}
          </li>
        ))}
      </ul>
      </div>
      }
    >
      {meEmail ? (
        <div className="mt-6 flex flex-1 flex-col gap-3.5">
          <p className="text-[15px] text-mut">
            {t('You are logged in as')} <span className="font-bold text-ink">{meEmail}</span>.
          </p>
          {msg && <p className={errorBox}>{msg}</p>}
          <div className="flex-1" />
          <button type="button" onClick={joinAsMe} disabled={busy || !coachName} className={btn}>
            {busy ? t('Joining…') : t('Join {name}', { name: firstName })}
          </button>
          <button type="button" onClick={logout} className="h-11 text-[15px] font-bold text-mut">
            {t('Not you? Log out')}
          </button>
        </div>
      ) : (
        <>
          <form onSubmit={join} className="mt-6 flex flex-1 flex-col gap-3.5">
            <div>
              <label htmlFor="join-name" className={label}>{t('Your name')}</label>
              <input id="join-name" className={input} required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={t('Full name')} />
            </div>
            <div>
              <label htmlFor="join-email" className={label}>{t('Email')}</label>
              <input id="join-email" className={input} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('you@mail.com')} />
            </div>
            <div>
              <label htmlFor="join-password" className={label}>{t('Password')}</label>
              <input id="join-password" className={input} type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('8+ characters, letters and a number')} />
            </div>
            {msg && <p className={errorBox}>{msg}</p>}
            <div className="flex-1" />
            <Checkbox checked={agreed} onChange={setAgreed}>
              {t('I agree to the')} <Link to="/terms" className="font-bold text-ink underline">{t('terms')}</Link> {t('and the')} <Link to="/privacy" className="font-bold text-ink underline">{t('privacy policy')}</Link>
              {t(', and to my weight, photos and food logs being kept for my coaching.')}
            </Checkbox>
            <button disabled={busy} className={btn}>{busy ? t('Joining…') : t('Join and start')}</button>
          </form>
          <p className="mt-4 text-center text-[15px] text-mut">
            {t('Have an account?')} <Link to={`/login?next=/join/${token}`} className={link}>{t('Log in')}</Link>
          </p>
        </>
      )}
      {reviews.length >= 3 && (
        <div className="mt-6 flex flex-col gap-3">
          <ReviewsBlock rows={reviews} coachName={coachName} max={3} />
        </div>
      )}
      <div className="mt-4"><LangSwitch /></div>
    </AuthScreen>
  )
}
