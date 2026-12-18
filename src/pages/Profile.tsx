import { useEffect, useRef, useState } from 'react'
import { LEGAL } from '../lib/legal'
import { useKept } from '../lib/kept'
import { Link, useNavigate } from 'react-router-dom'
import { deleteMyAccount, exportMyData } from '../lib/account'
import { avatarUrl, currentUser, supabase } from '../lib/supabase'
import { btn, btnSecondary, btnSmall, card, errorBox, hint, input, label, list, row, textarea } from '../styles'
import { Avatar, BottomSheet, Icon, LangSwitch, Screen, Switch, ThemePicker, TopBack } from '../ui'
import { t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import { getSkin } from '../lib/skin'
import SkinPicker from './SkinPicker'
import { MyAppRatingRow } from './AppRating'
import { disablePush, enablePush, pushState, type PushState } from '../lib/push'
import { useBilling } from '../lib/billing'
import { IN_STORE_APP } from '../lib/native'
import { APP_STORE_URL } from '../lib/install'

// Profile → Notifications: on/off for this phone, or why it can't be turned on here
function NotifyRow() {
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    pushState().then(setState).catch(() => setState('unsupported'))
  }, [])


  const toggle = async (on: boolean) => {
    setBusy(true)
    setErr('')
    try {
      if (on) setState(await enablePush())
      else {
        await disablePush()
        setState('off')
      }
    } catch (x) {
      setErr(t('Could not change notifications. Check your connection and try again.') + ' (' + (x instanceof Error ? x.message : (x as { message?: string })?.message ?? String(x)) + ')')
    } finally {
      setBusy(false)
    }
  }

  const note =
    state === 'home-screen' ? t('On iPhone, notifications work in the PockFit app from the App Store. Download it and turn this on there.')
    : state === 'blocked' ? t('Notifications are blocked for this app. Allow them in your phone settings, then come back.')
    : state === 'unsupported' ? t('This browser can\'t show notifications.')
    : t('New messages on this phone.')

  return (
    <div className={`${row} flex-col items-stretch gap-1`}>
      <div className="flex items-center gap-3">
        <span className="flex-1">{t('Notifications')}</span>
        {(state === 'on' || state === 'off') && (
          <span className={busy ? 'opacity-40' : ''}>
            <Switch on={state === 'on'} onChange={(v) => !busy && toggle(v)} label={t('Notifications')} />
          </span>
        )}
      </div>
      <span className="text-sm text-mut">{note}{state === 'home-screen' && <> <a href={APP_STORE_URL} target="_blank" rel="noopener" className="font-bold text-pri-ink underline">{t('Open the App Store')}</a></>}</span>
      {err && <span className="text-sm font-semibold text-pri-ink">{err}</span>}
    </div>
  )
}

// Profile → Emails (trainees, 141_trainee_emails.sql): the day-2 / day-5 reminders and the Monday summary
function EmailTipsRow() {
  // null = loading or before SQL 141 runs (then the row stays hidden)
  const [on, setOn] = useState<boolean | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    currentUser().then(async (u) => {
      if (!u) return
      const { data, error } = await supabase.from('profiles').select('tips_emails').eq('id', u.id).maybeSingle()
      if (!error && data) setOn((data as { tips_emails: boolean }).tips_emails)
    })
  }, [])
  if (on === null) return null
  const toggle = async (v: boolean) => {
    setOn(v)
    setErr('')
    const u = await currentUser()
    const { error } = u ? await supabase.from('profiles').update({ tips_emails: v }).eq('id', u.id) : { error: true }
    if (error) {
      setOn(!v)
      setErr(t('Could not save. Check net and try again.'))
    }
  }
  return (
    <div className={`${row} flex-col items-stretch gap-1`}>
      <div className="flex items-center gap-3">
        <span className="flex-1">{t('Emails')}</span>
        <Switch on={on} onChange={toggle} label={t('Emails')} />
      </div>
      <span className="text-sm text-mut">{t('Your week in numbers on Mondays and a reminder when you skip a few days.')}</span>
      {err && <span className="text-sm font-semibold text-pri-ink">{err}</span>}
    </div>
  )
}

const HEADLINE_MAX = 80
const BIO_MAX = 1000
const CERTS_MAX = 20

// shrink a photo to a small square JPEG (about 50-100 KB) so uploads and views stay cheap
async function squareJpeg(file: File, size = 512): Promise<Blob> {
  const img = await createImageBitmap(file)
  const side = Math.min(img.width, img.height)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(t('Could not read this photo.'))
  ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size)
  img.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t('Could not read this photo.')))), 'image/jpeg', 0.85),
  )
}

// the editable profile fields as one string, to see if anything changed since the last save
const snap = (n: string, h: string, b: string, c: string[]) => JSON.stringify([n.trim(), h.trim(), b.trim(), c])

export default function Profile() {
  const nav = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [uid, setUid] = useKept('Profile.Profile.uid', '')
  const [name, setName] = useKept('Profile.Profile.name', '')
  const [role, setRole] = useKept('Profile.Profile.role', '')
  const [email, setEmail] = useKept('Profile.Profile.email', '')
  const [headline, setHeadline] = useKept('Profile.Profile.headline', '')
  const [bio, setBio] = useKept('Profile.Profile.bio', '')
  const [certs, setCerts] = useKept<string[]>('Profile.Profile.certs', [])
  const [newCert, setNewCert] = useState('')
  const [photoPath, setPhotoPath] = useKept<string | null>('Profile.Profile.photoPath', null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [delOpen, setDelOpen] = useState(false)
  const [delTyped, setDelTyped] = useState('')
  const [delBusy, setDelBusy] = useState(false)
  const [delErr, setDelErr] = useState('')
  // unsaved changes: leaving warns first (Giorgi, 2026-11-16). savedSnap = what was last loaded or saved.
  const [savedSnap, setSavedSnap] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [leaveTo, setLeaveTo] = useState<string | null>(null)
  // which section is open (kept when coming back from Billing, Preview…)
  const [tab, setTab] = useKept<'profile' | 'app' | 'other'>('Profile.Profile.tab', 'profile')

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.auth.getSession()
      const user = data.session?.user
      if (!user) return nav('/login')
      setUid(user.id)
      setEmail(user.email ?? '')
      const { data: p } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pr = p as any
      if (pr) {
        setName(pr.full_name ?? '')
        setRole(pr.role ?? '')
        setHeadline(pr.headline ?? '')
        setBio(pr.bio ?? '')
        setCerts(pr.certificates ?? [])
        setPhotoPath(pr.avatar_path ?? null)
        setSavedSnap(snap(pr.full_name ?? '', pr.headline ?? '', pr.bio ?? '', pr.certificates ?? []))
        setLoaded(true)
      }
    }
    load()
  }, [nav])

  const isCoach = role === 'coach'
  const bill = useBilling()
  const platesOn = useFeature('plates')
  const marketOn = useFeature('marketplace')
  const [skinNow, setSkinNow] = useState(getSkin())

  const dirty = loaded && (snap(name, headline, bio, certs) !== savedSnap || newCert.trim() !== '')
  useEffect(() => {
    if (!dirty) return
    // a link anywhere on the screen (back, bottom tabs, legal pages…): ask first
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || a.origin !== location.origin || e.ctrlKey || e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      setLeaveTo(a.pathname + a.search)
    }
    // closing the tab or reloading
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    document.addEventListener('click', onClick, true)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [dirty])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    await doSave()
  }
  const doSave = async () => {
    setBusy(true)
    setMsg('')
    setErr('')
    // a certificate typed but not added yet still counts
    const pending = newCert.trim()
    const allCerts = pending && !certs.includes(pending) ? [...certs, pending].slice(0, CERTS_MAX) : certs
    const fields = isCoach
      ? { full_name: name.trim(), headline: headline.trim(), bio: bio.trim(), certificates: allCerts }
      : { full_name: name.trim() }
    const { error } = await supabase.from('profiles').update(fields).eq('id', uid)
    setBusy(false)
    if (error) {
      setErr(t('Could not save:') + ' ' + error.message)
      return false
    }
    setMsg(t('Saved.'))
    setCerts(allCerts)
    setNewCert('')
    setSavedSnap(snap(name, headline, bio, allCerts))
    return true
  }

  const addCert = () => {
    const c = newCert.trim()
    if (!c || certs.includes(c) || certs.length >= CERTS_MAX) return
    setCerts([...certs, c])
    setNewCert('')
    setMsg('')
  }

  const removeCert = (c: string) => {
    setCerts(certs.filter((x) => x !== c))
    setMsg('')
  }

  // the photo saves right away, so a new upload never sits unused
  const pickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPhotoBusy(true)
    setMsg('')
    setErr('')
    try {
      const blob = await squareJpeg(file)
      const path = `${uid}/avatar-${Date.now()}.jpg`
      const { error: upErr } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' })
      if (upErr) throw new Error(upErr.message)
      const { error: dbErr } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', uid)
      if (dbErr) {
        await supabase.storage.from('avatars').remove([path])
        throw new Error(dbErr.message)
      }
      if (photoPath) await supabase.storage.from('avatars').remove([photoPath])
      setPhotoPath(path)
      setMsg(t('Photo saved.'))
    } catch (x) {
      setErr(t('Could not save the photo:') + ' ' + (x instanceof Error ? x.message : String(x)))
    } finally {
      setPhotoBusy(false)
    }
  }

  const removePhoto = async () => {
    if (!photoPath) return
    setPhotoBusy(true)
    setMsg('')
    setErr('')
    const { error } = await supabase.from('profiles').update({ avatar_path: null }).eq('id', uid)
    if (error) setErr(t('Could not remove the photo:') + ' ' + error.message)
    else {
      await supabase.storage.from('avatars').remove([photoPath])
      setPhotoPath(null)
    }
    setPhotoBusy(false)
  }

  const download = async () => {
    setExporting(true)
    setErr('')
    try {
      await exportMyData()
    } catch (x) {
      setErr(t('Could not make the file:') + ' ' + (x instanceof Error ? x.message : String(x)))
    } finally {
      setExporting(false)
    }
  }

  const removeAccount = async () => {
    setDelBusy(true)
    setDelErr('')
    try {
      await deleteMyAccount(role)
      nav('/login')
    } catch (x) {
      setDelErr(t('Could not delete:') + ' ' + (x instanceof Error ? x.message : String(x)))
      setDelBusy(false)
    }
  }

  const logout = async () => {
    // stop this phone's notifications first (needs the login to delete the saved phone)
    await disablePush().catch(() => {})
    await supabase.auth.signOut()
    nav('/login')
  }

  const home = role === 'client' ? '/client' : '/coach'

  return (
    <form onSubmit={save} className="flex flex-1 flex-col">
      {leaveTo && (
        <BottomSheet title={t('Not saved')} sub={t('You have changes in your profile. Save them before you go?')} onClose={() => setLeaveTo(null)}>
          <div className="flex flex-col gap-2">
            {err && <p className={errorBox}>{err}</p>}
            <button type="button" disabled={busy} onClick={async () => { const to = leaveTo; if (await doSave()) { setLeaveTo(null); nav(to) } }} className={btn}>
              {busy ? t('Saving…') : t('Save')}
            </button>
            <button type="button" onClick={() => { const to = leaveTo; setLoaded(false); setLeaveTo(null); nav(to) }} className={btnSecondary}>
              {t('Leave without saving')}
            </button>
            <button type="button" onClick={() => setLeaveTo(null)} className="h-11 text-sm font-bold text-mut">{t('Stay')}</button>
          </div>
        </BottomSheet>
      )}
      <Screen
        top={
          <>
            <TopBack
              to={home}
              right={
                // only where there is something to type, or while changes are not saved yet
                tab === 'profile' || dirty ? (
                  <button disabled={busy} className="h-11 rounded-[12px] bg-pri px-5 text-[15px] font-bold text-on-pri disabled:bg-field disabled:text-mut">
                    {busy ? t('Saving…') : t('Save')}
                  </button>
                ) : undefined
              }
            />
            <div className="mt-5 flex items-center gap-4">
        {role ? (
          <>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={photoBusy}
              aria-label={photoPath ? t('Change photo') : t('Add photo')}
              className="relative flex-none rounded-[26px] disabled:opacity-60"
            >
              <Avatar name={name || email || '?'} size={84} src={avatarUrl(photoPath)} />
              <span className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-hero bg-pri text-on-pri">
                <Icon name="camera" className="h-4 w-4" />
              </span>
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickPhoto} />
            <div className="hidden">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={photoBusy} className="font-extrabold text-pri">
                {photoBusy ? t('Saving photo…') : photoPath ? t('Change photo') : t('Add photo')}
              </button>
              {photoPath && !photoBusy && (
                <button type="button" onClick={removePhoto} className="font-bold text-hero-mut">
                  {t('Remove')}
                </button>
              )}
            </div>
          </>
        ) : (
          <Avatar name={name || email || '?'} size={84} />
        )}
              <div className="min-w-0">
                <p className="big text-[24px]">{t('Profile')}</p>
                {role && <span className="mt-1.5 inline-block rounded-[8px] bg-white/12 px-2.5 py-1 text-xs font-bold">{role === 'coach' ? t('Coach') : t('Trainee')}</span>}
                {role && (
                  <div className="mt-1 flex items-center gap-4 text-sm">
                    <button type="button" onClick={() => fileRef.current?.click()} disabled={photoBusy} className="min-h-9 font-bold text-pri">
                      {photoBusy ? t('Saving photo…') : photoPath ? t('Change photo') : t('Add photo')}
                    </button>
                    {photoPath && !photoBusy && (
                      <button type="button" onClick={removePhoto} className="min-h-9 font-semibold text-hero-mut">{t('Remove')}</button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        }
      >
      {err && <p className={errorBox}>{err}</p>}

      {/* three sections instead of one long page (Giorgi, 2026-11-22; mock-up marketing/profile-today-mockup.png) */}
      <div role="tablist" aria-label={t('Profile')} className="grid grid-cols-3 rounded-[14px] bg-field p-1 text-center text-[14px] font-extrabold">
        {([['profile', 'Profile'], ['app', 'App'], ['other', 'Other']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`h-10 rounded-[11px] ${tab === k ? 'bg-card text-ink shadow-sm' : 'text-mut'}`}>{t(l)}</button>
        ))}
      </div>

      {tab === 'profile' && (
        <>
          <div className={card}>
            <label htmlFor="profile-name" className={label}>{t('Name')}</label>
            <input id="profile-name" className={input} value={name} onChange={(e) => setName(e.target.value)} />
            {msg && <p className="mt-2 text-sm font-semibold text-ok-ink">{msg}</p>}
          </div>

          <div className={list}>
            <div className={row}>
              <span className="flex-1">{t('Email')}</span>
              <span className="truncate text-sm text-mut">{email}</span>
            </div>
          </div>

          {isCoach && (
            <>
              <div className={`${card} flex flex-col gap-4`}>
                <p className={hint}>{t('Your clients see this when they tap your name.')}</p>
                <div>
                  <label htmlFor="profile-headline" className={label}>{t('Headline')}</label>
                  <input
                    id="profile-headline"
                    className={input}
                    placeholder={t('e.g. Strength and fitness coach, Tbilisi')}
                    maxLength={HEADLINE_MAX}
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="profile-bio" className={label}>{t('About you')}</label>
                  <textarea
                    id="profile-bio"
                    className={`${textarea} min-h-32`}
                    placeholder={t('How you coach, your experience, who you help.')}
                    maxLength={BIO_MAX}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                  />
                  <p className="mt-1 text-right text-xs text-mut">{bio.length}/{BIO_MAX}</p>
                </div>
              </div>

              <div className={card}>
                <label htmlFor="profile-cert" className={label}>{t('Certificates')}</label>
                {certs.length > 0 && (
                  <ul className="mb-3 flex flex-col gap-2">
                    {certs.map((c) => (
                      <li key={c} className="flex items-center gap-2 rounded-[14px] bg-field py-1 pl-4 pr-1">
                        <span className="flex-1 break-words text-sm font-semibold">{c}</span>
                        <button
                          type="button"
                          aria-label={t('Remove {name}', { name: c })}
                          onClick={() => removeCert(c)}
                          className="flex h-10 w-10 flex-none items-center justify-center rounded-full text-mut"
                        >
                          <Icon name="x" className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {certs.length < CERTS_MAX && (
                  <div className="flex items-center gap-2">
                    <input
                      id="profile-cert"
                      className={input}
                      placeholder={t('e.g. NASM Certified Personal Trainer')}
                      maxLength={120}
                      value={newCert}
                      onChange={(e) => setNewCert(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addCert()
                        }
                      }}
                    />
                    <button type="button" onClick={addCert} className={`${btnSmall} h-12 px-4`}>
                      {t('Add')}
                    </button>
                  </div>
                )}
                <p className="mt-2 text-xs text-mut">{t('Tap Save at the top when you are done.')}</p>
              </div>

              <Link to="/coach/settings/preview" className={`${card} flex items-center gap-3 font-extrabold`}>
                <Icon name="users" className="h-5 w-5 text-sec" />
                <span className="flex-1">{t('See how clients see you')}</span>
                <Icon name="next" className="h-5 w-5 text-mut" />
              </Link>
              {marketOn && (
                <Link to="/coach/settings/marketplace" className={`${card} flex items-center gap-3 font-extrabold`}>
                  <Icon name="search" className="h-5 w-5 text-sec" />
                  <span className="flex-1">{t('Marketplace: Find a coach listing')}</span>
                  <Icon name="next" className="h-5 w-5 text-mut" />
                </Link>
              )}
            </>
          )}

        </>
      )}

      {tab === 'app' && (
        <div className={list}>
          <div className={row}>
            <span className="flex-1">{t('Language')}</span>
            <LangSwitch />
          </div>
          <NotifyRow />
          {role === 'client' && <EmailTipsRow />}
          {platesOn && (
            <div className={`${row} flex-col items-stretch`}>
              <span>{t('Skin')}</span>
              <SkinPicker isCoach={isCoach} onChange={setSkinNow} />
            </div>
          )}
          <div className={`${row} flex-col items-stretch`}>
            <span>{t('Colours')}</span>
            {skinNow === 'normal' ? <ThemePicker /> : <span className="text-[13px] text-mut">{t('Your skin has its own colours. Pick Normal to use these.')}</span>}
          </div>
          {role === 'client' && (
            <Link to="/client/history" className={row}>
              <span className="flex-1">{t('My workouts')}</span>
              <Icon name="next" className="h-5 w-5 text-mut" />
            </Link>
          )}
          {role === 'client' && platesOn && (
            <Link to="/client/plates" className={row}>
              <span className="flex-1">🏋️ {t('Plates and shop')}</span>
              <Icon name="next" className="h-5 w-5 text-mut" />
            </Link>
          )}
          {/* Billing: plan, trial, level (billing step 3; only while the 'billing' switch is on for this coach) */}
          {bill && (
            <Link to="/coach/settings/billing" className={row}>
              <span className="flex-1">{IN_STORE_APP ? t('My plan') : t('Billing')}</span>
              <Icon name="next" className="h-5 w-5 text-mut" />
            </Link>
          )}
          {isCoach && !IN_STORE_APP && (
            <Link to="/prices" className={row}>
              <span className="flex-1">{t('Prices')}</span>
              <Icon name="next" className="h-5 w-5 text-mut" />
            </Link>
          )}
        </div>
      )}

      {tab === 'other' && (
        <>
          <div className={list}>
            <MyAppRatingRow />
            <a href={`mailto:${LEGAL.email}`} className={row}>
              <span className="flex-1">{t('Help and support')}</span>
              <span className="text-sm text-mut">{LEGAL.email}</span>
            </a>
            <Link to="/terms" className={row}>
              <span className="flex-1">{t('Terms of use')}</span>
              <Icon name="next" className="h-5 w-5 text-mut" />
            </Link>
            <Link to="/privacy" className={row}>
              <span className="flex-1">{t('Privacy and data')}</span>
              <Icon name="next" className="h-5 w-5 text-mut" />
            </Link>
            {isCoach && (
              <Link to="/refund" className={row}>
                <span className="flex-1">{t('Trial and refunds')}</span>
                <Icon name="next" className="h-5 w-5 text-mut" />
              </Link>
            )}
            <Link to="/reset-password" className={row}>
              <span className="flex-1">{t('Change password')}</span>
              <Icon name="next" className="h-5 w-5 text-mut" />
            </Link>
            <button type="button" onClick={download} disabled={exporting} className={`${row} w-full text-left`}>
              <span className="flex-1">{exporting ? t('Preparing your file…') : t('Download my data')}</span>
              <Icon name="down" className="h-5 w-5 text-mut" />
            </button>
            <button type="button" onClick={logout} className={`${row} w-full text-left font-extrabold`}>
              {t('Log out')}
            </button>
          </div>

          {!delOpen ? (
            <button type="button" onClick={() => setDelOpen(true)} className="h-11 text-sm font-bold text-danger">
              {t('Delete my account')}
            </button>
          ) : (
            <div className={`${card} flex flex-col gap-3`}>
              <p className="font-extrabold text-danger">{t('Delete your account for good?')}</p>
              <p className={hint}>
                {isCoach
                  ? t('This deletes your account, programs, exercises and videos, your calendar, and all your clients’ records with you (workouts, weights, photos, food log, messages). Your clients keep their accounts, with no coach. This can’t be undone.')
                  : t('This deletes your account and everything in it: workouts, weights, photos, food log and messages with your coach. This can’t be undone.')}
              </p>
              <p className={hint}>Tip: tap &quot;Download my data&quot; first to keep a copy.</p>
              <div>
                <label htmlFor="profile-del" className={label}>{t('Type DELETE to confirm')}</label>
                <input id="profile-del" className={input} value={delTyped} onChange={(e) => setDelTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" />
              </div>
              {delErr && <p className={errorBox}>{delErr}</p>}
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => { setDelOpen(false); setDelTyped(''); setDelErr('') }} className={btnSecondary}>{t('Cancel')}</button>
                <button
                  type="button"
                  onClick={removeAccount}
                  disabled={delBusy || delTyped.trim().toUpperCase() !== 'DELETE'}
                  className="flex h-11 items-center justify-center rounded-[14px] bg-danger px-4 font-extrabold text-white disabled:opacity-40"
                >
                  {delBusy ? t('Deleting…') : t('Delete account')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
      </Screen>
    </form>
  )
}
