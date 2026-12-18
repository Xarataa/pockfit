import { useEffect, useState } from 'react'
import { currentUser, supabase } from './supabase'

// Feature switches (63_feature_switches.sql): every planned update is built early and stays hidden
// until the admin switches it on (Admin → Updates: Off / Chosen accounts / On for everyone).
// A screen asks useFeature('water_reminders') and shows the module only when it is true.

// the planned modules, in update order (docs section 11). `built` = the code is in the app; a switch
// for a module that isn't built yet changes nothing.
export const FEATURES = [
  // launch (update 0): paid plans for coaches (82_billing.sql, docs/BILLING_PLAN.md); on at launch
  { key: 'billing', update: 0, name: 'Billing (paid plans)', about: 'Coach trial, plans, locked screen, codes, admin billing. On at launch, once payments are connected.', built: false },
  // PockFit rating (109_app_rating.sql): the pop-up + Settings, and the landing section (turn on at 15-20 ratings)
  { key: 'app_rating', update: 0, name: 'PockFit rating (pop-up)', about: 'Coaches and trainees rate PockFit: 1-5 plates, optional comment, then "may we show it on the website?".', built: true },
  // Russian language (114_russian_names.sql): Chosen = only those accounts see "Русский" in Profile (to test);
  // On = everyone, also on the landing and log-in pages, plus a Russian part in coach emails
  { key: 'russian', update: 0, name: 'Russian language', about: 'Russian as a third language: the switch on the landing, log-in and Profile pages, Russian emails. Chosen = only those accounts (to test).', built: true },
  // Home tab with widgets (115_home_widgets.sql): the middle tab for coaches and trainees, up to 4 widgets.
  // Chosen = only those accounts see it (to test); On = everyone, and the app opens on Home
  { key: 'home', update: 0, name: 'Home screen with widgets', about: 'A middle "Home" tab for everyone with up to 4 widgets picked with •••. The app opens on it.', built: true },
  { key: 'program_shop', update: 0, name: 'Program shop', about: 'Ready PockFit programs for trainees without a coach (118-119). Built: admin list, shop list, program page; buying not yet.', built: true },
  { key: 'app_rating_site', update: 0, name: 'PockFit ratings on the landing page', about: 'Average of all ratings + cards of people who allowed it. Only "On for everyone" shows it.', built: true },
  { key: 'taken_alternatives', update: 1, name: '"Taken?" alternatives', about: 'Machine busy? The client picks another exercise for today.', built: true },
  { key: 'water_reminders', update: 1, name: 'Water reminders', about: 'Daily water goal, reminders through the day, "Drank 500 ml".', built: true },
  { key: 'coach_guide', update: 1, name: 'First-time guide for coaches', about: 'Checklist: first client, first program, assign it, send the invite.', built: true },
  { key: 'reviews', update: 2, name: 'Client reviews', about: 'Stars and comments for coaches, private feedback to the admin.', built: true },
  { key: 'plates', update: 2, name: 'Plates & Shop', about: 'Clients earn Plates for streaks and buy skins with them. Coach gives "Great work".', built: true },
  { key: 'marketplace', update: 3, name: 'Coach marketplace', about: 'Clients without a coach find one, send a request, start working together.', built: true },
  { key: 'habits', update: 4, name: 'Habits', about: 'Steps, sleep and custom habits the client fills in daily, with streaks.', built: true },
  { key: 'activities', update: 4, name: 'Hobbies (extra activities)', about: 'Sports outside the program with estimated calories; the coach picks how much to eat back (Off by default).', built: true },
] as const

export type FeatureKey = (typeof FEATURES)[number]['key']

// what is on for the logged-in person. Read once, then again when the app comes back to the screen
// (at most once a minute), so an admin switch change shows without closing the app.
let cache: { user: string; on: Set<string>; at: number } | null = null
let pending: Promise<Set<string>> | null = null
const listeners = new Set<(on: Set<string>) => void>()

export async function myFeatures(fresh = false): Promise<Set<string>> {
  const user = (await currentUser())?.id ?? ''
  if (!fresh && cache && cache.user === user) return cache.on
  if (!user) return new Set()
  pending ??= (async () => {
    const { data, error } = await supabase.rpc('my_features')
    // before the SQL runs (or offline) everything simply stays off; offline keeps what we had
    const on = error && cache?.user === user ? cache.on : new Set<string>(error ? [] : ((data as string[] | null) ?? []))
    cache = { user, on, at: Date.now() }
    pending = null
    listeners.forEach((l) => l(on))
    return on
  })()
  return pending
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && cache && Date.now() - cache.at > 60_000) myFeatures(true)
  })
}

export function useFeature(key: FeatureKey): boolean {
  const [on, setOn] = useState(() => (cache ? cache.on.has(key) : false))
  useEffect(() => {
    let live = true
    const update = (s: Set<string>) => live && setOn(s.has(key))
    listeners.add(update)
    myFeatures().then(update)
    return () => {
      live = false
      listeners.delete(update)
    }
  }, [key])
  return on
}

// Russian as a choice (switch 'russian'): On for everyone shows it on every page, also before log-in;
// Chosen shows it only to those accounts once logged in. Read once per page load.
let ruPublic: Promise<boolean | null> | null = null
export function russianPublic(): Promise<boolean | null> {
  ruPublic ??= (async () => {
    const { data, error } = await supabase.rpc('russian_public')
    return error ? null : data === true
  })()
  return ruPublic
}

export function useRussianOption(): boolean {
  const mine = useFeature('russian')
  const [pub, setPub] = useState(false)
  useEffect(() => {
    let live = true
    russianPublic().then((on) => live && setPub(on === true))
    return () => {
      live = false
    }
  }, [])
  return pub || mine
}

// someone who picked Russian while it was allowed goes back to Georgian once it is not (switch Off, or not
// a chosen account). Only on a clear answer: offline or an error keeps Russian.
export async function checkRussianAllowed(): Promise<boolean> {
  const pub = await russianPublic()
  if (pub !== false) return true
  if (!(await currentUser())) return false
  const { data, error } = await supabase.rpc('my_features')
  if (error) return true
  return ((data as string[] | null) ?? []).includes('russian')
}
