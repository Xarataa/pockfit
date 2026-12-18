// Where people came from (98_came_from.sql, Giorgi 2026-11-15). When someone first opens pockfit.ge the app
// notes a short word for how they got here, kept in this browser for 60 days, and sends it with the sign-up
// (or the waitlist form). Only the word ("tiktok"), never the link, address or location.
//   strong = we know for sure: a coach's invite link, an ad (Google / TikTok tag) or a link with ?from=… in a post
//   weak   = guessed from the page they came from (Google search, Instagram app…); their own answer beats it

const KEY = 'pf_from'
const DAYS = 60
type Kept = { s: string; strong: boolean; at: number }

const clean = (v: string) => v.toLowerCase().trim().replace(/[^a-z0-9_-]/g, '').slice(0, 40)

function read(): Kept | null {
  try {
    const k = JSON.parse(localStorage.getItem(KEY) || 'null') as Kept | null
    if (!k || !k.s || Date.now() - k.at > DAYS * 86400000) return null
    return k
  } catch {
    return null
  }
}

function keep(s: string, strong: boolean) {
  const old = read()
  // the first source stays; only a sure one replaces a guessed one
  if (old && (old.strong || !strong)) return
  try {
    localStorage.setItem(KEY, JSON.stringify({ s, strong, at: Date.now() }))
  } catch {
    /* no storage (private window): nothing is noted */
  }
}

// the page they came from (Google search, Instagram app…), not our own site
function fromReferrer(): string | null {
  let host = ''
  try {
    host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''
  } catch {
    return null
  }
  if (!host || host === location.hostname || host.endsWith('pockfit.ge') || host.endsWith('vercel.app')) return null
  if (/(^|\.)google\./.test(host)) return 'google_search'
  if (/(^|\.)bing\.com$/.test(host)) return 'bing'
  if (/instagram\.com$/.test(host)) return 'instagram'
  if (/(facebook\.com|fb\.com|fb\.me)$/.test(host)) return 'facebook'
  if (/tiktok\.com$/.test(host)) return 'tiktok'
  if (/(youtube\.com|youtu\.be)$/.test(host)) return 'youtube'
  if (/(^t\.co|twitter\.com|x\.com)$/.test(host)) return 'x'
  return 'website'
}

// once, when the app opens
export function catchSource() {
  try {
    const q = new URLSearchParams(location.search)
    const from = q.get('from') || q.get('utm_source')
    if (q.get('gclid') || q.get('gbraid') || q.get('wbraid')) return keep('google_ad', true)
    if (q.get('ttclid')) return keep('tiktok_ad', true)
    if (from && clean(from)) return keep(clean(from), true)
    if (q.get('fbclid')) {
      // Facebook and Instagram both add fbclid to links; the page before tells which one when it can
      const r = fromReferrer()
      return keep(r === 'instagram' || r === 'facebook' ? r : 'facebook_instagram', false)
    }
    const r = fromReferrer()
    if (r) keep(r, false)
  } catch {
    /* never stop the app for this */
  }
}

// a trainee opened a coach's invite link
export const cameByInvite = () => keep('invite', true)

// what to save with a new account: a sure source, else their answer, else the guess
export function sourceForSignup(answer: string | null): string | null {
  const k = read()
  if (k?.strong) return k.s
  return answer || k?.s || null
}

export const cameWithInvite = () => read()?.s === 'invite'

// the answers on the sign-up page ("How did you hear about PockFit?")
export const HEARD_FROM: [string, string][] = [
  ['instagram', 'Instagram'],
  ['tiktok', 'TikTok'],
  ['facebook', 'Facebook'],
  ['google', 'Google'],
  ['friend', 'A friend'],
  ['other', 'Other'],
]

// names for the admin list; a word from a ?from=… link shows as it is
export const SOURCE_NAMES: Record<string, string> = {
  invite: 'Coach invite link',
  google_ad: 'Google ad',
  google_search: 'Google search',
  google: 'Google',
  bing: 'Bing',
  instagram: 'Instagram',
  facebook: 'Facebook',
  facebook_instagram: 'Facebook / Instagram',
  tiktok: 'TikTok',
  tiktok_ad: 'TikTok ad',
  youtube: 'YouTube',
  x: 'X (Twitter)',
  friend: 'A friend',
  other: 'Other',
  website: 'Another website',
}
