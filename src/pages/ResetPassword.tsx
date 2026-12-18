import { themeIcon } from '../lib/theme'
import { isWeakPasswordError, passwordProblem, weakPasswordText } from '../lib/password'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { boardMut, btn, errorBox, input, label, link } from '../styles'
import { AuthScreen } from '../ui'
import { t } from '../lib/i18n'

// The "reset password" email link opens this page. Supabase reads the link and signs the
// person in for this one step; then they choose a new password.
export default function ResetPassword() {
  const nav = useNavigate()
  const [ready, setReady] = useState(false)
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    // a used or expired link comes back with an error in the address
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search)
    const linkError = params.get('error_description')
    if (linkError) setError(`${t('This link does not work any more. Ask for a new one on the log-in page.')} (${linkError})`)
    // the iPhone app opens the link after it started, so Supabase did not read the address itself:
    // sign in with the link's tokens here (2026-12-14)
    const access = params.get('access_token')
    const refresh = params.get('refresh_token')
    if (access && refresh) {
      supabase.auth.setSession({ access_token: access, refresh_token: refresh }).then(({ data, error: e }) => {
        if (data.session) setReady(true)
        else if (e) setError(t('This link does not work any more. Ask for a new one on the log-in page.'))
      })
    }
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) setReady(true)
    })
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true)
    })
    // no session after a few seconds: the link was not valid
    const timer = setTimeout(() => {
      supabase.auth.getSession().then(({ data }) => {
        if (!data.session && !linkError) setError(t('This link does not work any more. Ask for a new one on the log-in page.'))
      })
    }, 4000)
    return () => {
      sub.subscription.unsubscribe()
      clearTimeout(timer)
    }
  }, [])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const pw = passwordProblem(password)
    if (pw) return setError(pw)
    if (password !== again) return setError(t('The two passwords are not the same.'))
    setBusy(true)
    const { data, error: upErr } = await supabase.auth.updateUser({ password })
    if (upErr) {
      setBusy(false)
      return setError(isWeakPasswordError(upErr) ? weakPasswordText() : upErr.message)
    }
    const uid = data.user?.id
    const { data: p } = await supabase.from('profiles').select('role').eq('id', uid ?? '').maybeSingle()
    setBusy(false)
    nav((p as { role?: string } | null)?.role === 'coach' ? '/coach' : '/client')
  }

  return (
    <AuthScreen
      top={
        <div>
        {/* the PockFit logo: the pocket app icon + "Pock" white + "Fit" in the main colour (2026-11-11) */}
        <div role="img" aria-label="PockFit" className="flex items-center gap-2.5">
          <img src={themeIcon()} alt="" aria-hidden="true" width={40} height={40} className="h-10 w-10 rounded-[11px]" />
          <span aria-hidden="true" className="big text-[26px] text-white">Pock<span className="text-pri">Fit</span></span>
        </div>
        <h1 className="big mt-8 text-[46px]">{t('New password')}</h1>
        <p className={`mt-2 text-base ${boardMut}`}>{t('Choose a new password for your account.')}</p>
      </div>
      }
    >
      <form onSubmit={save} className="mt-8 flex flex-col gap-4">
        <div>
          <label htmlFor="rp-new" className={label}>{t('New password')}</label>
          <input id="rp-new" className={input} type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('8+ characters, letters and a number')} />
        </div>
        <div>
          <label htmlFor="rp-again" className={label}>{t('Type it again')}</label>
          <input id="rp-again" className={input} type="password" required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </div>
        {error && <p className={errorBox}>{error}</p>}
        <button disabled={busy || !ready} className={btn}>{busy ? 'Saving…' : ready || error ? t('Save new password') : t('Checking your link…')}</button>
      </form>
      <div className="flex-1" />
      <p className="mt-10 text-center text-[15px] text-mut">
        <Link to="/login" className={link}>{t('Back to log in')}</Link>
      </p>
    </AuthScreen>
  )
}
