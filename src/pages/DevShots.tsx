import { useParams } from 'react-router-dom'
import { lang, setLang, t } from '../lib/i18n'
import { card, list, row } from '../styles'
import { Avatar, Bar, CheckCircle, Chip, Icon, IntakeSummary, Screen, TopTabs } from '../ui'

// Only on the developer's computer (import.meta.env.DEV, App.tsx): real app screens with example data, used
// to take the pictures for the landing page (public/landing/*.png) and the share picture (public/og.png).
// /dev/shots/coach · /dev/shots/today · /dev/shots/food · /dev/shots/og, add ?lang=en for English.
// The pictures are made with headless Chrome (see docs/PROJECT_STATUS.md, "Landing pictures").

const KA = lang === 'ka'
const CLIENTS: [string, string, 'ok' | 'pri' | 'warn', string][] = KA
  ? [['ნინო ბერიძე', 'ძალა 3 დღე · დღეს ივარჯიშა', 'ok', 'On track'], ['ლუკა კაპანაძე', 'წონის კლება 4 დღე · 3 დღე ჩუმადაა', 'pri', 'Check in'], ['მარიამ წერეთელი', 'ფორმა 3 დღე · დღეს ივარჯიშა', 'ok', 'On track'], ['სანდრო გელაშვილი', 'შეჩერებულია 1 დეკ-მდე', 'warn', 'Paused'], ['ანა მაისურაძე', 'ძალა 4 დღე · გუშინ ივარჯიშა', 'ok', 'On track']]
  : [['Nino Beridze', 'Strength 3-day · trained today', 'ok', 'On track'], ['Luka Kapanadze', 'Fat loss 4-day · 3 days quiet', 'pri', 'Check in'], ['Mariam Tsereteli', 'Shape 3-day · trained today', 'ok', 'On track'], ['Sandro Gelashvili', 'Paused until Dec 1', 'warn', 'Paused'], ['Ana Maisuradze', 'Strength 4-day · trained yesterday', 'ok', 'On track']]
const EXS: [string, string, boolean][] = KA
  ? [['შტანგის წოლით აწევა', '4 × 8 · 60 კგ', true], ['ჰანტელებით დახრილ სკამზე', '3 × 10 · 22.5 კგ', true], ['მხრების აწევა', '3 × 10', false], ['ტრიცეფსი ბლოკზე', '3 × 12', false]]
  : [['Barbell bench press', '4 × 8 · 60 kg', true], ['Incline dumbbell press', '3 × 10 · 22.5 kg', true], ['Shoulder press', '3 × 10', false], ['Triceps pushdown', '3 × 12', false]]
const MEALS: [string, string, number][] = KA
  ? [['საუზმე', 'შვრია, რძე, ბანანი', 520], ['სადილი', 'ქათამი, ბრინჯი, სალათა', 640], ['წახემსება', 'იოგურტი, თხილი', 220]]
  : [['Breakfast', 'Oats, milk, banana', 520], ['Lunch', 'Chicken, rice, salad', 640], ['Snack', 'Yogurt, walnuts', 220]]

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
const COACH_TABS: [string, string][] = [['Clients', 'users'], ['Programs', 'clipboard'], ['Calendar', 'calendar'], ['Inbox', 'message']]
const CLIENT_TABS: [string, string][] = [['Today', 'clipboard'], ['Nutrition', 'leaf'], ['Progress', 'trend'], ['Chat', 'message']]

function Phone({ children, tabs, on, tall }: { children: React.ReactNode; tabs: [string, string][]; on: number; tall?: boolean }) {
  return (
    <div className={`flex ${tall ? 'h-[1180px]' : 'h-[720px]'} w-[390px] flex-col overflow-hidden bg-page`}>
      <main className="flex flex-1 flex-col overflow-hidden px-4 pt-5">{children}</main>
      <Tabs items={tabs} on={on} />
    </div>
  )
}

function Coach() {
  return (
    <Phone tabs={COACH_TABS} on={0}>
      <Screen
        top={
          <>
            <div className="flex h-12 items-center justify-between">
              <Avatar name={KA ? 'გიორგი' : 'Giorgi'} size={40} />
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

function Today() {
  return (
    <Phone tabs={CLIENT_TABS} on={0}>
      <Screen
        top={
          <>
            <p className="mt-1 truncate text-sm font-medium text-hero-mut">{KA ? 'დღე 2 · მკერდი და მხრები' : 'Day 2 · Chest and shoulders'}</p>
            <div className="mt-1 flex items-end justify-between gap-3">
              <h1 className="big text-[32px]">{t('Today')}</h1>
              <div className="flex-none text-right">
                <p className="big text-[40px] leading-none">7<span className="text-[22px] text-hero-mut">/14</span></p>
                <p className="mt-1 text-xs text-hero-mut">{t('sets')}</p>
              </div>
            </div>
            <div className="mt-3.5"><Bar pct={50} tone="pri" onDark /></div>
          </>
        }
      >
        {EXS.map(([n, s, done], i) => (
          <div key={n} className={`${card} flex items-center gap-3 p-3.5`}>
            <CheckCircle done={done} part={!done && i === 2 ? 0.34 : 0} />
            <span className="min-w-0 flex-1"><b className={`block truncate ${done ? 'text-mut' : 'text-[17px]'}`}>{n}</b><span className="text-sm text-mut">{s}</span></span>
          </div>
        ))}
        <div className={`${card} flex items-center gap-3`}>
          <span className="text-2xl">🔥</span>
          <span><b className="block">{KA ? 'ვარჯიში ზედიზედ: 6' : '6 workouts in a row'}</b><span className="text-sm text-mut">{KA ? 'ასე გააგრძელე!' : 'Keep it going!'}</span></span>
        </div>
      </Screen>
    </Phone>
  )
}

// "normal eating" day for the food ad (dinner = khachapuri)
const MEALS2: [string, string, number][] = KA
  ? [['საუზმე', 'კვერცხი, პური', 420], ['სადილი', 'ქათამი, ბრინჯი', 780], ['წახემსება', 'თხილი, კოკა-კოლა', 400], ['ვახშამი', 'იმერული ხაჭაპური · 450 გ', 1260]]
  : [['Breakfast', 'Eggs, bread', 420], ['Lunch', 'Chicken, rice', 780], ['Snack', 'Walnuts, Coca-Cola', 400], ['Dinner', 'Imeruli khachapuri · 450 g', 1260]]
function Food({ heavy }: { heavy?: boolean }) {
  const meals = heavy ? MEALS2 : MEALS
  return (
    <Phone tabs={CLIENT_TABS} on={1}>
      <Screen
        top={
          <>
            <h1 className="big mt-2 text-[32px]">{t('Nutrition')}</h1>
            <p className="mb-4 mt-1 text-sm text-hero-mut">{KA ? 'დღეს' : 'Today'}</p>
            {heavy
              ? <IntakeSummary dark eaten={{ kcal: 2860, protein_g: 96, carbs_g: 310, fat_g: 128 }} target={{ kcal: 2000, protein_g: 160, carbs_g: 190, fat_g: 60 }} />
              : <IntakeSummary dark eaten={{ kcal: 1380, protein_g: 112, carbs_g: 150, fat_g: 38 }} target={{ kcal: 2100, protein_g: 150, carbs_g: 230, fat_g: 65 }} />}
          </>
        }
      >
        {meals.map(([m, f, k]) => (
          <div key={m} className={`${card} flex items-center gap-3`}>
            <span className="min-w-0 flex-1"><b className="block">{m}</b><span className="block truncate text-sm text-mut">{f}</span></span>
            <span className="font-extrabold tabular-nums">{k} <span className="text-sm font-semibold text-mut">{t('kcal')}</span></span>
          </div>
        ))}
      </Screen>
    </Phone>
  )
}

// a coach's client page (Last workout + Exercises), tall so a video can scroll it. Used for ad videos.
const LAST: [string, string][] = KA
  ? [['გობლეტ სქვოთი', '40×10, 40×10, 42.5×8'], ['რუმინული დედლიფტი', '50×10, 50×10, 50×10'], ['ჰიპ თრასტი', '70×12, 70×12, 75×10'], ['ლანჯი სიარულით', '12×12, 12×12, 12×12']]
  : [['Goblet squat', '40×10, 40×10, 42.5×8'], ['Romanian deadlift', '50×10, 50×10, 50×10'], ['Hip thrust', '70×12, 70×12, 75×10'], ['Walking lunge', '12×12, 12×12, 12×12']]
const kg = (n: number) => `${n} ${t('kg')}`
function Spark({ d }: { d: string }) {
  return <svg viewBox="0 0 64 22" width={64} height={22} className="flex-none" aria-hidden="true"><path d={d} fill="none" stroke="var(--color-sec)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
}
function Client() {
  const name = KA ? 'ნინო ბერიძე' : 'Nino Beridze'
  const exs: [string, React.ReactNode, string][] = [
    [LAST[0][0], <b key="ready" className="text-ok-ink">{t('Ready to go up?')}</b>, 'M2,19 L22,15 L42,10 L62,4'],
    [LAST[1][0], t('Last {last} · Best {best}', { last: `${kg(50)} × 10`, best: kg(52.5) }), 'M2,14 L22,10 L42,12 L62,8'],
    [LAST[2][0], <b key="target" className="text-sec-ink">{t('Target {text}', { text: `${kg(75)} × 12` })}</b>, 'M2,18 L22,14 L42,9 L62,6'],
    [LAST[3][0], t('Last {last} · Best {best}', { last: `${kg(12)} × 12`, best: kg(14) }), 'M2,12 L22,12 L42,9 L62,9'],
  ]
  return (
    <Phone tabs={COACH_TABS} on={0} tall>
      <Screen
        top={
          <>
            <div className="flex h-12 items-center justify-between gap-2">
              <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-white/10 text-white"><Icon name="back" className="h-5 w-5" /></span>
              <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-white/10 text-white"><Icon name="dots" className="h-5 w-5" /></span>
            </div>
            <div className="mt-4 flex items-center gap-3.5">
              <Avatar name={name} size={64} />
              <div className="min-w-0"><h1 className="big truncate text-[30px]">{name}</h1><div className="mt-2"><Chip tone="ok">{t('Active')}</Chip></div></div>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/12 pt-4">
              <div><p className="big text-[22px]">3<span className="text-[15px] font-medium text-hero-mut"> / 7</span></p><p className="mt-1.5 text-[13px] text-hero-mut">{t('Days trained')}</p></div>
              <div><p className="big text-[22px]">61.4<span className="text-[15px] font-medium text-hero-mut"> {t('kg')}</span></p><p className="mt-1.5 text-[13px] font-semibold text-ok">-1.8 {t('kg')}</p></div>
              <div><p className="big text-[22px]">{t('Today')}</p><p className="mt-1.5 text-[13px] text-hero-mut">{t('Last workout')}</p></div>
            </div>
          </>
        }
      >
        <div className="flex flex-col gap-2 rounded-[16px] bg-card p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0"><p className="big text-[18px]">{t('Last workout')}</p><p className="truncate text-sm text-mut">{KA ? 'დღეს · დღე 1 · ფეხები' : 'Today · Day 1 · Legs'}</p></div>
            <Chip tone="ok">{t('Done')}</Chip>
          </div>
          <ul className="flex flex-col gap-1.5 text-sm">
            {LAST.map(([n, s]) => <li key={n}><b>{n}</b><span className="text-mut">: </span><span className="tabular-nums text-mut">{s}</span></li>)}
          </ul>
        </div>
        <div className="overflow-hidden rounded-[16px] bg-card">
          <div className="px-4 pt-4"><p className="big text-[18px]">{t('Exercises')}</p><p className="mt-0.5 text-sm text-mut">{t('Tap one to see history and set a target. Your client sees the target in Today.')}</p></div>
          <ul className="mt-2">
            {exs.map(([n, s, d]) => (
              <li key={n} className="flex items-center gap-3 border-t border-line px-4 py-2.5">
                <span className="min-w-0 flex-1"><span className="block truncate font-bold">{n}</span><span className="block truncate text-[13px] text-mut">{s}</span></span>
                <Spark d={d} /><Icon name="down" className="h-5 w-5 flex-none text-mut" />
              </li>
            ))}
          </ul>
        </div>
      </Screen>
    </Phone>
  )
}

// the coach's view of a client's food (Nutrition targets + Food history), tall so a video can scroll it.
function ClientFood() {
  const name = KA ? 'დათო მესხი' : 'Dato Meskhi'
  const KD: Record<number, string> = { 10: 'სამ, 10 ნოე', 11: 'ოთხ, 11 ნოე', 12: 'ხუთ, 12 ნოე', 13: 'პარ, 13 ნოე', 16: 'ორშ, 16 ნოე' }
  const day = (d: number) => KA ? KD[d] : new Date(2026, 10, d).toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })
  const week: [string, number, string][] = [
    [t('Today'), 2860, '96 · 310 · 128'], [day(13), 2540, '102 · 280 · 110'], [day(12), 2710, '90 · 300 · 121'],
    [day(11), 1980, '150 · 190 · 62'], [day(10), 2620, '98 · 290 · 115'],
  ]
  return (
    <Phone tabs={COACH_TABS} on={0} tall>
      <Screen
        top={
          <>
            <div className="flex h-12 items-center justify-between gap-2">
              <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-white/10 text-white"><Icon name="back" className="h-5 w-5" /></span>
              <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-white/10 text-white"><Icon name="dots" className="h-5 w-5" /></span>
            </div>
            <div className="mt-4 flex items-center gap-3.5">
              <Avatar name={name} size={64} />
              <div className="min-w-0"><h1 className="big truncate text-[30px]">{name}</h1><div className="mt-2"><Chip tone="ok">{t('Active')}</Chip></div></div>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/12 pt-4">
              <div><p className="big text-[22px]">4<span className="text-[15px] font-medium text-hero-mut"> / 7</span></p><p className="mt-1.5 text-[13px] text-hero-mut">{t('Days trained')}</p></div>
              <div><p className="big text-[22px]">92.0<span className="text-[15px] font-medium text-hero-mut"> {t('kg')}</span></p><p className="mt-1.5 text-[13px] font-semibold text-hero-mut">0.0 {t('kg')}</p></div>
              <div><p className="big text-[22px]">{t('Today')}</p><p className="mt-1.5 text-[13px] text-hero-mut">{t('Last workout')}</p></div>
            </div>
          </>
        }
      >
        <div className={`${card} flex flex-col gap-3`}>
          <div className="flex items-center justify-between"><p className="big text-[19px]">{t('Nutrition targets')}</p><span className="px-1 font-extrabold text-pri-ink">{t('Edit')}</span></div>
          <p className="text-sm text-mut">{t('Eaten today')}</p>
          <IntakeSummary eaten={{ kcal: 2860, protein_g: 96, carbs_g: 310, fat_g: 128 }} target={{ kcal: 2000, protein_g: 160, carbs_g: 190, fat_g: 60 }} />
        </div>
        <div className={`${card} flex flex-col gap-3`}>
          <div className="min-w-0"><p className="big text-[19px]">{t('Food history')}</p><p className="text-sm text-mut">{day(10)} – {day(16)}</p></div>
          <p className="text-sm text-mut">{t('Logged {n} of {d} days · average {kcal} kcal', { n: 5, d: 5, kcal: 2542 })}</p>
          <div className="flex flex-col">
            {week.map(([l, k, m], i) => (
              <div key={l} className="border-t border-line py-2.5 first:border-t-0">
                <span className="flex w-full items-center justify-between gap-2"><span className="font-bold">{l}</span><span className="flex items-center gap-1 text-sm tabular-nums"><b>{k}</b><span className="text-mut">/ 2000 {t('kcal')}</span><Icon name={i === 0 ? 'up' : 'down'} className="h-4 w-4 text-mut" /></span></span>
                <div className="mt-1.5"><Bar pct={(k / 2000) * 100} tone={k / 2000 > 1.1 ? 'danger' : 'ok'} /></div>
                <span className="mt-1.5 block text-xs tabular-nums text-mut">{t('P')} {m.split(' · ')[0]} · {t('C')} {m.split(' · ')[1]} · {t('F')} {m.split(' · ')[2]}</span>
                {i === 0 && (
                  <div className="mt-2 flex flex-col gap-2 rounded-[14px] bg-field p-3">
                    {MEALS2.map(([meal, f, kc]) => <div key={meal}><p className="text-xs font-extrabold text-mut">{meal} · {kc} {t('kcal')}</p><p className="text-sm">{f}</p></div>)}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </Screen>
    </Phone>
  )
}

// the share picture (1200 × 630) for Facebook, Messenger, Viber...
function Og() {
  return (
    <div className="flex h-[630px] w-[1200px] items-center gap-14 overflow-hidden bg-hero px-20 text-white">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-4">
          <img src="/icon-512.png" alt="" width={96} height={96} className="h-24 w-24 rounded-[24px]" />
          <span className="big text-[72px]">Pock<span className="text-pri">Fit</span></span>
        </div>
        <p className="big mt-8 text-[46px] leading-[1.1]">მთელი ფიტნესი შენს ჯიბეში.</p>
        <p className="mt-3 text-[28px] font-semibold text-hero-mut">Whole fitness in your pocket.</p>
        <p className="mt-8 text-[24px] text-hero-mut">{KA ? 'მწვრთნელებისა და მოვარჯიშეებისთვის · www.pockfit.ge' : 'For coaches and trainees · www.pockfit.ge'}</p>
      </div>
      <img src={`/landing/today-${lang}.png`} alt="" width={300} height={554} className="h-[554px] w-[300px] flex-none rounded-[34px] border-[6px] border-white/15 shadow-2xl" />
    </div>
  )
}

export default function DevShots() {
  const { which } = useParams()
  const want = new URLSearchParams(window.location.search).get('lang')
  if ((want === 'en' || want === 'ka') && want !== lang) {
    setLang(want)
    return null
  }
  if (which === 'coach') return <Coach />
  if (which === 'food') return <Food />
  if (which === 'og') return <Og />
  if (which === 'client') return <Client />
  if (which === 'food2') return <Food heavy />
  if (which === 'clientfood') return <ClientFood />
  return <Today />
}
