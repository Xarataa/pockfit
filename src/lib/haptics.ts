import { IN_STORE_APP } from './native'

// Press feel (Giorgi, 2026-11-25: "buttons feel like a dead app").
// 1. iPhone shows :active (the press shrink in index.css) only when the page listens for touches: an empty
//    touchstart listener turns it on, for the website and the store app.
// 2. The store app also gives a light vibration on main buttons and switches (the website cannot).
// also the blue water buttons and the pills (muscle groups in "Taken?" and others), 2026-11-27
const MAIN = ':is(.sk-btn, .sk-btn2, .sk-btn-dark, .sk-btn-sm, .sk-pill, button.bg-pri, button.bg-hero, button[class*="bg-water"], [role="switch"])'

export function tap(kind: 'light' | 'select' = 'light') {
  if (!IN_STORE_APP) return
  import('@capacitor/haptics')
    .then(({ Haptics, ImpactStyle }) => (kind === 'select' ? Haptics.selectionChanged() : Haptics.impact({ style: ImpactStyle.Light })))
    .catch(() => { /* no vibration on this phone: nothing to do */ })
}

export function listenForPress() {
  document.addEventListener('touchstart', () => {}, { passive: true })
  if (!IN_STORE_APP) return
  document.addEventListener('pointerdown', (e) => {
    const el = e.target instanceof Element ? e.target.closest(MAIN) : null
    if (el && !(el as HTMLButtonElement).disabled) tap()
  }, true)
}
