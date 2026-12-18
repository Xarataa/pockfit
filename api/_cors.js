// The App Store / Google Play app runs at capacitor://localhost (iPhone) or https://localhost (Android)
// and calls www.pockfit.ge, so these functions must allow those two addresses. Nothing else is allowed:
// the website calls from its own address and needs no permission. Payments (api/flitt.js) stay website-only.
const APP_ORIGINS = new Set(['capacitor://localhost', 'https://localhost'])

// true = it was the browser's "may I?" check (OPTIONS) and it is answered; stop there
export function cors(req, res) {
  const origin = req.headers.origin
  if (origin && APP_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.setHeader('Access-Control-Max-Age', '86400')
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return true
  }
  return false
}
