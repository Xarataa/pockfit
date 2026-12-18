import { supabase } from '../lib/supabase'
import { apiUrl } from '../lib/native'

// Food list for logging by grams (#4). The foods live in the database (48_food_database.sql), so the
// admin can fix and add them without a new app version. Values are per 100 g, typical averages
// (USDA-style figures; Georgian dishes are home-recipe estimates). Coaches can tell clients to use a
// packaged product's label (online search) when it matters.
// user = added by a trainee and not checked by the admin yet (62)
export type Food = { en: string; ka: string; ru: string; kcal: number; p: number; c: number; f: number; user?: boolean }

type FoodRow = { id: number; name_en: string; name_ka: string; name_ru?: string | null; kcal: number; protein: number; carbs: number; fat: number; user_added?: boolean }
const toLocal = (r: FoodRow): Food => ({ en: r.name_en, ka: r.name_ka || r.name_en, ru: r.name_ru || r.name_en, kcal: Number(r.kcal), p: Number(r.protein), c: Number(r.carbs), f: Number(r.fat), user: !!r.user_added })

export function forGrams(food: { kcal: number; p: number; c: number; f: number }, grams: number) {
  const k = grams / 100
  return { kcal: Math.round(food.kcal * k), protein_g: Math.round(food.p * k), carbs_g: Math.round(food.c * k), fat_g: Math.round(food.f * k) }
}

// English, Georgian or Russian name; names that start with the words come first
export async function searchFoods(query: string, limit = 30): Promise<Food[]> {
  const q = query.trim()
  if (!q) return []
  const { data, error } = await supabase.rpc('search_foods', { q, max_rows: limit })
  if (error) throw error
  return ((data as FoodRow[]) ?? []).map(toLocal)
}

// a trainee's hand-typed food goes into the shared database, per 100 g (62). The database checks the
// numbers, skips names it already has and only takes foods from trainees; failing quietly is fine,
// the trainee's own log is already saved.
export async function shareFood(e: { name: string; grams: number | null; kcal: number; protein_g: number; carbs_g: number; fat_g: number }) {
  if (!e.grams) return
  await supabase.rpc('add_user_food', { food_name: e.name, grams: e.grams, kcal: e.kcal, protein: e.protein_g, carbs: e.carbs_g, fat: e.fat_g })
}

// a scanned product nobody knew: name + per-100 g numbers from the label go into the shared foods
// WITH the barcode (113), so the next person who scans it finds it. Only trainees add; failing
// quietly is fine, the trainee logs the food anyway.
export async function addBarcodeFood(code: string, name: string, per100: { kcal: number; p: number; c: number; f: number }) {
  await supabase.rpc('add_barcode_food', { code: code.replace(/\D/g, ''), food_name: name, kcal: per100.kcal, protein: per100.p, carbs: per100.c, fat: per100.f })
}

// calories must roughly match protein / carbs / fat (4 / 4 / 9 kcal per gram), like the database checks
export function macrosMatch(x: { kcal: number; p: number; c: number; f: number }) {
  const calc = x.p * 4 + x.c * 4 + x.f * 9
  return Math.abs(x.kcal - calc) <= Math.max(25, calc * 0.25)
}

// a food from our own list with this barcode (the admin adds them), before the online search
export async function findOwnBarcode(code: string): Promise<Food | null> {
  const clean = code.replace(/\D/g, '')
  if (clean.length < 6) return null
  const { data } = await supabase.rpc('find_food_barcode', { code: clean })
  const row = (data as FoodRow[] | null)?.[0]
  return row ? toLocal(row) : null
}

// packaged products from Open Food Facts (free; values per 100 g from the label)
export type OnlineFood = { name: string; brand: string; kcal: number; p: number; c: number; f: number }
type OffProduct = { product_name?: string; brands?: string | string[]; nutriments?: Record<string, unknown> }

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0)
function toFood(x: OffProduct): OnlineFood | null {
  const n = x.nutriments
  if (!x.product_name || !n || n['energy-kcal_100g'] == null) return null
  const brands = Array.isArray(x.brands) ? x.brands : (x.brands ?? '').split(',')
  return {
    name: x.product_name.trim(),
    brand: (brands[0] ?? '').trim(),
    kcal: Math.round(num(n['energy-kcal_100g'])),
    p: num(n['proteins_100g']),
    c: num(n['carbohydrates_100g']),
    f: num(n['fat_100g']),
  }
}

// by name: through our own small server helper (api/food-search.js), because Open Food Facts
// blocks name search from browsers. Works on the live site, not on localhost.
export async function searchOnline(query: string): Promise<OnlineFood[]> {
  const res = await fetch(apiUrl(`/api/food-search?q=${encodeURIComponent(query)}`))
  if (!res.ok) throw new Error(String(res.status))
  const data = (await res.json()) as { hits?: OffProduct[] }
  return (data.hits ?? []).map(toFood).filter((x): x is OnlineFood => !!x)
}

// by the barcode number printed under the bars (works straight from the phone)
export async function findBarcode(code: string): Promise<OnlineFood | null> {
  const clean = code.replace(/\D/g, '')
  if (clean.length < 6) return null
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${clean}.json?fields=product_name,brands,nutriments`)
  if (!res.ok) return null
  const data = (await res.json()) as { product?: OffProduct }
  return data.product ? toFood(data.product) : null
}
