import { useEffect, useState } from 'react'
import { LEGAL } from '../lib/legal'
import { useNavigate } from 'react-router-dom'
import { disablePush } from '../lib/push'
import { currentUser, supabase } from '../lib/supabase'
import { btn, btnSecondary, card, errorBox, label, link, pillOff, pillOn } from '../styles'
import { AuthScreen } from '../ui'
import { t } from '../lib/i18n'
import CoachQuestions from './CoachQuestions'
import { answersError, type CoachAnswers, emptyAnswers, hasCertificate } from '../lib/coachApply'
import { HEARD_FROM } from '../lib/source'

// A new coach waits here until the admin approves the account (41_approve_coaches.sql).
// The database also refuses their clients, programs and exercises until then.
export default function CoachWaiting({ status }: { status: string }) {
  const nav = useNavigate()
  const logout = async () => {
    await disablePush()
    await supabase.auth.signOut()
    nav('/login')
  }
  const rejected = status === 'rejected'
  // coaches who signed up before the questions existed answer them here
  const [answered, setAnswered] = useState<boolean | null>(null)
  // first name for the greeting, and whether the 14-day trial applies (billing switch)
  const [name, setName] = useState('')
  const [trial, setTrial] = useState(false)
  const [answers, setAnswers] = useState<CoachAnswers>(emptyAnswers)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  // "How did you hear about PockFit?" moved here from the sign-up form (2026-11-22); asked only when the
  // app could not tell on its own (112_new_coach_alert.sql → set_my_came_from)
  const [askHeard, setAskHeard] = useState(false)
  const [heard, setHeard] = useState<string | null>(null)
  useEffect(() => {
    const run = async () => {
      const uid = (await currentUser())?.id
      const [{ data }, { data: p }, { data: billing }] = await Promise.all([
        supabase.from('coach_applications').select('experience').eq('user_id', uid ?? '').maybeSingle(),
        supabase.from('profiles').select('full_name,came_from').eq('id', uid ?? '').maybeSingle(),
        supabase.rpc('is_feature_on', { feature_key: 'billing' }),
      ])
      setAnswered(!!(data as { experience: string | null } | null)?.experience)
      const prof = p as { full_name: string | null; came_from: string | null } | null
      setName((prof?.full_name ?? '').trim().split(' ')[0])
      setAskHeard(!!prof && !prof.came_from)
      setTrial(billing === true)
    }
    run()
  }, [])
  const send = async () => {
    const missing = answersError(answers)
    if (missing) return setErr(missing)
    setBusy(true)
    setErr('')
    const { error } = await supabase.rpc('submit_coach_application', {
      experience: answers.experience, has_certificate: hasCertificate(answers), certificate: answers.certificate, social_link: answers.social, phone: null,
    })
    setBusy(false)
    if (error) return setErr(t('Could not save:') + ' ' + error.message)
    setAnswered(true)
  }
  const pickHeard = async (v: string) => {
    setHeard(v)
    await supabase.rpc('set_my_came_from', { v })
  }
  const hello = name ? t('Hello, {name}!', { name }) : t('Hello!')
  const mail = `mailto:${LEGAL.email}?subject=${encodeURIComponent(t('PockFit coach account'))}`
  const questions = !rejected && answered === false && (
    <div className={`${card} flex flex-col gap-3`}>
      <p className="font-extrabold">{t('A few questions about your coaching')}</p>
      <CoachQuestions value={answers} onChange={setAnswers} />
      {err && <p className={errorBox}>{err}</p>}
      <button type="button" disabled={busy} onClick={send} className={btn}>{busy ? t('Saving…') : t('Send answers')}</button>
    </div>
  )

  return (
    <AuthScreen
      top={
        <div className="flex flex-col gap-3">
          <div aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-white/10 text-[28px]">{rejected ? '🙏' : '🎉'}</div>
          <h1 className="big text-[30px] leading-tight">{rejected ? t('We could not approve it this time') : hello}</h1>
          <p className="text-[15px] text-hero-mut">
            {rejected
              ? (name ? t('Sorry, {name}. We could not confirm your coach account yet.', { name }) : t('Sorry. We could not confirm your coach account yet.'))
              : t('Your application is in. Almost there.')}
          </p>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        {rejected ? (
          <>
            <div className={`${card} flex flex-col gap-2`}>
              <p className="font-extrabold">{t('Common reasons')}</p>
              <p className="text-sm text-mut">• {t("We couldn't see that you work as a coach (a link or a certificate)")}</p>
              <p className="text-sm text-mut">• {t('The answers were not complete')}</p>
            </div>
            <div className="flex flex-col gap-1 rounded-[16px] bg-sec-soft p-4">
              <p className="font-extrabold text-sec-ink">{t('Think it is a mistake?')}</p>
              <p className="text-sm">{t('Write to us and we will look again. Share your Instagram or certificate.')}</p>
            </div>
            <a href={mail} className={btn}>{t('Write to us: {email}', { email: LEGAL.email })}</a>
          </>
        ) : (
          <>
            {questions}
            <ol className={`${card} flex flex-col gap-3`}>
              {[t('Account created'), t('Email confirmed')].map((s) => (
                <li key={s} className="flex items-center gap-3">
                  <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-ok text-sm font-extrabold text-white">✓</span>
                  <span className="text-[15px]">{s}</span>
                </li>
              ))}
              <li className="flex items-start gap-3">
                <span aria-hidden="true" className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-pri text-sm font-extrabold text-on-pri">3</span>
                <span className="text-[15px]"><b>{t('We are checking your application')}</b><span className="block text-sm text-mut">{t('Usually within 1 hour')}</span></span>
              </li>
            </ol>
            {askHeard && (
              <div role="group" aria-labelledby="cw-heard" className={card}>
                <p id="cw-heard" className={label}>{t('How did you hear about PockFit? (optional)')}</p>
                <div className="flex flex-wrap gap-2">
                  {HEARD_FROM.map(([v, l]) => (
                    <button key={v} type="button" aria-pressed={heard === v} disabled={!!heard} onClick={() => pickHeard(v)} className={heard === v ? pillOn : pillOff}>
                      {t(l)}
                    </button>
                  ))}
                </div>
                {heard && <p className="mt-2 text-sm text-ok-ink">{t('Thanks!')}</p>}
              </div>
            )}
            <div className="flex flex-col gap-2 rounded-[16px] bg-sec-soft p-4">
              <p className="font-extrabold text-sec-ink">{t('After approval:')}</p>
              <p className="text-sm">👥 {t('Invite clients with one link')}</p>
              <p className="text-sm">📋 {t('Build programs and nutrition goals')}</p>
              {trial && <p className="text-sm">🎁 {t('14 days free, no card needed')}</p>}
            </div>
          </>
        )}
        <button type="button" onClick={() => window.location.reload()} className={btnSecondary}>{t('Check again')}</button>
        <p className="text-center text-sm text-mut">
          {!rejected && <>{t('Questions?')} <a href={mail} className={`${link} underline`}>{LEGAL.email}</a> · </>}
          <button type="button" onClick={logout} className="font-bold text-mut">{t('Log out')}</button>
        </p>
      </div>
    </AuthScreen>
  )
}
