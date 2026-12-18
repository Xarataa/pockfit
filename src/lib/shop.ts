// Program shop (118-119, docs/PROGRAM_SHOP_PLAN.md): shared names for the admin screen and the shop pages.
import { supabase } from './supabase'
export type Cover = 'pri' | 'ok' | 'hero' | 'water' | 'red' | 'green'

// cover colours: two of the app's own colours, as a gradient (or a photo, see coverUrl)
export const COVERS: Record<Cover, string> = {
  pri: 'bg-linear-to-br from-pri to-sec', ok: 'bg-linear-to-br from-ok to-water-deep', hero: 'bg-linear-to-br from-hero to-sec',
  water: 'bg-linear-to-br from-water to-sec', red: 'bg-linear-to-br from-pri to-pri-ink', green: 'bg-linear-to-br from-ok to-ok-ink',
}
export const CATEGORIES: [string, string][] = [['strength', 'Strength'], ['mass', 'Muscle'], ['weight_loss', 'Weight loss'], ['home', 'At home'], ['beginner', 'Beginner']]
export const LEVELS: [string, string][] = [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']]
export const gel = (tetri: number) => `${(tetri / 100).toFixed(tetri % 100 ? 2 : 0)} ₾`

// photo covers (126): files in the public 'shop-covers' bucket; the database keeps the file's path
export const coverUrl = (path: string | null | undefined) =>
  path ? `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/shop-covers/${path}` : null

// step 3 (128): my shop program (the newest one) from my_shop_program()
export type MyShop = {
  purchase_id: string; shop_id: string; title: string; weeks: number; price_tetri: number; author_name: string
  start_date: string; state: 'running' | 'upcoming' | 'finished' | 'stopped'; week: number; done: number; needed: number; seen: boolean
}

// the agreement ticks (docs/PROGRAM_SHOP_LEGAL_DRAFT.md section 3). DRAFT, waiting for the lawyer's check.
// When the texts change, change AGREE_VERSION too: it is saved with each start (program_purchases.agree_version).
export const AGREE_VERSION = 'draft-2026-11-27b'
export const TICK_RISK = 'I have read who this program is for and what risks it has. I confirm that I am over 16, I train at my own risk, and if I have a health problem I will see a doctor first.'
export const TICK_ACCESS = 'I agree that access to the program opens at once, and I understand that because of this I lose the right to withdraw from the contract and get my money back. Access lasts until I finish the last workout of the program. I agree to the'

// ratings (135): my plates for one program; only people who started it can rate
export type MyRating = { can_rate: boolean; stars: number | null; comment: string | null; waiting: boolean | null }
export const loadMyRating = async (shop: string) => {
  const { data } = await supabase.rpc('my_program_rating', { shop })
  return (data as MyRating | null) ?? null
}
// the word under the plates (same as the PockFit rating)
export const RATE_WORDS = ['', 'Bad', 'Not great', 'Okay', 'I like it', 'I love it']
