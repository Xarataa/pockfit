import { isWeakPasswordError, passwordProblem, weakPasswordText } from '../lib/password'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { setRememberLogin, supabase } from '../lib/supabase'
import { LEGAL } from '../lib/legal'
import { boardMut, btn, card, errorBox, input, label, link, pillOff, pillOn } from '../styles'
import { Checkbox, Icon, LangSwitch, Segmented, AuthScreen } from '../ui'
import { t } from '../lib/i18n'
import CoachQuestions from './CoachQuestions'
import CheckEmail from './CheckEmail'
import OpenInBrowser from './OpenInBrowser'
import { answersError, type CoachAnswers, emptyAnswers, hasCertificate } from '../lib/coachApply'
import { HEARD_FROM, cameWithInvite, sourceForSignup } from '../lib/source'

export default function Signup() {
  const nav = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // the landing page's "I'm a trainee" card opens /signup?as=client with the trainee form ready (Giorgi, 2026-11-21);
  // anything else starts on the coach form as before. A waitlist invite always switches to coach (below).
  const [params] = useSearchParams()
  const [role, setRole] = useState<'coach' | 'client'>(() => (params.get('as') === 'client' ? 'client' : 'coach'))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // the age rule and the Terms / Privacy (health data) consent, both required (legal pages)
  const [oldEnough, setOldEnough] = useState(false)
  const [agreed, setAgreed] = useState(false)
  // a new coach's answers for the admin (41_approve_coaches.sql)
  const [answers, setAnswers] = useState<CoachAnswers>(emptyAnswers)
  // "How did you hear about PockFit?" (optional; not asked after a coach's invite link). Coaches answer it on
  // the waiting screen since 2026-11-22, so their form stays short.
  const [heard, setHeard] = useState<string | null>(null)
  const [noInvite] = useState(() => !cameWithInvite())
  const askHeard = noInvite && role === 'client'
  // sign-up done, the email link not tapped yet ("Confirm email" on): the check-your-email screen
  const [sent, setSent] = useState(false)
  // a personal invite from the waitlist (107_waitlist_invites.sql): name + email filled in, email locked,
  // no coach questions, approved at once with the trial and 20% off for life
  const invite = params.get('invite') ?? ''
  const [invited, setInvited] = useState<{ email: string } | null>(null)
  const [inviteBad, setInviteBad] = useState(false)
  useEffect(() => {
    if (invite.length < 32) return
    supabase.rpc('invite_info', { p_token: invite }).then(({ data }) => {
      const r = (data as { full_name: string; email: string }[] | null)?.[0]
      if (!r) return setInviteBad(true)
      setInvited({ email: r.email })
      setEmail(r.email)
      setFullName(r.full_name)
      setRole('coach')
    })
  }, [invite])

  const signup = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (fullName.trim().length < 2) throw new Error(t('Please type your full name.'))
      const pw = passwordProblem(password)
      if (pw) throw new Error(pw)
      const missing = role === 'coach' && !invited ? answersError(answers) : null
      if (missing) throw new Error(missing)
      if (role === 'client' && !oldEnough) throw new Error(t('You must be {age} or older to use the app.', { age: LEGAL.minAge }))
      if (!agreed) throw new Error(t('Please accept the terms and the privacy policy.'))
      // when and which version they accepted, kept with the account as proof of consent
      const consent = { terms_accepted_at: new Date().toISOString(), terms_version: LEGAL.updated }
      // where they came from (98_came_from.sql): saved once with the new account
      const from = sourceForSignup(heard)
      const came = from ? { came_from: from } : {}
      setRememberLogin(true)
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: role === 'coach'
            ? { full_name: fullName.trim(), role, ...(invited ? { waitlist_invite: invite } : {}), experience: answers.experience, has_certificate: String(hasCertificate(answers)), certificate: answers.certificate.trim(), social_link: answers.social.trim(), ...consent, ...came }
            : { full_name: fullName.trim(), role, age_confirmed: 'true', ...consent, ...came },
        },
      })
      if (error) throw isWeakPasswordError(error) ? new Error(weakPasswordText()) : error
      // If email confirm is ON, there is no session yet
      if (!data.session) {
        setSent(true)
        return
      }
      nav(role === 'coach' ? '/coach' : '/client')
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setError((err as any)?.message ?? t('Signup failed. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  if (sent) return <CheckEmail email={email} coach={role === 'coach'} loginTo="/login" onBack={() => setSent(false)} onVerified={() => nav(role === 'coach' ? '/coach' : '/client')} />

  return (
    <AuthScreen
      top={
        <>
      <Link to="/login" aria-label={t('Back to log in')} className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-white/10 text-white">
        <Icon name="back" className="h-5 w-5" />
      </Link>
      
      <div>
        <h1 className="big text-[36px]">{role === 'client' && !invited ? t('Start for free') : t('Create your account')}</h1>
        <p className={`mt-2 text-base ${boardMut}`}>
          {role === 'client' && !invited
            ? t('Workouts, food and progress in one place. Free for trainees.')
            : t('{days} days free for coaches, no card needed. Takes a minute.', { days: LEGAL.trialDays })}
        </p>
      </div>
      </>
      }
    >
      <form onSubmit={signup} className="mt-6 flex flex-1 flex-col gap-4">
        <OpenInBrowser kind="note" />
        {invited && (
          <div className="flex flex-col gap-1 rounded-[14px] bg-sec-soft p-3 text-sm text-sec-ink">
            <b>{t('🎉 Waitlist offer')}</b>
            <span>{t('Instant approval · {days} days free · 20% off for life', { days: LEGAL.trialDays })}</span>
          </div>
        )}
        {inviteBad && <p className={errorBox}>{t('This invite link has expired or was already used. You can still sign up below.')}</p>}
        {!invited && <Segmented
          options={[
            { value: 'coach', label: t("I'm a coach") },
            { value: 'client', label: t("I'm a trainee") },
          ]}
          value={role}
          onChange={setRole}
        />}
        <div>
          <label htmlFor="su-name" className={label}>{t('Full name')}</label>
          <input id="su-name" className={input} required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={t('Your name')} />
        </div>
        <div>
          <label htmlFor="su-email" className={label}>{t('Email')}</label>
          <input id="su-email" className={`${input} ${invited ? 'bg-field text-mut' : ''}`} type="email" required readOnly={!!invited} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('you@mail.com')} />
        </div>
        <div>
          <label htmlFor="su-password" className={label}>{t('Password')}</label>
          <input id="su-password" className={input} type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('8+ characters, letters and a number')} />
        </div>
        {role === 'coach' && !invited && (
          <div className={`${card} flex flex-col gap-4`}>
            <div className="flex items-start gap-2.5">
              <span aria-hidden="true" className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-ok text-xs font-extrabold text-white">✓</span>
              <p className="text-sm leading-snug"><b>{t('Only real coaches are on PockFit.')}</b> <span className="text-mut">{t("We'll look at your page, usually within 1 hour.")}</span></p>
            </div>
            <CoachQuestions value={answers} onChange={setAnswers} />
          </div>
        )}
        {askHeard && (
          <div role="group" aria-labelledby="su-heard" className="flex flex-col border-t border-line pt-4">
            <p id="su-heard" className={label}>{t('How did you hear about PockFit? (optional)')}</p>
            <div className="flex flex-wrap gap-2">
              {HEARD_FROM.map(([v, l]) => (
                <button key={v} type="button" aria-pressed={heard === v} onClick={() => setHeard(heard === v ? null : v)} className={heard === v ? pillOn : pillOff}>
                  {t(l)}
                </button>
              ))}
            </div>
          </div>
        )}
        {error && <p className={errorBox}>{error}</p>}
        <div className="flex-1" />
        <div className="flex flex-col gap-3">
          {role === 'client' && (
            <Checkbox checked={oldEnough} onChange={setOldEnough}>{t("I'm {age} or older", { age: LEGAL.minAge })}</Checkbox>
          )}
          <Checkbox checked={agreed} onChange={setAgreed}>
            {t('I agree to the')} <Link to="/terms" className="font-bold text-ink underline">{t('terms')}</Link> {t('and the')} <Link to="/privacy" className="font-bold text-ink underline">{t('privacy policy')}</Link>
            {role === 'client' ? t(', and to my weight, photos and food logs being kept for my coaching.') : '.'}
          </Checkbox>
        </div>
        <button disabled={busy} className={btn}>{busy ? t('Creating account…') : t('Create account')}</button>
      </form>
      <p className="mt-4 text-center text-[15px] text-mut">
        {t('Already have one?')} <Link to="/login" className={link}>{t('Log in')}</Link>
      </p>
      <div className="mt-3"><LangSwitch /></div>
    </AuthScreen>
  )
}
