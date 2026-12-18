import { myFeatures } from './features'
import { currentUser, supabase } from './supabase'
import { syncAppIcon } from './appIcon'

// Skins (Update 2, Plates & Shop, 70_plates.sql): a whole new look on top of the app. The look lives in
// src/skins/*.css under :root[data-skin]; its fonts and CSS load only when someone uses that skin.
// Coaches pick any skin free; clients buy them with Plates. The choice is saved in profiles.ui_skin
// (set_my_skin) and kept on the phone so the app opens in the right look.

export type SkinId = 'normal' | 'sticker' | 'retro'

export const SKINS: { id: SkinId; item: string | null; name: string }[] = [
  { id: 'normal', item: null, name: 'Normal' },
  { id: 'sticker', item: 'skin_bold_sticker', name: 'Bold sticker' },
  { id: 'retro', item: 'skin_retro_gym', name: 'Retro gym' },
]

export const skinOfItem = (item: string | null | undefined): SkinId => SKINS.find((s) => s.item === item)?.id ?? 'normal'

const LOAD: Record<Exclude<SkinId, 'normal'>, () => Promise<unknown>> = {
  sticker: () => import('../skins/sticker'),
  retro: () => import('../skins/retro'),
}
// the phone's status bar takes the colour of the skin's top part
const TOP: Record<Exclude<SkinId, 'normal'>, string> = { sticker: '#F6F0E2', retro: '#F4E8D3' }

export function getSkin(): SkinId {
  try {
    const v = localStorage.getItem('skin')
    return v === 'sticker' || v === 'retro' ? v : 'normal'
  } catch {
    return 'normal'
  }
}

let normalTop: string | null = null

export async function applySkin(id: SkinId) {
  const root = document.documentElement
  const meta = document.querySelector('meta[name="theme-color"]')
  if (id === 'normal') {
    delete root.dataset.skin
    if (normalTop) meta?.setAttribute('content', normalTop)
    return
  }
  try {
    await LOAD[id]()
  } catch {
    return // offline and not loaded yet: stay in the normal look
  }
  normalTop ??= meta?.getAttribute('content') ?? null
  root.dataset.skin = id
  meta?.setAttribute('content', TOP[id])
}

export function setSkin(id: SkinId) {
  try {
    localStorage.setItem('skin', id)
  } catch { /* private mode */ }
  // the iPhone home-screen icon follows the skin (lib/appIcon.ts)
  syncAppIcon()
  return applySkin(id)
}

// after login: the saved skin from the account (Normal while the Plates switch is off for this person)
export async function syncSkin() {
  const user = await currentUser()
  if (!user) return
  const on = await myFeatures()
  let id: SkinId = 'normal'
  if (on.has('plates')) {
    const { data } = await supabase.from('profiles').select('ui_skin').eq('id', user.id).maybeSingle()
    id = skinOfItem((data as { ui_skin?: string | null } | null)?.ui_skin)
  }
  if (id !== getSkin()) await setSkin(id)
}
