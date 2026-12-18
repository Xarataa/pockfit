import { inject } from '@vercel/analytics'
import { IN_STORE_APP } from './native'

// Website visit counter (Vercel Web Analytics, no cookies; Giorgi, 2026-11-20; privacy policy names it under Vercel).
// Only the public pages are counted. Pages inside the app (coach, client, admin) are never sent, and the invite
// link is sent without its token, so no client ids or invite codes reach Vercel. Shows in Vercel → Analytics.
const PUBLIC = new Set(['/', '/prices', '/terms', '/privacy', '/refund', '/cookies', '/signup', '/login'])

export function countVisits() {
  // website visits only; the store app is not counted
  if (IN_STORE_APP) return
  inject({
    beforeSend: (event) => {
      try {
        const u = new URL(event.url)
        if (u.pathname.startsWith('/join')) return { ...event, url: `${u.origin}/join` }
        if (PUBLIC.has(u.pathname)) return { ...event, url: u.origin + u.pathname } // no ?invite=… or other query
      } catch { /* odd address: skip it */ }
      return null
    },
  })
}
