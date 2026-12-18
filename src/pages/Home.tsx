import TraineeGuide from './TraineeGuide'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useKept } from '../lib/kept'
import { currentUser, supabase } from '../lib/supabase'
import { getMyClientRow } from '../lib/coach'
import { fmtDate } from '../lib/date'
import { useFeature } from '../lib/features'
import { t } from '../lib/i18n'
import { card, errorBox } from '../styles'
import { BottomSheet, Icon, Screen, TopTitle } from '../ui'
import { StreakCard } from './PlatesCards'
import ShareStrip from './ShareStrip'
import { HabitsToday } from './HabitsCard'
import * as W from './HomeWidgets'
import { StepsCard } from './Steps'
import { healthPossible } from '../lib/health'

// Home (Giorgi, 2026-11-23; mock-up marketing/home-widgets-mockup.png): the middle tab for everyone, with up to
// 4 widgets the person picks with "•••" (remove, add, move up/down). Every widget is also on its own screen,
// so hiding one never hides a function. Saved in profiles.home_widgets (115_home_widgets.sql); empty = defaults.
// Behind the switch 'home' (Admin → Updates → Launch).

const MAX_WIDGETS = 4

type Role = 'coach' | 'client'
// what the trainee is: with a coach (active / paused), on their own, or coaching ended
type Kind = 'coach' | 'with' | 'solo'
type WDef = { id: string; label: string; about: string; role: Role; who?: Kind[]; iphone?: boolean; feature?: 'water_reminders' | 'plates' | 'habits' | 'program_shop' | 'marketplace' }

const WIDGETS: WDef[] = [
  // coach
  { id: 'quick_actions', role: 'coach', label: 'Quick actions', about: '+ Client, session, program, exercise' },
  { id: 'sessions', role: 'coach', label: "Today's sessions", about: 'From your calendar' },
  { id: 'next_session', role: 'coach', label: 'Next session', about: 'From your calendar' },
  { id: 'done_today', role: 'coach', label: 'Done today', about: 'Who finished a workout today' },
  { id: 'inactive', role: 'coach', label: 'Not training', about: 'Clients with no workout for a while' },
  { id: 'chats', role: 'coach', label: 'New messages', about: 'From your chats' },
  { id: 'records', role: 'coach', label: 'New records', about: "Clients' best lifts this week" },
  { id: 'coach_week', role: 'coach', label: 'This week', about: 'Workouts, sessions and messages' },
  { id: 'packs', role: 'coach', label: 'Packs running out', about: 'Clients with 2 or fewer sessions left' },
  { id: 'invites', role: 'coach', label: 'Invites waiting', about: "Invited clients who haven't joined yet" },
  { id: 'food_today', role: 'coach', label: 'Food logged today', about: 'Who logged food today' },
  { id: 'new_exercise', role: 'coach', label: 'New exercise', about: 'The full form, one tap away' },
  { id: 'starred', role: 'coach', label: 'Starred clients', about: 'Open them in one tap' },
  // trainee
  { id: 'workout', role: 'client', who: ['with'], label: "Today's workout", about: 'From Today' },
  { id: 'week', role: 'client', label: 'This week', about: 'The days you trained' },
  { id: 'log_exercise', role: 'client', who: ['solo'], label: 'Log an exercise', about: 'From Today' },
  { id: 'calories', role: 'client', label: 'Calories today', about: 'From Nutrition' },
  { id: 'weight', role: 'client', label: 'Weight', about: 'From Progress' },
  { id: 'best', role: 'client', label: 'Personal best', about: 'Your 3 best lifts, typed by you' },
  { id: 'macros', role: 'client', label: 'Macros today', about: 'Protein, carbs and fat' },
  { id: 'add_food', role: 'client', label: 'Add food', about: 'Opens the food sheet' },
  { id: 'body', role: 'client', label: 'Body shape', about: 'From Progress' },
  { id: 'photo', role: 'client', label: 'Progress photo', about: 'From Progress' },
  { id: 'coach_chat', role: 'client', who: ['with'], label: 'Chat with your coach', about: 'From Chat' },
  { id: 'my_session', role: 'client', who: ['with'], label: 'Next session', about: 'From your coach' },
  { id: 'sessions_left', role: 'client', who: ['with'], label: 'Sessions with your coach', about: 'Your session pack' },
  { id: 'last_workout', role: 'client', who: ['with'], label: 'Last workout', about: 'What you did last time' },
  { id: 'steps', role: 'client', iphone: true, label: 'Steps', about: 'From Apple Health' },
  { id: 'share', role: 'client', label: 'Share to story', about: 'Your record, workouts and streaks as a story picture' },
  // updates that are still switched off show only when their switch is on
  { id: 'programs', role: 'client', who: ['solo'], feature: 'program_shop', label: 'Programs', about: 'Ready programs from PockFit' },
  { id: 'water', role: 'client', feature: 'water_reminders', label: 'Water', about: 'From Nutrition' },
  { id: 'plates', role: 'client', feature: 'plates', label: 'Plates', about: 'Your Plates and what you save them for' },
  { id: 'find_coach', role: 'client', who: ['solo'], feature: 'marketplace', label: 'Find a coach', about: 'The best-rated coaches' },
  { id: 'streak', role: 'client', feature: 'plates', label: 'Streaks', about: 'From Today' },
  { id: 'habits', role: 'client', feature: 'habits', label: 'Habits', about: 'From Today' },
]

const DEFAULTS: Record<Kind, string[]> = {
  coach: ['quick_actions', 'sessions', 'done_today', 'inactive'],
  with: ['workout', 'week', 'calories', 'weight'],
  // a ready program first (Giorgi, 2026-12-12: new trainees on their own saw 4 empty cards and left);
  // with the shop switched off it drops out and log_exercise takes the 4th place
  solo: ['programs', 'week', 'log_exercise', 'calories', 'weight'],
}

// ---------- the screen ----------

export default function Home() {
  const role: Role = useLocation().pathname.startsWith('/coach') ? 'coach' : 'client'
  const waterOn = useFeature('water_reminders')
  const platesOn = useFeature('plates')
  const habitsOn = useFeature('habits')
  const shopOn = useFeature('program_shop')
  const marketOn = useFeature('marketplace')
  const [kind, setKind] = useKept<Kind | null>('Home.kind', role === 'coach' ? 'coach' : null)
  const [cid, setCid] = useKept('Home.cid', '')
  // null = never changed (the defaults show)
  const [saved, setSaved] = useKept<string[] | null | undefined>('Home.saved', undefined)
  const [editing, setEditing] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    ;(async () => {
      const uid = (await currentUser())?.id
      if (!uid) return
      const [{ data: p }, row] = await Promise.all([
        supabase.from('profiles').select('home_widgets').eq('id', uid).maybeSingle(),
        role === 'client' ? getMyClientRow() : Promise.resolve(null),
      ])
      setSaved(((p as { home_widgets: string[] | null } | null)?.home_widgets) ?? null)
      if (role === 'client') {
        setCid(row?.id ?? '')
        setKind(row && (row.status === 'active' || row.status === 'paused') ? 'with' : 'solo')
      }
    })()
  }, [role, setSaved, setCid, setKind])

  const on: Record<NonNullable<WDef['feature']>, boolean> = { water_reminders: waterOn, plates: platesOn, habits: habitsOn, program_shop: shopOn, marketplace: marketOn }
  const featureOn = (f?: WDef['feature']) => !f || on[f]
  // the widgets this person can have
  const allowed = kind ? WIDGETS.filter((w) => w.role === role && (!w.who || w.who.includes(kind)) && (!w.iphone || healthPossible()) && featureOn(w.feature)) : []
  const ok = new Set(allowed.map((w) => w.id))
  const chosen = kind && saved !== undefined ? (saved ?? DEFAULTS[kind]).filter((id) => ok.has(id)).slice(0, MAX_WIDGETS) : []

  const save = async (next: string[]) => {
    const before = saved
    setSaved(next)
    setErr('')
    const uid = (await currentUser())?.id
    const { error } = uid ? await supabase.from('profiles').update({ home_widgets: next }).eq('id', uid) : { error: true }
    if (error) {
      setSaved(before)
      setErr(t('Could not save. Check net and try again.'))
    }
  }

  const render = (id: string) => {
    const solo = kind === 'solo'
    switch (id) {
      case 'quick_actions': return <W.QuickActionsWidget />
      case 'sessions': return <W.SessionsWidget />
      case 'next_session': return <W.NextSessionWidget />
      case 'done_today': return <W.DoneTodayWidget />
      case 'inactive': return <W.InactiveWidget />
      case 'chats': return <W.ChatsWidget />
      case 'records': return <W.RecordsWidget />
      case 'coach_week': return <W.CoachWeekWidget />
      case 'packs': return <W.PacksWidget />
      case 'invites': return <W.InvitesWidget />
      case 'food_today': return <W.FoodTodayWidget />
      case 'new_exercise': return <W.NewExerciseWidget />
      case 'starred': return <W.StarredWidget />
      case 'streak': return <StreakCard />
      case 'habits': return <HabitsToday solo={solo} />
      case 'log_exercise': return <W.LogExerciseWidget />
      case 'add_food': return <W.AddFoodWidget />
      case 'programs': return <W.ProgramsWidget />
      case 'plates': return <W.PlatesWidget />
      case 'steps': return <StepsCard />
      case 'find_coach': return <W.FindCoachWidget />
      case 'share': return <ShareStrip back="/client/home" />
    }
    if (!cid) return null
    switch (id) {
      case 'workout': return <W.WorkoutWidget cid={cid} />
      case 'week': return <W.WeekWidget cid={cid} solo={solo} />
      case 'calories': return <W.CaloriesWidget cid={cid} />
      case 'weight': return <W.WeightWidget cid={cid} />
      case 'best': return <W.BestWidget />
      case 'macros': return <W.MacrosWidget cid={cid} />
      case 'body': return <W.BodyWidget cid={cid} />
      case 'photo': return <W.PhotoWidget cid={cid} />
      case 'coach_chat': return <W.CoachChatWidget cid={cid} />
      case 'my_session': return <W.MyNextSessionWidget cid={cid} />
      case 'sessions_left': return <W.SessionsLeftWidget cid={cid} />
      case 'last_workout': return <W.MyLastWorkoutWidget cid={cid} />
      case 'water': return <W.WaterWidget cid={cid} solo={solo} />
      default: return null
    }
  }

  const [today] = useState(() => fmtDate(new Date(), { weekday: 'long', month: 'long', day: 'numeric' }))
  return (
    <Screen
      top={
        <TopTitle
          sub={today}
          right={
            <button type="button" onClick={() => setEditing(true)} aria-label={t('Edit widgets')} className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white">
              <Icon name="dots" className="h-5 w-5" />
            </button>
          }
        >
          {t('Home')}
        </TopTitle>
      }
    >
      {err && <p className={errorBox}>{err}</p>}
      {role === 'client' && kind === 'solo' && <TraineeGuide />}
      {kind && saved !== undefined && chosen.length === 0 && (
        <button type="button" onClick={() => setEditing(true)} className={`${card} text-left`}>
          <p className="big text-[18px]">{t('No widgets yet')}</p>
          <p className="mt-1 text-sm text-mut">{t('Tap here or ••• to add up to {n}.', { n: MAX_WIDGETS })}</p>
        </button>
      )}
      {chosen.map((id) => <div key={id} className="contents">{render(id)}</div>)}
      {editing && kind && (
        <WidgetEditor
          chosen={chosen}
          allowed={allowed}
          onChange={save}
          onClose={() => setEditing(false)}
        />
      )}
    </Screen>
  )
}

// "•••": the shown widgets (remove, move up / down) and the others (add while there are fewer than 4)
function WidgetEditor({ chosen, allowed, onChange, onClose }: { chosen: string[]; allowed: WDef[]; onChange: (next: string[]) => void; onClose: () => void }) {
  const byId = Object.fromEntries(allowed.map((w) => [w.id, w]))
  const others = allowed.filter((w) => !chosen.includes(w.id))
  const full = chosen.length >= MAX_WIDGETS
  const move = (i: number, d: -1 | 1) => {
    const next = [...chosen]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    onChange(next)
  }
  const roundBtn = 'flex h-11 w-11 flex-none items-center justify-center rounded-full'
  return (
    <BottomSheet title={`${t('Widgets')} ${chosen.length} / ${MAX_WIDGETS}`} sub={t('Up to {n} on Home. Everything stays on its own screen too.', { n: MAX_WIDGETS })} onClose={onClose}>
      <div className="flex flex-col gap-4">
        {chosen.length > 0 && (
          <div className="overflow-hidden rounded-[16px] bg-field">
            {chosen.map((id, i) => (
              <div key={id} className="flex items-center gap-1 border-b border-line py-1 pl-1 pr-2 last:border-b-0">
                <button type="button" onClick={() => onChange(chosen.filter((x) => x !== id))} aria-label={t('Remove {name}', { name: t(byId[id]?.label ?? id) })} className={roundBtn}>
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-pri-ink text-white"><Icon name="minus" className="h-4 w-4" strokeWidth={3} /></span>
                </button>
                <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{t(byId[id]?.label ?? id)}</span>
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('Move {name} up', { name: t(byId[id]?.label ?? id) })} className={`${roundBtn} text-ink disabled:text-line2`}>
                  <Icon name="up" className="h-5 w-5" />
                </button>
                <button type="button" disabled={i === chosen.length - 1} onClick={() => move(i, 1)} aria-label={t('Move {name} down', { name: t(byId[id]?.label ?? id) })} className={`${roundBtn} text-ink disabled:text-line2`}>
                  <Icon name="down" className="h-5 w-5" />
                </button>
              </div>
            ))}
          </div>
        )}
        {others.length > 0 && (
          <div>
            <p className="mb-2 text-[12px] font-extrabold uppercase tracking-wide text-mut">{full ? t('Remove one to add another') : t('Add a widget')}</p>
            <div className="overflow-hidden rounded-[16px] bg-field">
              {others.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  disabled={full}
                  onClick={() => onChange([...chosen, w.id])}
                  className="flex w-full items-center gap-1 border-b border-line py-1 pl-1 pr-3 text-left last:border-b-0 disabled:opacity-50"
                >
                  <span className={roundBtn}>
                    <span className={`flex h-6 w-6 items-center justify-center rounded-full text-white ${full ? 'bg-line2' : 'bg-ok'}`}><Icon name="plus" className="h-4 w-4" strokeWidth={3} /></span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold">{t(w.label)}</span>
                    <span className="block truncate text-[12px] text-mut">{t(w.about)}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        <button type="button" onClick={onClose} className="flex h-[50px] w-full items-center justify-center rounded-[12px] bg-pri text-[15px] font-bold text-on-pri">{t('Done')}</button>
      </div>
    </BottomSheet>
  )
}
