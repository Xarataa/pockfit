// The App Store / Google Play app (capacitor.config.ts) is built with `npm run build:app`, which sets
// VITE_STORE_APP=1. The website build leaves it off, so nothing here changes the website.
// Inside the app the page runs at capacitor://localhost (iPhone) or https://localhost (Android), so
// server calls need the full address of the live site.
export const IN_STORE_APP = import.meta.env.VITE_STORE_APP === '1'

const SITE = 'https://www.pockfit.ge'

// '/api/push' on the website, 'https://www.pockfit.ge/api/push' in the store app
export const apiUrl = (path: string) => (IN_STORE_APP ? SITE + path : path)
