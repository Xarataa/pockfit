import { supabase } from './supabase'

// Coach marketplace (Update 3, switch 'marketplace'; 72_coach_listing.sql): the coach's listing and
// before & after results. Specialties and languages are saved as keys and shown in the app's language.

export type Mode = 'online' | 'in_person' | 'both'

export type Listing = {
  coach_id: string
  listed: boolean
  city: string | null
  mode: Mode | null
  specialties: string[]
  languages: string[]
  price: string | null
  // 79: "From __ GEL per month" as a number (filter + sort), and the coach's gender for the Coach filter
  price_from?: number | null
  gender?: 'woman' | 'man' | null
  phone: string | null
  link: string | null
}

export type Result = { id: string; before_path: string; after_path: string; caption: string; client_name: string | null; hidden: boolean; created_at: string }

export const MODES: { value: Mode; label: string }[] = [
  { value: 'online', label: 'Online' },
  { value: 'in_person', label: 'In person' },
  { value: 'both', label: 'Both' },
]

export const SPECIALTIES: { key: string; label: string }[] = [
  { key: 'fat_loss', label: 'Fat loss' },
  { key: 'muscle_gain', label: 'Muscle gain' },
  { key: 'strength', label: 'Strength' },
  { key: 'powerlifting', label: 'Powerlifting' },
  { key: 'beginners', label: 'Beginners' },
  { key: 'home_workouts', label: 'Home workouts' },
  { key: 'mobility', label: 'Mobility and stretching' },
  { key: 'sport', label: 'Sport-specific' },
  { key: 'post_pregnancy', label: 'After pregnancy' },
  { key: 'seniors', label: 'Older adults' },
  { key: 'nutrition', label: 'Nutrition' },
]

export const LANGUAGES: { key: string; label: string }[] = [
  { key: 'ka', label: 'Georgian' },
  { key: 'en', label: 'English' },
  { key: 'ru', label: 'Russian' },
  { key: 'tr', label: 'Turkish' },
  { key: 'hy', label: 'Armenian' },
  { key: 'az', label: 'Azerbaijani' },
  { key: 'uk', label: 'Ukrainian' },
  { key: 'de', label: 'German' },
]

// "from 80 GEL/month" (+ the coach's own note, e.g. "or 15 GEL a session")
export const priceText = (from: number | null | undefined, note: string | null | undefined, fromWord: string) =>
  [from ? fromWord.replace('{n}', String(from)) : '', note ?? ''].filter(Boolean).join(' · ')

export const resultUrl = (path: string) => supabase.storage.from('coach-results').getPublicUrl(path).data.publicUrl

// photos are shrunk on the phone (about 100-200 KB) before upload
export async function shrinkPhoto(file: Blob, maxW = 1080): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, maxW / bmp.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not read this photo.'))), 'image/jpeg', 0.85))
}
