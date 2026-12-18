import { themeIcon } from '../lib/theme'
import { useEffect, useState } from 'react'
import { LEGAL } from '../lib/legal'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { setRememberLogin, supabase } from '../lib/supabase'
import { boardMut, btn, errorBox, infoBox, input, label, link } from '../styles'
import { lang, setLang, t } from '../lib/i18n'
import { useRussianOption } from '../lib/features'
import { IN_STORE_APP } from '../lib/native'
import { CardLogos } from '../CardLogos'
import { Checkbox, Icon, Loading, AuthScreen } from '../ui'
import CheckEmail from './CheckEmail'

export default function Login() {
  const ruOn = useRussianOption()
  const nav = useNavigate()
  // come back to an invite link after logging in (only /join/ links, never other sites)
  const [params] = useSearchParams()
  const next = params.get('next') ?? ''
  const backToJoin = /^\/join\/[A-Za-z0-9]+$/.test(next) ? next : ''
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [remember, setRemember] = useState(true)
  const [showPw, setShowPw] = useState(false)
  // already logged in on this phone (Remember me): skip this page; the Home Screen app always opens here
  const [checking, setChecking] = useState(true)
  // email never confirmed (2026-12-12): a fresh code is sent and the code screen opens here
  const [needCode, setNeedCode] = useState(false)

  // where to go once logged in: the admin panel, back to an invite link, or the coach / trainee home
  const goHome = async (userId: string) => {
    const { data: profile, error: pErr } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .single()
    if (pErr || !profile) throw new Error(t('Account found but no profile. Try signup again.'))
    // the admin account always opens the admin panel (40_admin_access.sql)
    const { data: admin, error: aErr } = await supabase.rpc('is_admin')
    // no answer (bad connection): don't guess, or the admin could land on the trainee screens
    if (aErr) throw new Error(t('Could not connect. Check your internet and try again.'))
    if (admin === true) return nav('/admin', { replace: true })
    if (backToJoin) return nav(backToJoin, { replace: true })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    nav((profile as any).role === 'coach' ? '/coach' : '/client', { replace: true })
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const id = data.session?.user.id
      try {
        if (id) return await goHome(id)
      } catch { /* no profile: show the form */ }
      setChecking(false)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      setRememberLogin(remember)
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      const userId = data.session?.user.id
      if (!userId) throw new Error(t('Login failed. Try again.'))
      await goHome(userId)
    } catch (err: unknown) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const raw = (err as any)?.message ?? ''
      // the admin blocked this account (43_block_accounts.sql)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const code = (err as any)?.code ?? ''
      if (code === 'email_not_confirmed' || /not confirmed/i.test(raw)) {
        // a new code (the old one is valid only 1 hour); the password was right, so this is the owner
        await supabase.auth.resend({ type: 'signup', email: email.trim() }).catch(() => {})
        setNeedCode(true)
        return
      }
      const msg = code === 'user_banned' || /banned/i.test(raw) ? t('This account is blocked. If you think this is a mistake, write to us.')
        // "Confirm email" is on in Supabase (2026-11-19): the email link wasn't tapped yet
        : code === 'email_not_confirmed' || /not confirmed/i.test(raw) ? t('Confirm your email first: open the email from PockFit and tap the button. Check spam too.')
        // the same words for a wrong email and a wrong password (doesn't tell which emails have an account)
        : code === 'invalid_credentials' || /invalid login/i.test(raw) ? t('Wrong email or password.')
        : raw || t('Login failed. Try again.')
      setError(msg)
    } finally {
      setBusy(false)
    }
  }

  const reset = async () => {
    if (!email) return setError(t('Type your email first, then click forgot.'))
    // the email link opens the new-password page (address must be in Supabase Redirect URLs). The store app
    // runs at capacitor://localhost, which is not allowed there: Supabase then fell back to the landing page
    // (2026-12-14), so the app and any other unknown address always use the live site.
    const web = !IN_STORE_APP && /^https:\/\/(www\.)?pockfit\.ge$|^https:\/\/coach-app-seven-theta\.vercel\.app$/.test(window.location.origin)
    const base = web ? window.location.origin : 'https://www.pockfit.ge'
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${base}/reset-password` })
    if (error) setError(error.message)
    else setError(t('Password reset email sent. Check your inbox.'))
  }

  const isInfo = error === t('Password reset email sent. Check your inbox.')
  if (needCode) {
    return (
      <CheckEmail
        email={email.trim()}
        loginTo="/login"
        onBack={() => setNeedCode(false)}
        onVerified={async () => {
          const { data } = await supabase.auth.getSession()
          if (data.session) await goHome(data.session.user.id)
        }}
      />
    )
  }
  if (checking) return <div className="mx-auto min-h-dvh max-w-md bg-page px-4 pt-6"><Loading /></div>

  return (
    <AuthScreen
      top={
        // a soft orange and purple glow behind the top, faded out before the card's corners (no seam), like the landing page (Giorgi, 2026-11-22: the page
        // looked cheap; mock-up marketing/login-food-mockup.png). Skin colours, no new hex.
        <div
          className="-mx-6 -mt-8 overflow-hidden px-6 pt-8"
          style={{ backgroundImage: 'radial-gradient(260px 200px at 100% 0%, color-mix(in srgb, var(--color-pri) 40%, transparent), transparent), radial-gradient(220px 150px at 0% 30%, color-mix(in srgb, var(--color-sec) 34%, transparent), transparent)' }}
        >
          <div className="flex items-center justify-between gap-3">
            {/* the PockFit logo: the pocket app icon + "Pock" white + "Fit" in the main colour (2026-11-11) */}
            <div role="img" aria-label="PockFit" className="flex items-center gap-2.5">
              <img src={themeIcon()} alt="" aria-hidden="true" width={40} height={40} className="h-10 w-10 rounded-[11px]" />
              <span aria-hidden="true" className="big text-[26px] text-white">Pock<span className="text-pri">Fit</span></span>
            </div>
            {/* the language, small, at the top (was a big switch at the bottom) */}
            <div role="group" aria-label="Language / ენა" className="flex rounded-full bg-white/10 p-1 text-[12px] font-extrabold">
              {(ruOn || lang === 'ru' ? (['en', 'ka', 'ru'] as const) : (['en', 'ka'] as const)).map((l) => (
                <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => lang !== l && setLang(l)} className={`h-8 min-h-0 rounded-full px-3 ${lang === l ? 'bg-white text-ink' : 'text-hero-mut'}`}>
                  {l === 'en' ? 'EN' : l === 'ka' ? 'ქა' : 'RU'}
                </button>
              ))}
            </div>
          </div>
          <h1 className="big mt-10 text-[34px] leading-[1.15]">{t('Welcome back')}</h1>
          <p className={`mt-2 text-base ${boardMut}`}>{t('Whole fitness in your pocket.')}</p>
        </div>
      }
    >
      <form onSubmit={login} className="flex flex-col gap-4">
        <div>
          <label htmlFor="login-email" className={label}>{t('Email')}</label>
          <div className="relative">
            <Icon name="mail" className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-mut" />
            <input id="login-email" className={`${input} pl-11`} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('you@mail.com')} />
          </div>
        </div>
        <div>
          <label htmlFor="login-password" className={label}>{t('Password')}</label>
          <div className="relative">
            <Icon name="lock" className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-mut" />
            <input id="login-password" className={`${input} pl-11 pr-12`} type={showPw ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('Your password')} />
            <button type="button" onClick={() => setShowPw(!showPw)} aria-label={showPw ? t('Hide password') : t('Show password')} aria-pressed={showPw} className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-mut">
              <Icon name={showPw ? 'eyeOff' : 'eye'} className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <Checkbox checked={remember} onChange={setRemember}>{t('Remember me')}</Checkbox>
            <button type="button" onClick={reset} className={`${link} min-h-11 text-sm`}>{t('Forgot password?')}</button>
          </div>
        </div>
        {error && <p className={isInfo ? infoBox : errorBox}>{error}</p>}
        <button disabled={busy} className={btn}>{busy ? t('Logging in…') : t('Log in')}</button>
        <div className="flex items-center gap-3 text-[13px] text-mut">
          <span className="h-px flex-1 bg-line2" />
          {t('New here?')}
          <span className="h-px flex-1 bg-line2" />
        </div>
        {/* a second big button instead of a small link */}
        <Link to="/signup" className="flex h-[50px] w-full items-center justify-center rounded-[12px] border-2 border-ink text-[15px] font-bold text-ink">{t('Create an account')}</Link>
      </form>
      <div className="flex-1" />
      {/* the links in small text, all shown (Giorgi, 2026-11-22) */}
      <p className="mt-8 text-center text-[13px] leading-relaxed text-mut">
        <a href={`mailto:${LEGAL.email}`} className="underline">{LEGAL.email}</a>
        {' · '}<Link to="/terms" className="underline">{t('Terms')}</Link>
        {' · '}<Link to="/privacy" className="underline">{t('Privacy')}</Link>
        {' · '}<Link to="/refund" className="underline">{t('Refunds')}</Link>
        {' · '}<Link to="/cookies" className="underline">{t('Cookies')}</Link>
        {!IN_STORE_APP && <>{' · '}<Link to="/prices" className="underline">{t('Prices')}</Link></>}
      </p>
      {/* Visa and Mastercard (Flitt / TBC want them on the site; not in the store app, like the legal pages) */}
      {!IN_STORE_APP && <CardLogos className="mt-3 self-center" />}
    </AuthScreen>
  )
}
