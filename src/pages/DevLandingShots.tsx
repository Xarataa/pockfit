import { useParams } from 'react-router-dom'
import { lang, setLang, t } from '../lib/i18n'
import type { MRow } from '../lib/measure'
import { card, list, row } from '../styles'
import { Avatar, Bar, Chip, Icon, IntakeSummary, Screen, TopTabs } from '../ui'
import BodyShape from './BodyShape'

// Only on the developer's computer (import.meta.env.DEV, App.tsx): the app screens shown in the landing page
// slides (public/landing/*.png), drawn with MADE-UP people and numbers (never a real account).
// /dev/landing/:which?lang=ka|en, which = clients · client · program · calendar · inbox · today · food · progress.
// Pictures: headless Chrome at 390×720, scale 1.25 (docs/PROJECT_STATUS.md, "Landing pictures").

const KA = lang === 'ka'
const ka = (k: string, e: string) => (KA ? k : e)

const COACH_TABS: [string, string][] = [['Clients', 'users'], ['Programs', 'clipboard'], ['Calendar', 'calendar'], ['Inbox', 'message']]
const CLIENT_TABS: [string, string][] = [['Today', 'clipboard'], ['Nutrition', 'leaf'], ['Progress', 'trend'], ['Chat', 'message']]

function Tabs({ items, on }: { items: [string, string][]; on: number }) {
  return (
    <nav className="sk-tabs sticky bottom-0 z-10 flex justify-around border-t border-line bg-page px-2 pb-3 pt-2">
      {items.map(([l, icon], i) => (
        <span key={l} className={`flex min-w-[72px] flex-col items-center gap-1 text-[11px] ${i === on ? 'font-bold text-ink' : 'font-medium text-mut'}`}>
          <span className={`flex h-[30px] w-14 items-center justify-center rounded-full ${i === on ? 'bg-pri-soft' : ''}`}><Icon name={icon} className="h-5 w-5" /></span>
          {t(l)}
        </span>
      ))}
    </nav>
  )
}

function Phone({ children, tabs, on }: { children: React.ReactNode; tabs: [string, string][]; on: number }) {
  return (
    <div className="flex h-[720px] w-[390px] flex-col overflow-hidden bg-page">
      <main className="flex flex-1 flex-col overflow-hidden px-4 pt-5">{children}</main>
      <Tabs items={tabs} on={on} />
    </div>
  )
}

const back = (
  <span className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] bg-white/10 text-white"><Icon name="back" className="h-5 w-5" /></span>
)

// 1. coach: the clients list
const CLIENTS: [string, string, 'ok' | 'pri' | 'warn', string][] = KA
  ? [['ნინო ბერიძე', 'ძალა 3 დღე · დღეს ივარჯიშა', 'ok', 'Active'], ['ლუკა კაპანაძე', 'წონის კლება 4 დღე · 3 დღე ჩუმადაა', 'pri', 'Check in'], ['მარიამ წერეთელი', 'ფორმა 3 დღე · დღეს ივარჯიშა', 'ok', 'Active'], ['სანდრო გელაშვილი', 'შეჩერებულია 1 დეკ-მდე', 'warn', 'Paused'], ['ანა მაისურაძე', 'ძალა 4 დღე · გუშინ ივარჯიშა', 'ok', 'Active'], ['დათო მესხი', 'მასა 4 დღე · გუშინ ივარჯიშა', 'ok', 'Active']]
  : [['Nino Beridze', 'Strength 3-day · trained today', 'ok', 'Active'], ['Luka Kapanadze', 'Fat loss 4-day · 3 days quiet', 'pri', 'Check in'], ['Mariam Tsereteli', 'Shape 3-day · trained today', 'ok', 'Active'], ['Sandro Gelashvili', 'Paused until Dec 1', 'warn', 'Paused'], ['Ana Maisuradze', 'Strength 4-day · trained yesterday', 'ok', 'Active'], ['Dato Meskhi', 'Mass 4-day · trained yesterday', 'ok', 'Active']]
function Clients() {
  return (
    <Phone tabs={COACH_TABS} on={0}>
      <Screen
        top={
          <>
            <div className="flex h-12 items-center justify-between">
              <Avatar name={ka('ნიკა', 'Nika')} size={40} />
              <span className="flex h-10 items-center gap-1.5 rounded-[10px] bg-pri pl-2.5 pr-3.5 text-sm font-bold text-on-pri"><Icon name="plus" className="h-[18px] w-[18px]" strokeWidth={2.5} />{t('Add client')}</span>
            </div>
            <div className="mt-5 flex items-baseline justify-between gap-3">
              <h1 className="big text-[32px]">{t('Clients')}</h1>
              <p className="text-sm text-hero-mut"><b className="font-semibold text-white">12</b> {t('Active')}</p>
            </div>
            <div className="mt-5">
              <TopTabs label="" value="all" onChange={() => {}} items={[{ value: 'all', count: 12, label: t('Clients') }, { value: 'invited', count: 2, label: t('Invited') }, { value: 'ended', count: 1, label: t('Ended') }]} />
            </div>
          </>
        }
      >
        <div className={list}>
          {CLIENTS.map(([n, s, tone, c]) => (
            <div key={n} className={row}>
              <Avatar name={n} size={46} />
              <span className="min-w-0 flex-1"><b className="block truncate">{n}</b><span className="block truncate text-sm text-mut">{s}</span></span>
              <Chip tone={tone}>{t(c)}</Chip>
            </div>
          ))}
        </div>
      </Screen>
    </Phone>
  )
}

// 2. coach: one client's page
function Client() {
  const name = ka('მარიამ წერეთელი', 'Mariam Tsereteli')
  return (
    <Phone tabs={COACH_TABS} on={0}>
      <Screen
        top={
          <>
            <div className="flex h-12 items-center justify-between gap-2">{back}<span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-white/10 text-white"><Icon name="dots" className="h-5 w-5" /></span></div>
            <div className="mt-3 flex items-center gap-3.5">
              <Avatar name={name} size={60} />
              <div className="min-w-0"><h1 className="big truncate text-[26px]">{name}</h1><div className="mt-2"><Chip tone="ok">{t('Active')}</Chip></div></div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/12 pt-4">
              <div><p className="big text-[22px]">3<span className="text-[15px] font-medium text-hero-mut"> / 7</span></p><p className="mt-1.5 text-[13px] text-hero-mut">{t('Days trained')}</p></div>
              <div><p className="big text-[22px]">64.2<span className="text-[15px] font-medium text-hero-mut"> {t('kg')}</span></p><p className="mt-1.5 text-[13px] font-semibold text-ok">-1.4 {t('kg')}</p></div>
              <div><p className="big text-[22px]">{t('Today')}</p><p className="mt-1.5 text-[13px] text-hero-mut">{t('Last workout')}</p></div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <span className="flex h-12 items-center justify-center gap-2 rounded-[14px] bg-white/10 px-2 text-[15px] font-bold leading-tight"><Icon name="message" className="h-5 w-5" />{t('Message')}</span>
              <span className="flex h-12 items-center justify-center rounded-[14px] bg-pri px-2 text-center text-[14px] font-extrabold leading-tight text-on-pri">{t('Assign program')}</span>
            </div>
            <div className="mt-4">
              <TopTabs label="" value="train" onChange={() => {}} items={[{ value: 'train', label: t('Workout') }, { value: 'food', label: t('Nutrition') }, { value: 'body', label: t('Progress') }]} />
            </div>
          </>
        }
      >
        <div className={`${card} flex items-start justify-between gap-3`}>
          <div className="min-w-0"><p className="text-sm text-mut">{t('Program')}</p><p className="font-extrabold">{ka('ფორმა · 3 დღე', 'Shape · 3 days')}</p><p className="mt-0.5 text-[13px] leading-snug text-mut">{t('Runs until you assign a new one or unassign it.')}</p></div>
          <span className="flex h-10 flex-none items-center rounded-[12px] bg-field px-3.5 text-sm font-bold">{t('Unassign')}</span>
        </div>
        <div className={`${card} flex flex-col gap-3`}>
          <div className="flex items-start justify-between gap-3">
            <div><p className="big text-[19px]">{t('Current workout')}</p><p className="font-extrabold">{ka('დღე 2 · ზედა ნაწილი', 'Day 2 · Upper body')}</p></div>
            <Chip>{t('Not started')}</Chip>
          </div>
          <span className="text-sm font-extrabold text-pri-ink">{t('Change day')}</span>
          <span className="flex h-12 items-center justify-center rounded-[14px] border-[1.5px] border-line font-bold">{t('Log sets (optional)')}</span>
          <span className="flex h-12 items-center justify-center rounded-[14px] bg-pri font-extrabold text-on-pri">{t('Mark done – trained with me')}</span>
        </div>
      </Screen>
    </Phone>
  )
}

// 3. coach: the program builder
const PEXS: [string, number, number, boolean][] = KA
  ? [['შტანგის წოლით აწევა', 4, 8, true], ['ჰანტელებით დახრილ სკამზე', 3, 10, true], ['მხრების აწევა', 3, 10, false], ['ზედა ბლოკის დაწევა', 3, 12, true], ['ტრიცეფსი ბლოკზე', 3, 12, false]]
  : [['Barbell bench press', 4, 8, true], ['Incline dumbbell press', 3, 10, true], ['Shoulder press', 3, 10, false], ['Lat pulldown', 3, 12, true], ['Triceps pushdown', 3, 12, false]]
function Program() {
  const days = KA ? ['ზედა', 'ქვედა', 'მთელი სხეული'] : ['Upper', 'Lower', 'Full body']
  return (
    <Phone tabs={COACH_TABS} on={1}>
      <Screen
        top={
          <>
            <div className="flex h-12 items-center gap-3">{back}<p className="text-[15px] font-semibold text-hero-mut">{t('Program builder')}</p></div>
            <div className="mt-3 flex gap-2.5">
              <span className="flex h-12 min-w-0 flex-1 items-center rounded-[14px] border border-white/20 bg-white/5 px-4 truncate text-[19px] font-extrabold">{ka('ფორმა', 'Shape')}</span>
              <span className="flex h-12 flex-none items-center rounded-[14px] bg-pri px-4 text-sm font-extrabold text-on-pri">{t('Save name')}</span>
            </div>
            <div className="mt-4 flex items-end gap-5">
              {days.map((d, i) => <span key={d} className={`pb-2 text-[16px] ${i === 0 ? 'font-extrabold text-white shadow-[inset_0_-3px_0_var(--color-pri)]' : 'font-medium text-hero-mut'}`}>{d}</span>)}
              <span className="ml-auto flex h-10 w-10 items-center justify-center rounded-[12px] border border-dashed border-white/30"><Icon name="plus" className="h-5 w-5" /></span>
            </div>
          </>
        }
      >
        <div className={list}>
          {PEXS.map(([n, s, r, v]) => (
            <div key={n} className="flex items-center gap-3 border-b border-line px-3 py-3 last:border-b-0">
              <span className={`flex h-12 w-12 flex-none items-center justify-center rounded-[13px] ${v ? 'bg-hero text-white' : 'bg-field text-[10px] font-extrabold text-mut'}`}>{v ? <Icon name="play" className="h-4 w-4" /> : t('TEXT')}</span>
              <span className="min-w-0 flex-1"><span className="block truncate font-extrabold">{n}</span><span className="block text-sm text-mut">{t('{sets} sets · {reps} reps', { sets: s, reps: r })}</span></span>
              <Icon name="dots" className="h-5 w-5 text-mut" />
            </div>
          ))}
        </div>
        <span className="flex h-14 items-center justify-center gap-2 rounded-[16px] border-[1.5px] border-dashed border-line2 font-extrabold text-pri-ink"><Icon name="plus" className="h-5 w-5" />{t('Add exercise from library')}</span>
      </Screen>
    </Phone>
  )
}

// 4. coach: calendar + session packs
function Calendar() {
  const DAYS = KA ? ['ორშ', 'სამ', 'ოთხ', 'ხუთ', 'პარ', 'შაბ', 'კვი'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const sessions: [string, string, string][] = [['09:00', ka('ნინო ბერიძე', 'Nino Beridze'), ka('ძალა', 'Strength')], ['18:30', ka('დათო მესხი', 'Dato Meskhi'), ka('მასა', 'Mass')]]
  const packs: [string, number, number][] = [[ka('ნინო ბერიძე', 'Nino Beridze'), 5, 12], [ka('დათო მესხი', 'Dato Meskhi'), 2, 8]]
  return (
    <Phone tabs={COACH_TABS} on={2}>
      <Screen
        top={
          <>
            <div className="mt-1 flex items-start justify-between gap-3">
              <div><h1 className="big text-[32px]">{t('Calendar')}</h1><p className="mt-1 text-sm text-hero-mut">{ka('ნოემბერი 2026', 'November 2026')}</p></div>
              <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-pri text-on-pri"><Icon name="plus" className="h-6 w-6" strokeWidth={2.5} /></span>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {DAYS.map((d, i) => (
                <span key={d} className={`flex flex-col items-center gap-0.5 rounded-[12px] py-2 ${i === 3 ? 'bg-pri text-on-pri' : 'bg-white/8'}`}>
                  <span className={`text-[11px] ${i === 3 ? 'font-bold' : 'text-hero-mut'}`}>{d}</span>
                  <span className="big text-[19px]">{16 + i}</span>
                  <span className={`h-1.5 w-1.5 rounded-full ${i === 6 ? '' : i === 3 ? 'bg-ink' : 'bg-pri'}`} />
                </span>
              ))}
            </div>
          </>
        }
      >
        <p className="px-1 text-sm font-bold text-mut">{ka('ხუთშაბათი, 19 ნოემბერი', 'Thursday, Nov 19')}</p>
        {sessions.map(([tm, n, p]) => (
          <div key={tm} className="flex items-center gap-3">
            <span className="w-12 flex-none font-extrabold tabular-nums text-mut">{tm}</span>
            <div className="flex min-w-0 flex-1 items-center gap-3 rounded-[16px] border-l-[3px] border-pri bg-card p-3">
              <Avatar name={n} size={40} />
              <span className="min-w-0 flex-1"><b className="block truncate">{n}</b><span className="block truncate text-sm text-mut">{p} · 60 {t('min')}</span></span>
              <Chip tone="ok">{t('Confirmed')}</Chip>
            </div>
          </div>
        ))}
        <div className={card}>
          <p className="big text-[19px]">{t('Session packs')}</p>
          {packs.map(([n, u, tot]) => (
            <div key={n} className="mt-3 border-t border-line pt-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><b className="block">{n}</b><span className="block text-[13px] text-mut">{t('{used} of {total} used · counts finished workouts · tap to edit', { used: u, total: tot })}</span></div>
                <Chip tone="ok">{t('Plenty left')}</Chip>
              </div>
              <div className="mt-2"><Bar pct={(u / tot) * 100} tone="pri" /></div>
            </div>
          ))}
        </div>
      </Screen>
    </Phone>
  )
}

// 5. coach: inbox + automations
function Inbox() {
  const chats: [string, string, string][] = KA
    ? [['ნინო ბერიძე', 'შენ: შესანიშნავი ვარჯიში იყო 💪', '18:42'], ['ლუკა კაპანაძე', 'ხვალ 9-ზე შეგვიძლია?', '17:05'], ['მარიამ წერეთელი', 'წონა ჩავწერე', '15:30'], ['დათო მესხი', 'შენ: ცილა დაამატე ვახშამზე', '12:10'], ['ანა მაისურაძე', 'მადლობა!', 'გუშინ']]
    : [['Nino Beridze', 'You: Great workout today 💪', '18:42'], ['Luka Kapanadze', 'Can we do 9 tomorrow?', '17:05'], ['Mariam Tsereteli', 'Logged my weight', '15:30'], ['Dato Meskhi', 'You: Add protein at dinner', '12:10'], ['Ana Maisuradze', 'Thank you!', 'Yesterday']]
  return (
    <Phone tabs={COACH_TABS} on={3}>
      <Screen
        top={
          <>
            <h1 className="big mt-1 text-[32px]">{t('Inbox')}</h1>
            <div className="mt-4 flex items-center gap-3 rounded-[16px] bg-white/8 p-3.5">
              <span className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] bg-pri/20 text-pri"><Icon name="bolt" className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1"><b className="block">{t('Automations')}</b><span className="block text-[13px] text-hero-mut">{t('Welcome message on')} · {ka('შეხსენება ჩართულია', 'Nudge on')}</span></span>
              <span className="flex h-10 flex-none items-center rounded-[12px] bg-pri px-3.5 text-sm font-extrabold text-on-pri">{t('Manage')}</span>
            </div>
            <div className="mt-4">
              <TopTabs label="" value="all" onChange={() => {}} items={[{ value: 'all', count: 12, label: t('Clients') }, { value: 'ended', count: 1, label: t('Ended') }]} />
            </div>
          </>
        }
      >
        <div className={list}>
          {chats.map(([n, m, tm], i) => (
            <div key={n} className={row}>
              <Avatar name={n} size={46} />
              <span className="min-w-0 flex-1"><b className="block truncate">{n}</b><span className={`block truncate text-sm ${i === 1 ? 'font-bold text-ink' : 'text-mut'}`}>{m}</span></span>
              <span className="flex flex-none flex-col items-end gap-1"><span className="text-xs text-mut">{tm}</span>{i === 1 && <span className="h-2.5 w-2.5 rounded-full bg-pri" />}</span>
            </div>
          ))}
        </div>
      </Screen>
    </Phone>
  )
}

// 6. trainee: today's workout
function Today() {
  const sets: [number, number, boolean][] = [[40, 10, true], [40, 10, true], [42.5, 8, false]]
  return (
    <Phone tabs={CLIENT_TABS} on={0}>
      <Screen
        top={
          <>
            <div className="flex items-center justify-between gap-3">
              <span className="flex h-11 min-w-0 items-center gap-2 rounded-full bg-white/10 pl-1.5 pr-3.5">
                <Avatar name={ka('ნიკა', 'Nika')} size={32} />
                <span className="truncate text-sm font-bold">{t('Coach {name}', { name: ka('ნიკა ჯაფარიძე', 'Nika Japaridze') })}</span>
                <Icon name="next"className="h-4 w-4 flex-none text-hero-mut" />
              </span>
            </div>
            <p className="mt-4 truncate text-sm font-medium text-hero-mut">{ka('დღე 1 · ფეხები', 'Day 1 · Legs')}</p>
            <div className="mt-1 flex items-end justify-between gap-3">
              <h1 className="big text-[28px] leading-tight">{t("Today's workout")}</h1>
              <div className="flex-none text-right"><p className="big text-[36px] leading-none">2<span className="text-[20px] text-hero-mut">/9</span></p><p className="mt-1 text-xs text-hero-mut">{t('sets')}</p></div>
            </div>
            <div className="mt-3"><Bar pct={22} tone="pri" onDark /></div>
            <div className="mt-3.5 flex items-center justify-between gap-3 rounded-[16px] bg-white/8 p-3.5">
              <div className="min-w-0 flex-1"><b className="block text-sm">{t('Sessions with your coach')}</b><span className="block text-[13px] text-hero-mut">{t('{used} of {total} done', { used: 4, total: 12 })}</span><div className="mt-2"><Bar pct={33} tone="pri" onDark /></div></div>
              <p className="flex-none"><span className="big text-[30px]">8</span> <span className="text-sm text-hero-mut">{t('left')}</span></p>
            </div>
          </>
        }
      >
        <div className={`${card} flex flex-col gap-2.5`}>
          <div><b className="block text-[17px]">{ka('გობლეტ სქვოთი', 'Goblet squat')}</b><span className="text-sm text-mut">3 × 10</span></div>
          {sets.map(([w, r, done], i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-12 flex-none text-[13px] font-bold text-mut">{t('Set {n}', { n: i + 1 })}</span>
              <span className="flex h-11 flex-1 items-center justify-between rounded-[12px] bg-field px-3"><b className="tabular-nums">{w}</b><span className="text-xs font-bold text-mut">{t('kg')}</span></span>
              <span className="flex h-11 flex-1 items-center justify-between rounded-[12px] bg-field px-3"><b className="tabular-nums">{r}</b><span className="text-xs font-bold text-mut">{t('reps')}</span></span>
              <span className={`flex h-11 w-11 flex-none items-center justify-center rounded-[12px] ${done ? 'bg-ok text-white' : 'border-[1.5px] border-line2'}`}>{done && <Icon name="check" className="h-5 w-5" strokeWidth={3} />}</span>
            </div>
          ))}
        </div>
      </Screen>
    </Phone>
  )
}

// 7. trainee: food
const MEALS: [string, string, number][] = KA
  ? [['საუზმე', 'შვრია, რძე, ბანანი', 520], ['სადილი', 'ქათამი, ბრინჯი, სალათა', 640], ['წახემსება', 'იოგურტი, თხილი', 220]]
  : [['Breakfast', 'Oats, milk, banana', 520], ['Lunch', 'Chicken, rice, salad', 640], ['Snack', 'Yogurt, walnuts', 220]]
function Food() {
  return (
    <Phone tabs={CLIENT_TABS} on={1}>
      <Screen
        top={
          <>
            <h1 className="big mt-2 text-[32px]">{t('Nutrition')}</h1>
            <p className="mb-4 mt-1 text-sm text-hero-mut">{ka('დღეს', 'Today')}</p>
            <IntakeSummary dark eaten={{ kcal: 1380, protein_g: 112, carbs_g: 150, fat_g: 38 }} target={{ kcal: 2100, protein_g: 150, carbs_g: 230, fat_g: 65 }} />
          </>
        }
      >
        {MEALS.map(([m, f, k]) => (
          <div key={m} className={`${card} flex items-center gap-3`}>
            <span className="min-w-0 flex-1"><b className="block">{m}</b><span className="block truncate text-sm text-mut">{f}</span></span>
            <span className="font-extrabold tabular-nums">{k} <span className="text-sm font-semibold text-mut">{t('kcal')}</span></span>
          </div>
        ))}
      </Screen>
    </Phone>
  )
}

// 8. trainee: progress (measurements + body drawing)
const M_ROWS: MRow[] = [
  { id: '2', measured_on: '2026-11-15', weight_kg: 64.2, parts: { waist: 71, chest: 90, hips: 97 } },
  { id: '1', measured_on: '2026-09-01', weight_kg: 68.0, parts: { waist: 78, chest: 93, hips: 102 } },
]
function Progress() {
  const tiles: [string, number, number][] = [['Waist', 71, -7], ['Chest', 90, -3], ['Hips', 97, -5]]
  return (
    <Phone tabs={CLIENT_TABS} on={2}>
      <div className="-mx-4 -mt-5 flex flex-1 flex-col gap-2 overflow-hidden bg-page px-4 pt-5">
        <div className="flex items-center justify-between px-1">
          <p className="big text-[19px]">{t('Measurements')}</p>
          <span className="text-sm font-extrabold text-pri-ink">{t('Change what I track')}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {tiles.map(([k, v, d]) => (
            <div key={k} className="min-w-0 rounded-[16px] bg-card p-3">
              <p className="truncate text-xs text-mut">{t(k)}</p>
              <p className="big text-[22px]">{v} {t('cm')}</p>
              <span className="mt-1 inline-block"><Chip tone="ok">{d.toFixed(1)} {t('cm')}</Chip></span>
            </div>
          ))}
        </div>
        <BodyShape rows={M_ROWS} goal="lose" box={card} />
      </div>
    </Phone>
  )
}

export default function DevLandingShots() {
  const { which } = useParams()
  const want = new URLSearchParams(window.location.search).get('lang')
  if ((want === 'en' || want === 'ka') && want !== lang) {
    setLang(want)
    return null
  }
  const pages: Record<string, () => React.ReactElement> = { clients: Clients, client: Client, program: Program, calendar: Calendar, inbox: Inbox, today: Today, food: Food, progress: Progress }
  const Page = pages[which ?? ''] ?? Clients
  return <Page />
}
