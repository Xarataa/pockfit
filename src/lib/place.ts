import { t } from './i18n'

// Where an exercise is done (99_exercise_place.sql): free weights, machine or home. Starter exercises all
// have one; a coach's own exercise may have one. Only a label + a library filter: "Taken?" works as before.
export type Place = 'free' | 'machine' | 'home'
export const PLACES: Place[] = ['free', 'machine', 'home']

export function placeName(p: Place): string {
  return p === 'free' ? t('Free weights') : p === 'machine' ? t('Machine') : t('At home')
}
export const placeIcon = (p: Place) => (p === 'free' ? '🏋️' : p === 'machine' ? '⚙️' : '🏠')
export const placeTone = (p: Place) => (p === 'free' ? 'pri' : p === 'machine' ? 'sec' : 'ok') as 'pri' | 'sec' | 'ok'
// the same colours as the Chip tones, for buttons
export const placeOn = (p: Place) => (p === 'free' ? 'border-transparent bg-pri-soft text-pri-ink' : p === 'machine' ? 'border-transparent bg-sec-soft text-sec-ink' : 'border-transparent bg-ok-soft text-ok-ink')
export const isPlace = (x: unknown): x is Place => x === 'free' || x === 'machine' || x === 'home'

// the starter muscle groups, in order (Legs became Quads, Hamstrings, Calves in 99)
export const STARTER_GROUPS = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core']
