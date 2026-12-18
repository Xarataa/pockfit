// Vercel serverless function: name search for packaged foods on Open Food Facts.
// Their search can't be called from a browser (blocked), so the app calls /api/food-search?q=... instead.
// Free on Vercel Hobby. Results are cached for a day to stay polite to Open Food Facts.
import { cors } from './_cors.js'

export default async function handler(req, res) {
  if (cors(req, res)) return
  const q = String(req.query.q ?? '').trim().slice(0, 80)
  if (q.length < 2) return res.status(400).json({ hits: [] })
  const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=20&fields=product_name,brands,nutriments`
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'CoachApp/0.1 (fitness coaching pilot)' } })
    if (!r.ok) return res.status(502).json({ hits: [] })
    const data = await r.json()
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800')
    return res.status(200).json({ hits: data.hits ?? [] })
  } catch {
    return res.status(502).json({ hits: [] })
  }
}
