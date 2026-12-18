import { supabase } from './supabase'
import { IN_STORE_APP, apiUrl } from './native'

// Phone notifications (#6). public/sw.js shows them; api/push.js sends them.
// The public key is meant to be public; its private half lives only in Vercel (VAPID_PRIVATE_KEY).
const VAPID_PUBLIC_KEY = 'BFl66nL32KkAoKT_9_kHco1MHkhqkxkvrZm2QMdqyEttNzSax7yH9Qj0jKDxg2SbAurMysDVQ5hNej4tSV6WuAc'

export type PushState = 'unsupported' | 'home-screen' | 'blocked' | 'off' | 'on'

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

// the store app's own phone notifications (src/lib/nativePush.ts); loaded only inside the store app
const native = () => import('./nativePush')

export function registerServiceWorker() {
  // the store app uses the phone's own notifications, not the website's service worker
  if (IN_STORE_APP) {
    native().then((n) => n.nativeStart()).catch(() => { /* notifications just stay off */ })
    return
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { /* notifications just stay off */ })
}

export async function pushState(): Promise<PushState> {
  if (IN_STORE_APP) return (await native()).nativeState()
  // iPhone only allows notifications for apps opened from the Home Screen
  if (isIos() && !isInstalled()) return 'home-screen'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'on' : 'off'
}

function keyBytes(base64url: string) {
  const s = atob(base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4))
  return Uint8Array.from(s, (ch) => ch.charCodeAt(0))
}

export async function enablePush(): Promise<PushState> {
  if (IN_STORE_APP) return (await native()).nativeEnable()
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const reg = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }))
  const j = sub.toJSON()
  const { error } = await supabase.rpc('save_push_subscription', { p_endpoint: sub.endpoint, p_p256dh: j.keys?.p256dh ?? '', p_auth: j.keys?.auth ?? '' })
  if (error) throw error
  return 'on'
}

// also used on log out, so the next person on this phone doesn't get the old account's notifications
export async function disablePush() {
  if (IN_STORE_APP) return (await native()).nativeDisable()
  if (!('serviceWorker' in navigator)) return
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

// after saving a chat message: ask the server to notify the other person (fire and forget)
export async function notifyMessage(messageId: string) {
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return
    await fetch(apiUrl('/api/push'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message_id: messageId }),
      keepalive: true,
    })
  } catch { /* the message is saved; only the notification is missed */ }
}
