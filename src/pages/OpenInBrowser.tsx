import { useState } from 'react'
import { t } from '../lib/i18n'
import { IN_STORE_APP } from '../lib/native'

// Instagram / Facebook open links in their own small browser: no saved emails or passwords, so
// people leave sign-up "for later" (Giorgi, 2026-11-22: 18 opened sign-up from Instagram, 0 finished).
// This asks them to open PockFit in their real browser (mock-up https://claude.ai/artifact/DeWAYHPNqUo4VxCYroop4F).
// iPhone: a website can't open Safari by itself, so we show the two taps (··· → Open in external browser).
// Android: one tap opens the same page in Chrome (intent link; falls back to the same page).
// Never shown in normal Safari / Chrome or in the App Store / Google Play app. ✕ hides it until the
// page is opened again (sessionStorage, so it also stays hidden when going from the landing to sign-up).

const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
const IN_APP_BROWSER = !IN_STORE_APP && /Instagram|FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|Threads/i.test(ua)
const ANDROID = /Android/i.test(ua)
const KEY = 'pockfitInAppHidden'

function openInChrome() {
  const here = window.location.href
  const { host, pathname, search, hash } = window.location
  window.location.href = `intent://${host}${pathname}${search}${hash}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(here)};end`
}

export default function OpenInBrowser({ kind }: { kind: 'bar' | 'note' }) {
  const [hidden, setHidden] = useState(() => {
    try { return sessionStorage.getItem(KEY) === '1' } catch { return false }
  })
  if (!IN_APP_BROWSER || hidden) return null
  const hide = () => {
    setHidden(true)
    try { sessionStorage.setItem(KEY, '1') } catch { /* private mode: hidden for this page only */ }
  }
  const close = (
    <button type="button" onClick={hide} aria-label={t('Close')} className="-mr-1 -mt-1 flex h-9 w-9 flex-none items-center justify-center rounded-full text-[15px] font-bold opacity-70">✕</button>
  )
  const steps = <>{t('At the top, tap')} <b>···</b> → <b>“Open in external browser”</b></>
  const openBtn = (
    <button type="button" onClick={openInChrome} className="flex-none rounded-[12px] bg-ink px-3 py-2 text-[13px] font-extrabold text-white">{t('Open')} ↗</button>
  )

  if (kind === 'bar') {
    return (
      <div className="mx-auto max-w-6xl px-3 pt-3">
        <div role="note" className="flex items-start gap-2 rounded-[16px] bg-pri p-3 text-ink">
          <span aria-hidden="true" className="text-lg leading-none">↗</span>
          <p className="min-w-0 flex-1 text-[13px] leading-snug">
            <b className="block text-[14px]">{ANDROID ? t('Open in Chrome') : t("Open in your browser, it's easier")}</b>
            {ANDROID ? t('Signing up is easier there.') : steps}
          </p>
          {ANDROID && openBtn}
          {close}
        </div>
      </div>
    )
  }
  return (
    <div role="note" className="flex items-start gap-2 rounded-[14px] bg-sec-soft p-3 text-ink">
      <p className="min-w-0 flex-1 text-[13px] leading-snug">
        <b className="block text-sec-ink">{t("You're inside Instagram or Facebook")}</b>
        {t('In your browser, your email and password fill in by themselves.')} {!ANDROID && steps}
      </p>
      {ANDROID && openBtn}
      {close}
    </div>
  )
}
