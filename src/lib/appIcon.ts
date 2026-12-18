import { IN_STORE_APP } from './native'

// Store app (iPhone): the home-screen icon follows the look (Giorgi, 2026-11-27; skins 2026-12-05). A skin
// (Bold sticker, Retro gym) wins over the colour theme. The native part is AppIconPlugin in
// ios/App/App/AppDelegate.swift; the extra icons are AppIcon-<Name> in Assets.xcassets. iOS shows its own short
// "icon changed" note. On Android and the website nothing happens (no such plugin there, the error is ignored).
// Reads the choices from the phone (localStorage 'skin' and 'theme') so skin.ts and theme.ts need not import each other.
export function iconLook(): string {
  try {
    const skin = localStorage.getItem('skin')
    if (skin === 'sticker' || skin === 'retro') return skin
    return localStorage.getItem('theme') || 'sunset'
  } catch {
    return 'sunset'
  }
}

export function syncAppIcon() {
  if (!IN_STORE_APP) return
  const id = iconLook()
  const name = id === 'sunset' ? null : `AppIcon-${id[0].toUpperCase()}${id.slice(1)}`
  import('@capacitor/core')
    .then(({ registerPlugin }) => registerPlugin<{ setIcon(o: { name: string | null }): Promise<{ changed: boolean }> }>('AppIcon').setIcon({ name }))
    // the icon just stays as it is if the change fails (the test alert of builds 5-6 is gone, 2026-11-29)
    .catch(() => {})
}
