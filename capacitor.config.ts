import type { CapacitorConfig } from '@capacitor/cli'

// The App Store / Google Play app (Capacitor). It packs the built website (`npm run build:app` → dist)
// into a phone app; the server calls go to https://www.pockfit.ge (src/lib/native.ts).
// iPhone builds run on Codemagic (a cloud Mac), Android builds too.
const config: CapacitorConfig = {
  appId: 'ge.pockfit.app',
  appName: 'PockFit',
  webDir: 'dist',
  android: { allowMixedContent: false },
  // iPhone: the web view fills the screen; index.css (.store-app) keeps the page below the clock with a
  // page-coloured strip that follows the chosen theme. backgroundColor only shows while the app opens.
  ios: { contentInset: 'never', backgroundColor: '#FFF6F1' },
  server: { androidScheme: 'https' },
}

export default config
