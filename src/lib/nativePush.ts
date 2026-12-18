import { Capacitor } from '@capacitor/core'
import { PushNotifications, type Token } from '@capacitor/push-notifications'
import { App } from '@capacitor/app'
import { supabase } from './supabase'

// Phone notifications inside the App Store / Google Play app (111_device_tokens.sql). Loaded only in
// the store app (src/lib/push.ts imports it on demand), so the website never downloads this file.
// iPhone gives an APNs token, Android an FCM token; api/_push.js sends to both.

const KEY = 'nativePushToken'
const platform = () => (Capacitor.getPlatform() === 'ios' ? 'ios' : 'android')

const saved = () => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}
const remember = (token: string | null) => {
  try {
    if (token) localStorage.setItem(KEY, token)
    else localStorage.removeItem(KEY)
  } catch { /* private mode: the token is simply asked for again */ }
}

// the phone gives the token through an event; wait for it (or the error) after register()
function nextToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    const done: { remove: () => Promise<void> }[] = []
    const stop = () => done.forEach((h) => h.remove())
    PushNotifications.addListener('registration', (t: Token) => {
      stop()
      resolve(t.value)
    }).then((h) => done.push(h))
    PushNotifications.addListener('registrationError', (e) => {
      stop()
      reject(new Error(e.error))
    }).then((h) => done.push(h))
    setTimeout(() => {
      stop()
      reject(new Error('No answer from the phone'))
    }, 15000)
  })
}

async function registerAndSave(): Promise<void> {
  const tokenP = nextToken()
  await PushNotifications.register()
  const token = await tokenP
  const { error } = await supabase.rpc('save_device_token', { p_token: token, p_platform: platform() })
  if (error) throw error
  remember(token)
}

export async function nativeState(): Promise<'blocked' | 'off' | 'on'> {
  const p = await PushNotifications.checkPermissions()
  if (p.receive === 'denied') return 'blocked'
  return p.receive === 'granted' && saved() ? 'on' : 'off'
}

export async function nativeEnable(): Promise<'blocked' | 'off' | 'on'> {
  let p = await PushNotifications.checkPermissions()
  if (p.receive !== 'granted') p = await PushNotifications.requestPermissions()
  if (p.receive !== 'granted') return p.receive === 'denied' ? 'blocked' : 'off'
  await registerAndSave()
  return 'on'
}

// also on log out, so the next person on this phone doesn't get the old account's notifications
export async function nativeDisable(): Promise<void> {
  const token = saved()
  if (token) await supabase.from('device_tokens').delete().eq('token', token)
  remember(null)
  await PushNotifications.unregister().catch(() => {})
}

// at app start: a tapped notification opens its screen, and a phone that had notifications on sends
// its (maybe new) token again
// open an in-app screen ('/client/home'); only paths inside the app, never another site
function openPath(url: string) {
  if (url.startsWith('/') && !url.startsWith('//')) {
    window.history.pushState({}, '', url)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }
}
// a www.pockfit.ge link tapped on the iPhone (email, chat, notes) opens here when the app is installed
// (universal links, 2026-12-12: public/.well-known/apple-app-site-association + App.entitlements)
function openLink(raw: string) {
  try {
    const u = new URL(raw)
    if (!/^(www\.)?pockfit\.ge$/i.test(u.hostname)) return
    // a password-reset link carries its sign-in tokens after # (kept, the new-password screen reads them)
    if (/[#&]type=recovery/.test(u.hash)) return openPath('/reset-password' + u.hash)
    if (u.pathname === '/' || u.pathname === '') return // the app opens at its own start screen
    openPath(u.pathname + u.search)
  } catch { /* not a link we know */ }
}

export function nativeStart() {
  PushNotifications.addListener('pushNotificationActionPerformed', (a) => {
    openPath(String((a.notification.data as { url?: unknown } | undefined)?.url ?? ''))
  })
  App.addListener('appUrlOpen', (e) => openLink(e.url))
  // the app was closed and a link started it
  App.getLaunchUrl().then((l) => l?.url && openLink(l.url)).catch(() => {})
  if (saved()) {
    PushNotifications.checkPermissions()
      .then((p) => (p.receive === 'granted' ? registerAndSave() : nativeDisable()))
      .catch(() => { /* try again next time the app opens */ })
  }
}

// Apple's "Allow notifications?" question can be shown only once; true while it has not been shown yet
export async function nativeCanAsk(): Promise<boolean> {
  const p = await PushNotifications.checkPermissions()
  return p.receive === 'prompt' || p.receive === 'prompt-with-rationale'
}
