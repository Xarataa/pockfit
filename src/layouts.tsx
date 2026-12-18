import { Suspense, useEffect, useRef } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useFeature } from './lib/features'
import { Icon, PlateLoader } from './ui'
import { t } from './lib/i18n'
import InstallBanner from './InstallBanner'
import { syncSkin } from './lib/skin'
import { currentUser, supabase } from './lib/supabase'
import { AppRatingPrompt } from './pages/AppRating'
import NotifyAsk from './NotifyAsk'

type TabDef = { to: string; label: string; icon: string; match: (path: string) => boolean }

const coachTabs: TabDef[] = [
  { to: '/coach', label: 'Clients', icon: 'users', match: (p) => p === '/coach' || p.startsWith('/coach/clients') || p.startsWith('/coach/settings') },
  { to: '/coach/programs', label: 'Programs', icon: 'clipboard', match: (p) => p.startsWith('/coach/programs') || p.startsWith('/coach/exercises') },
  { to: '/coach/calendar', label: 'Calendar', icon: 'calendar', match: (p) => p.startsWith('/coach/calendar') },
  { to: '/coach/inbox', label: 'Chat', icon: 'message', match: (p) => p.startsWith('/coach/inbox') || p.startsWith('/coach/automations') || p.startsWith('/coach/market') },
]

const clientTabs: TabDef[] = [
  { to: '/client', label: 'Today', icon: 'clipboard', match: (p) => p === '/client' || p.startsWith('/client/settings') || p.startsWith('/client/history') || p.startsWith('/client/plates') || p.startsWith('/client/find') },
  { to: '/client/nutrition', label: 'Nutrition', icon: 'leaf', match: (p) => p.startsWith('/client/nutrition') },
  { to: '/client/progress', label: 'Progress', icon: 'trend', match: (p) => p.startsWith('/client/progress') },
  { to: '/client/chat', label: 'Chat', icon: 'message', match: (p) => p.startsWith('/client/chat') || p.startsWith('/client/coach') || p.startsWith('/client/market') },
]

function TabBar({ tabs }: { tabs: TabDef[] }) {
  const { pathname } = useLocation()
  return (
    <nav
      aria-label={t('Main')}
      className="sk-tabs sticky bottom-0 z-10 flex justify-around border-t border-line bg-page px-2 pt-2"
      style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom))' }}
    >
      {tabs.map((tab) => {
        const on = tab.match(pathname)
        return (
          <Link
            key={tab.to}
            to={tab.to}
            aria-current={on ? 'page' : undefined}
            className={`flex min-w-0 flex-1 flex-col items-center gap-1 text-[11px] ${on ? 'font-bold text-ink' : 'font-medium text-mut'}`}
          >
            <span className={`flex h-[30px] w-14 items-center justify-center rounded-full ${on ? 'sk-tab-on bg-pri-soft' : ''}`}>
              <Icon name={tab.icon} className="h-5 w-5" />
            </span>
            <span className="max-w-full truncate px-0.5">{t(tab.label)}</span>
          </Link>
        )
      })}
    </nav>
  )
}

// Home (switch 'home', pages/Home.tsx): a middle tab, and the first screen after logging in and after
// opening the app (log in and the installed app land on /coach or /client, then jump to Home). It happens
// once per log-in per app open, so later taps on Clients / Today stay there. A link that opens another
// screen (a notification, ?c=) is left alone.
let homeShownFor: string | null = null
supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') homeShownFor = null
})
const homeTab = (base: '/coach' | '/client'): TabDef => ({ to: `${base}/home`, label: 'Home', icon: 'home', match: (p) => p.startsWith(`${base}/home`) })

function Shell({ tabs, base }: { tabs: TabDef[]; base: '/coach' | '/client' }) {
  // the account's skin (lib/skin.ts), once per app open
  useEffect(() => {
    syncSkin()
  }, [])
  const homeOn = useFeature('home')
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const mountedAt = useRef(0)
  useEffect(() => {
    if (!mountedAt.current) mountedAt.current = Date.now()
  }, [])
  useEffect(() => {
    if (!homeOn) return
    let stale = false
    currentUser().then((u) => {
      const id = u?.id ?? ''
      if (stale || !id || homeShownFor === id) return
      homeShownFor = id
      // the switch answer can take a moment; don't move someone who already started using another screen
      if (pathname === base && Date.now() - mountedAt.current < 10_000) navigate(`${base}/home`, { replace: true })
    })
    return () => {
      stale = true
    }
  }, [homeOn, pathname, base, navigate])
  const shown = homeOn ? [...tabs.slice(0, 2), homeTab(base), ...tabs.slice(2)] : tabs
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-page">
      <main className="flex flex-1 flex-col px-4 pb-6 pt-5">
        <InstallBanner />
        <AppRatingPrompt />
        <NotifyAsk coach={base === '/coach'} />
        {/* the tab bar stays while a screen's file downloads the first time */}
        <Suspense fallback={<PlateLoader className="pt-16" />}>
          <Outlet />
        </Suspense>
      </main>
      <TabBar tabs={shown} />
    </div>
  )
}

export function CoachLayout() {
  return <Shell tabs={coachTabs} base="/coach" />
}

export function ClientLayout() {
  return <Shell tabs={clientTabs} base="/client" />
}
