// Plates (70_plates.sql, Update 2, switch 'plates'): clients earn Plates for streaks and buy skins with
// them. The server counts yesterday every night; "today" says how today is going, for "+1 tonight".
export type PlatesSummary = {
  balance: number
  food_len: number
  water_len: number
  wk_len: number
  wk_total: number
  counted_through: string | null
  great_week: number
  food_today: boolean
  water_today: boolean
  wk_today: boolean
}

export type Streak = { kind: 'food' | 'workout' | 'water'; len: number; earnsTonight: boolean; toGo: number }

// food and workouts earn from the 4th day / workout in a row, water from the 1st day
const FROM = { food: 4, workout: 4, water: 1 }

export function streaks(s: PlatesSummary): Streak[] {
  const one = (kind: Streak['kind'], len: number, today: boolean): Streak => {
    const shown = len + (today ? 1 : 0)
    return { kind, len: shown, earnsTonight: today && shown >= FROM[kind], toGo: Math.max(0, FROM[kind] - shown) }
  }
  return [one('food', s.food_len, s.food_today), one('workout', s.wk_len, s.wk_today), one('water', s.water_len, s.water_today)]
}

export const EARN_FROM = FROM
