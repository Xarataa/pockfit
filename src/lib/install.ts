import { IN_STORE_APP } from './native'
import { isInstalled, isIos } from './push'

// "Install the app" (Home Screen). Android / Chrome / Edge send a beforeinstallprompt event we keep and
// fire when the person taps Install; on iPhone the banner sends people to the App Store app instead.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let saved: InstallEvent | null = null
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((f) => f())

// called once at start (main.tsx): the event comes early, before any screen is shown
export function listenForInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    saved = e as InstallEvent
    tell()
  })
  window.addEventListener('appinstalled', () => {
    saved = null
    tell()
  })
}

export function onInstallChange(f: () => void) {
  listeners.add(f)
  return () => { listeners.delete(f) }
}

// PockFit on the App Store (no country in the link, so it opens in the visitor's own store)
export const APP_STORE_URL = 'https://apps.apple.com/app/id6838762030'

// 'prompt' = we can show the browser's install window; 'ios' = App Store button; null = nothing to show
export function installMode(): 'prompt' | 'ios' | null {
  if (IN_STORE_APP || isInstalled()) return null // the store app is already installed
  if (saved) return 'prompt'
  // iPhone / iPad: the real App Store app
  if (isIos()) return 'ios'
  return null
}

export async function promptInstall() {
  if (!saved) return false
  const e = saved
  saved = null
  await e.prompt()
  const { outcome } = await e.userChoice
  tell()
  return outcome === 'accepted'
}

// "Not now": hidden for 14 days on this phone (just a convenience; if storage is blocked it shows again)
const KEY = 'install-banner-hidden-until'
export function bannerHidden() {
  try {
    return Number(localStorage.getItem(KEY) || 0) > Date.now()
  } catch {
    return false
  }
}
export function hideBanner() {
  try {
    localStorage.setItem(KEY, String(Date.now() + 14 * 24 * 60 * 60 * 1000))
  } catch {
    /* fine */
  }
}
