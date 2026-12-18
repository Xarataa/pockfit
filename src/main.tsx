import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
// fonts are part of the app (no request to Google, so no visitor IP goes there); weights and widths in one file each
import '@fontsource-variable/onest'
import '@fontsource-variable/noto-sans-georgian'
import './index.css'
import App from './App.tsx'
import { lang, setLang } from './lib/i18n'
import { checkRussianAllowed } from './lib/features'
import { applyTheme, getTheme } from './lib/theme'
import { applySkin, getSkin } from './lib/skin'
import { registerServiceWorker } from './lib/push'
import { listenForInstall } from './lib/install'
import { catchSource } from './lib/source'
import { countVisits } from './lib/visits'
import { IN_STORE_APP } from './lib/native'
import { listenForPress } from './lib/haptics'

// a password-reset link that landed on another page (Supabase falls back to the main address when the
// requested one is not allowed) still opens the new-password screen; the #tokens stay in the address
if (/[#&]type=recovery/.test(window.location.hash) && window.location.pathname !== '/reset-password') {
  window.history.replaceState(null, '', '/reset-password' + window.location.hash)
}

countVisits()
// the iPhone/Android store app gets its own small CSS rules (index.css, .store-app)
if (IN_STORE_APP) document.documentElement.classList.add('store-app')
listenForPress()

document.documentElement.lang = lang
// Russian is behind the admin switch (Admin → Updates → Russian language)
if (lang === 'ru') checkRussianAllowed().then((ok) => { if (!ok) setLang('ka') })
applyTheme(getTheme())
applySkin(getSkin())

// focus rings only for keyboard users: Tab turns them on, any tap or click turns them off
window.addEventListener('keydown', (e) => { if (e.key === 'Tab') document.documentElement.dataset.keys = '' }, true)
window.addEventListener('pointerdown', () => { delete document.documentElement.dataset.keys }, true)
// after an update the old screen files are gone from the server: an open app that asks for one reloads
// once to get the new version (at most once a minute, so it can never loop)
window.addEventListener('vite:preloadError', (e) => {
  try {
    const last = Number(sessionStorage.getItem('reloadedAt') || 0)
    if (Date.now() - last < 60000) return
    sessionStorage.setItem('reloadedAt', String(Date.now()))
  } catch { /* no storage: reload anyway */ }
  e.preventDefault()
  window.location.reload()
})
registerServiceWorker()
listenForInstall()
// where this visitor came from (an ad, a ?from= link, Google…), noted once (lib/source.ts)
catchSource()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
