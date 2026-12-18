import { iconLook, syncAppIcon } from './appIcon'
// Colour palettes (Profile → Colours). The colours live in index.css under [data-theme];
// the choice is saved on this phone, like the language, and switches at once.
export type ThemeId = 'sunset' | 'ocean' | 'forest' | 'berry' | 'lime' | 'red'

// name, top colour (the dark top part of each screen, also the phone status bar), page colour and the two colours shown in the picker
export const THEMES: { id: ThemeId; name: string; top: string; page: string; a: string; b: string }[] = [
  { id: 'sunset', name: 'Sunset', top: '#1E1633', page: '#FFF6F1', a: '#FF5A3C', b: '#6C4DF6' },
  { id: 'ocean', name: 'Ocean', top: '#0F2233', page: '#F2F8FB', a: '#22A6CF', b: '#3B5BDB' },
  { id: 'forest', name: 'Forest', top: '#17261C', page: '#F4F8F2', a: '#5CC46F', b: '#D97A0B' },
  { id: 'berry', name: 'Berry', top: '#2A1426', page: '#FCF4F8', a: '#F2609F', b: '#7C3AED' },
  { id: 'lime', name: 'Lime', top: '#18181B', page: '#F5F5F2', a: '#C6F135', b: '#2563EB' },
  { id: 'red', name: 'Red', top: '#141414', page: '#F7F4F4', a: '#D90429', b: '#141414' },
]

export function getTheme(): ThemeId {
  try {
    const saved = localStorage.getItem('theme')
    if (THEMES.some((x) => x.id === saved)) return saved as ThemeId
  } catch { /* private mode: default */ }
  return 'sunset'
}

// browser-tab and Home Screen icon: the PockFit pocket icon, the same in every palette (2026-11-11; the old
// coral "C" icons were drawn per palette). An icon already on a Home Screen stays as it was until it is re-added.
function setIcons(_id: ThemeId) {
  const tab = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  const home = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
  if (!tab || !home) return
  tab.href = '/icon-192.png'
  home.href = '/apple-touch-icon.png'
}

export function applyTheme(id: ThemeId) {
  const root = document.documentElement
  if (id === 'sunset') delete root.dataset.theme
  else root.dataset.theme = id
  // the screens start with the dark top part, so the status bar takes that colour
  const top = THEMES.find((x) => x.id === id)?.top
  if (top) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', top)
  setIcons(id)
}

export function setTheme(id: ThemeId) {
  try {
    localStorage.setItem('theme', id)
  } catch { /* ignore */ }
  applyTheme(id)
  syncAppIcon()
}

// the small PockFit logo on screens (Login, Billing...) in the chosen theme's colours (public/theme-icons)
export const themeIcon = () => `/theme-icons/${iconLook()}.png`
