import { themeIcon } from '../lib/theme'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { btn, btnSecondary, errorBox, input, link } from '../styles'
import { AuthScreen } from '../ui'

// After sign-up with "Confirm email" on in Supabase (2026-11-19): the whole screen says what to do next,
// instead of a line under the form. Used by Sign up and by the invite link (Join).
// 2026-12-12 (Giorgi): the email carries an 8-digit code ({{ .Token }}, supabase/email-templates/confirm-signup.html)
// typed here, so the person stays in the same browser / app and is logged in at once (the old button often
// lagged, and from Instagram's browser it opened another browser that had to log in again). The button
// in the email still works as a fallback.
const CODE_LEN = 8 // Supabase → Auth → Email → "Email OTP length" (8 on Coach-app-EU)
export default function CheckEmail({ email, coach = false, loginTo, onBack, onVerified }: {
  email: string; coach?: boolean; invite?: boolean; loginTo: string; onBack: () => void // invite: kept for Join, same screen now
  // runs once the code is right and the person is logged in (Sign up: open the app; Join: accept the invite)
  onVerified?: () => Promise<void> | void
}) {
  const [code, setCode] = useState('')
  const [checking, setChecking] = useState(false)
  const [codeErr, setCodeErr] = useState('')
  const verify = async (value: string) => {
    if (checking || value.length < CODE_LEN) return
    setChecking(true)
    setCodeErr('')
    const { data, error } = await supabase.auth.verifyOtp({ email: email.trim(), token: value, type: 'email' })
    if (error || !data.session) {
      setChecking(false)
      setCodeErr(/expired/i.test(error?.message ?? '') ? t('This code has expired. Tap "Send again" for a new one.') : t('Wrong code. Check the email and try again.'))
      return
    }
    try {
      await onVerified?.()
    } catch (e) {
      setCodeErr(t((e as Error)?.message ?? 'Something went wrong. Try again.'))
    } finally {
      setChecking(false)
    }
  }
  const typed = (raw: string) => {
    const v = raw.replace(/\D/g, '').slice(0, 8)
    setCode(v)
    setCodeErr('')
    if (v.length === CODE_LEN) verify(v)
  }

  // "Send again" waits 60 s between tries (Supabase also limits how often)
  const [wait, setWait] = useState(60)
  const [note, setNote] = useState('')
  useEffect(() => {
    if (wait <= 0) return
    const id = setTimeout(() => setWait((s) => s - 1), 1000)
    return () => clearTimeout(id)
  }, [wait])

  const resend = async () => {
    setNote('')
    const { error } = await supabase.auth.resend({ type: 'signup', email })
    setWait(60)
    setNote(error ? t('Could not send. Try again in a minute.') : t('Sent again. Check your inbox and spam.'))
  }

  const gmail = /@(gmail|googlemail)\.com$/i.test(email.trim())
  const steps = [
    t('Open the email from PockFit'),
    t('Type the {n}-digit code here', { n: CODE_LEN }),
    ...(coach ? [t('We check your application (usually within 24 hours)')] : []),
  ]

  return (
    <AuthScreen
      top={
        <div className="flex flex-col gap-5">
          <div role="img" aria-label="PockFit" className="flex items-center gap-2.5">
            <img src={themeIcon()} alt="" aria-hidden="true" width={40} height={40} className="h-10 w-10 rounded-[11px]" />
            <span aria-hidden="true" className="big text-[22px] text-white">Pock<span className="text-pri">Fit</span></span>
          </div>
          <div aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-[20px] bg-white/10 text-[34px]">✉️</div>
          <div>
            <h1 className="big text-[32px] leading-tight">{t('Check your email')}</h1>
            <p className="mt-2 text-[15px] text-hero-mut">{t('We sent an email to:')}</p>
            <p className="mt-1 break-all text-[17px] font-extrabold">{email}</p>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <ol className="sk-card flex flex-col gap-3 rounded-[16px] bg-card p-4">
          {steps.map((s, i) => (
            <li key={s} className="flex gap-3">
              <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-pri-soft text-sm font-extrabold text-pri-ink">{i + 1}</span>
              <span className="pt-0.5 text-[15px]">{s}</span>
            </li>
          ))}
        </ol>
        <form onSubmit={(e) => { e.preventDefault(); verify(code) }} className="flex flex-col gap-2">
          <label htmlFor="signup-code" className="text-sm font-semibold text-ink">{t('Code from the email')}</label>
          <input
            id="signup-code"
            value={code}
            onChange={(e) => typed(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            placeholder={'•'.repeat(CODE_LEN)}
            aria-invalid={!!codeErr}
            className={`${input} text-center text-[26px] font-extrabold tracking-[0.4em]`}
          />
          {codeErr && <p role="alert" className={errorBox}>{codeErr}</p>}
          <button type="submit" disabled={checking || code.length < CODE_LEN} className={btn}>
            {checking ? t('Checking…') : t('Confirm')}
          </button>
        </form>
        {gmail && <a href="https://mail.google.com/mail/u/0/#inbox" target="_blank" rel="noopener noreferrer" className={btn}>{t('Open Gmail')}</a>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={wait > 0} onClick={resend} className={`${btnSecondary} px-2 text-sm`}>
            {wait > 0 ? t('Send again in {s}', { s: `0:${String(wait).padStart(2, '0')}` }) : t('Send again')}
          </button>
          <Link to={loginTo} className={`${btnSecondary} px-2 text-sm`}>{t('Log in')}</Link>
        </div>
        {note && <p role="status" className="text-center text-sm font-semibold text-ok-ink">{note}</p>}
        <p className="text-center text-sm text-mut">
          {t('Tapped the button in the email instead? Then just log in.')}<br />
          {t("Can't find it? Check spam and Promotions.")}<br />
          {t('Wrong email?')} <button type="button" onClick={onBack} className={`${link} underline`}>{t('Change')}</button>
        </p>
      </div>
    </AuthScreen>
  )
}
