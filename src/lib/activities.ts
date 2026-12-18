// Hobbies = extra activities (81_activities.sql, Update 4 part 2): sports outside the program, with
// estimated calories. The database works out the real kcal (MET × newest body weight × hours); the app
// uses the same MET table only for the estimate in the "Add activity" sheet.

export type ActivityKey =
  | 'walking' | 'running' | 'cycling' | 'swimming' | 'hiking' | 'jump_rope'
  | 'football' | 'basketball' | 'volleyball' | 'tennis' | 'padel' | 'table_tennis' | 'handball' | 'rugby'
  | 'boxing' | 'martial_arts' | 'wrestling'
  | 'yoga' | 'pilates' | 'dancing' | 'climbing' | 'skiing' | 'skating' | 'rowing' | 'horse_riding' | 'golf'
  | 'other'
export type ActivityLog = { id: string; owner_id: string; day: string; activity: ActivityKey; minutes: number; level: number; kcal: number; weight_kg: number; created_at: string }

// name (translated when shown), icon, MET light / medium / hard (same as activity_met() in SQL 81, more added in SQL 137-138)
export const ACTIVITIES: { key: ActivityKey; name: string; icon: string; met: [number, number, number] }[] = [
  { key: 'walking', name: 'Walking', icon: '🚶', met: [2.8, 3.5, 5] },
  { key: 'running', name: 'Running', icon: '🏃', met: [6, 9.8, 11.5] },
  { key: 'cycling', name: 'Cycling', icon: '🚴', met: [4, 6.8, 10] },
  { key: 'swimming', name: 'Swimming', icon: '🏊', met: [5.8, 7, 9.8] },
  { key: 'hiking', name: 'Hiking', icon: '🥾', met: [5.3, 6, 7.8] },
  { key: 'jump_rope', name: 'Jump rope', icon: '🪢', met: [8.3, 11.8, 12.3] },
  { key: 'football', name: 'Football', icon: '⚽', met: [5, 7, 10] },
  { key: 'basketball', name: 'Basketball', icon: '🏀', met: [4.5, 6.5, 8] },
  { key: 'volleyball', name: 'Volleyball', icon: '🏐', met: [3, 4, 8] },
  { key: 'tennis', name: 'Tennis', icon: '🎾', met: [5, 7.3, 8] },
  { key: 'padel', name: 'Padel', icon: '🎾', met: [4.5, 6, 8] },
  { key: 'table_tennis', name: 'Table tennis', icon: '🏓', met: [4, 5, 7] },
  { key: 'handball', name: 'Handball', icon: '🤾', met: [4, 8, 12] },
  { key: 'rugby', name: 'Rugby', icon: '🏉', met: [6.3, 8.3, 10] },
  { key: 'boxing', name: 'Boxing', icon: '🥊', met: [5.5, 7.8, 12.8] },
  { key: 'martial_arts', name: 'Martial arts', icon: '🥋', met: [5.3, 7.5, 10.3] },
  { key: 'wrestling', name: 'Wrestling', icon: '🤼', met: [4, 6, 8] },
  { key: 'yoga', name: 'Yoga', icon: '🧘', met: [2, 2.5, 4] },
  { key: 'pilates', name: 'Pilates', icon: '🤸', met: [2.8, 3.8, 5] },
  { key: 'dancing', name: 'Dancing', icon: '💃', met: [3.5, 5, 7.3] },
  { key: 'climbing', name: 'Climbing', icon: '🧗', met: [5.8, 7.5, 8] },
  { key: 'skiing', name: 'Skiing', icon: '⛷️', met: [4.3, 5.3, 8] },
  { key: 'skating', name: 'Skating', icon: '⛸️', met: [5, 7, 9] },
  { key: 'rowing', name: 'Rowing', icon: '🚣', met: [4.8, 7, 8.5] },
  { key: 'horse_riding', name: 'Horse riding', icon: '🏇', met: [3.8, 5.5, 7.3] },
  { key: 'golf', name: 'Golf', icon: '⛳', met: [3.5, 4.3, 4.8] },
  { key: 'other', name: 'Other', icon: '➕', met: [3, 5, 8] },
]
export const LEVELS = ['Light', 'Medium', 'Hard'] as const
export const MINUTES = [15, 30, 45, 60, 90] as const
export const DEFAULT_KG = 70

export const activityOf = (k: ActivityKey) => ACTIVITIES.find((a) => a.key === k) ?? ACTIVITIES[ACTIVITIES.length - 1]

export function estimateKcal(k: ActivityKey, level: number, minutes: number, kg: number | null): number {
  return Math.round((activityOf(k).met[level] * (kg ?? DEFAULT_KG) * minutes) / 60)
}

// the calories added to the food target: eat back 0 / 50 / 100 % of the day's activity calories
export function eatBackKcal(total: number, eatBack: number): number {
  return Math.round((total * eatBack) / 100)
}
