import { ka } from './ka'
import { ru } from './ru'

// English / Georgian / Russian. The English text is the key: t('Save') gives 'შენახვა' in Georgian.
// A missing Georgian or Russian line falls back to English. {name} parts are filled from vars.
export type Lang = 'en' | 'ka' | 'ru'

function initial(): Lang {
  try {
    const saved = localStorage.getItem('lang')
    if (saved === 'en' || saved === 'ka' || saved === 'ru') return saved
  } catch { /* private mode: use the phone's language */ }
  // Georgian first for everyone who has not picked a language (Giorgi, 2026-11-13)
  return 'ka'
}

export const lang: Lang = initial()

// switching reloads the page so every screen picks up the new language
export function setLang(l: Lang) {
  try {
    localStorage.setItem('lang', l)
  } catch { /* ignore */ }
  window.location.reload()
}

export function t(en: string, vars?: Record<string, string | number>): string {
  const dict = lang === 'ka' ? ka : lang === 'ru' ? ru : null
  let s = dict ? dict[en] ?? en : en
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
  return s
}

// starter exercises have a Georgian and a Russian name and explanation (37, 114); a coach's own
// exercises have none and always show as the coach typed them
type ExText = { name: string; name_ka?: string | null; instructions?: string | null; instructions_ka?: string | null; name_ru?: string | null; instructions_ru?: string | null }
export function exText<T extends ExText>(e: T): T {
  if (lang === 'ka') return { ...e, name: e.name_ka || e.name, instructions: e.instructions_ka || e.instructions }
  if (lang === 'ru') return { ...e, name: e.name_ru || e.name, instructions: e.instructions_ru || e.instructions }
  return e
}

// a muscle group in Georgian or Russian when it is one of the starter groups; others show as typed
export function muscleGroup(g: string): string {
  return lang === 'ka' ? ka[`${g} (muscle group)`] ?? g : lang === 'ru' ? ru[`${g} (muscle group)`] ?? g : g
}

// for dates and times: Georgian month and day names in Georgian, Russian in Russian
export const loc = lang === 'ka' ? 'ka-GE' : lang === 'ru' ? 'ru' : 'en'
