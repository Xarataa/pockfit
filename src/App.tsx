import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ClientLayout, CoachLayout } from './layouts'
import { supabase } from './lib/supabase'
import { IN_STORE_APP } from './lib/native'
import { PlateLoader } from './ui'
import CoachWaiting from './pages/CoachWaiting'
import CoachWelcome from './pages/CoachWelcome'
import Blocked from './pages/Blocked'
import Plans, { BillingGate, BillingPage } from './pages/Billing'
import ScrollToTop from './ScrollToTop'
const Clients = lazy(() => import('./pages/Clients'))
const ClientDetail = lazy(() => import('./pages/ClientDetail'))
const Automations = lazy(() => import('./pages/Automations'))
const Calendar = lazy(() => import('./pages/Calendar'))
const Exercises = lazy(() => import('./pages/Exercises'))
const Inbox = lazy(() => import('./pages/Inbox'))
const Login = lazy(() => import('./pages/Login'))
const Landing = lazy(() => import('./pages/Landing'))
const Nutrition = lazy(() => import('./pages/Nutrition'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Refund = lazy(() => import('./pages/Refund'))
const Terms = lazy(() => import('./pages/Terms'))
const Cookies = lazy(() => import('./pages/Cookies'))
const Prices = lazy(() => import('./pages/Prices'))
const Profile = lazy(() => import('./pages/Profile'))
const Plates = lazy(() => import('./pages/Plates'))
const MarketListing = lazy(() => import('./pages/MarketListing'))
const FindCoach = lazy(() => import('./pages/FindCoach'))
const MarketCoach = lazy(() => import('./pages/MarketCoach'))
const ProgramShop = lazy(() => import('./pages/ProgramShop'))
const ShopProgram = lazy(() => import('./pages/ShopProgram'))
const MarketThread = lazy(() => import('./pages/MarketThread'))
const CheckinThread = lazy(() => import('./pages/CheckinThread'))
const Share = lazy(() => import('./pages/Share'))
// skins preview, only on the developer's computer (left out of the real app)
const DevSkins = import.meta.env.DEV ? lazy(() => import('./pages/DevSkins')) : null
const DevBilling = import.meta.env.DEV ? lazy(() => import('./pages/DevBilling')) : null
const DevShots = import.meta.env.DEV ? lazy(() => import('./pages/DevShots')) : null
const DevLandingShots = import.meta.env.DEV ? lazy(() => import('./pages/DevLandingShots')) : null
const ProgramBuilder = lazy(() => import('./pages/ProgramBuilder'))
const Programs = lazy(() => import('./pages/Programs'))
const Progress = lazy(() => import('./pages/Progress'))
const Steps = lazy(() => import('./pages/Steps'))
const Chat = lazy(() => import('./pages/Chat'))
const Signup = lazy(() => import('./pages/Signup'))
const Today = lazy(() => import('./pages/Today'))
const Home = lazy(() => import('./pages/Home'))
const Join = lazy(() => import('./pages/Join'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const History = lazy(() => import('./pages/History'))
const CoachProfile = lazy(() => import('./pages/CoachProfile'))
const Admin = lazy(() => import('./pages/Admin'))
const AdminGuard = lazy(() => import('./pages/Admin').then((m) => ({ default: m.AdminGuard })))

// Each screen is its own small file, downloaded the first time it opens, so the app starts faster.
// Right after login the rest of that person's screens download quietly, so tapping a tab never waits.
const coachPages = [
  () => import('./pages/Clients'),
  () => import('./pages/ClientDetail'),
  () => import('./pages/Exercises'),
  () => import('./pages/Programs'),
  () => import('./pages/ProgramBuilder'),
  () => import('./pages/Calendar'),
  () => import('./pages/Inbox'),
  () => import('./pages/Automations'),
  () => import('./pages/Profile'),
  () => import('./pages/CoachProfile'),
]
const clientPages = [
  () => import('./pages/Today'),
  () => import('./pages/Nutrition'),
  () => import('./pages/Progress'),
  () => import('./pages/Chat'),
  () => import('./pages/CoachProfile'),
  () => import('./pages/History'),
  () => import('./pages/Profile'),
]
function preload(role: 'coach' | 'client') {
  const run = () => (role === 'coach' ? coachPages : clientPages).forEach((load) => load().catch(() => { /* tried again when opened */ }))
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 })
  else setTimeout(run, 1500)
}

function Protected({ role, children }: { role: 'coach' | 'client'; children: React.ReactNode }) {
  const [state, setState] = useState<'loading' | 'ok' | 'denied' | 'login'>('loading')
  // a new coach waits until the admin approves the account (41_approve_coaches.sql)
  const [coachStatus, setCoachStatus] = useState('approved')
  // blocked by the admin (43_block_accounts.sql)
  const [blocked, setBlocked] = useState(false)
  // the admin account never sees coach or trainee screens: it always goes to the admin panel (bug 2026-11-13)
  const [admin, setAdmin] = useState(false)
  // just approved: the one-time welcome (CoachWelcome). Kept on the phone until dismissed.
  const [welcome, setWelcome] = useState<string | null>(null)
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return setState('login')
      const uid = data.session.user.id
      type Acct = { role: string; coach_status: string | null; blocked: boolean | null; admin?: boolean }
      const apply = (p: Acct) => {
        if (p.admin) return setAdmin(true)
        if (p.role !== role) return setState('denied')
        setCoachStatus(p.coach_status ?? 'approved')
        setBlocked(!!p.blocked)
        setState('ok')
      }
      // the last answer on this phone opens the screen at once (the check below takes ~0.4 s from Georgia);
      // the database still checks every request, so this only saves waiting (Giorgi, 2026-11-11)
      const key = `acct.${uid}`
      let kept: Acct | null = null
      try {
        kept = JSON.parse(localStorage.getItem(key) ?? 'null')
      } catch {
        kept = null
      }
      if (kept) {
        apply(kept)
        preload(role)
      }
      const [{ data: profile }, { data: isAdmin }] = await Promise.all([
        supabase.from('profiles').select('role,coach_status,blocked').eq('id', uid).single(),
        supabase.rpc('is_admin'),
      ])
      if (!profile) return setState('login')
      const fresh = { ...(profile as Acct), admin: isAdmin === true }
      try {
        localStorage.setItem(key, JSON.stringify(fresh))
      } catch {
        // storage blocked: the check still works, just without the head start
      }
      apply(fresh)
      if (!kept) preload(role)
      // this phone last saw the coach waiting, and now they are approved: welcome them once
      const wKey = `welcome.${uid}`
      try {
        if (role === 'coach' && kept && kept.coach_status && kept.coach_status !== 'approved' && fresh.coach_status === 'approved') localStorage.setItem(wKey, '1')
        if (role === 'coach' && fresh.coach_status === 'approved' && localStorage.getItem(wKey)) setWelcome(wKey)
      } catch {
        // storage blocked: no welcome, the app works as usual
      }
    })
  }, [role])
  if (admin) return <Navigate to="/admin" replace />
  if (state === 'loading') return <PlateLoader className="pt-24" />
  if (state === 'login') return <Navigate to="/login" replace />
  if (state === 'denied') return <Navigate to={role === 'coach' ? '/client' : '/coach'} replace />
  if (blocked) return <Blocked />
  if (role === 'coach' && coachStatus !== 'approved') return <CoachWaiting status={coachStatus} />
  if (welcome) {
    const done = () => {
      try { localStorage.removeItem(welcome) } catch { /* storage blocked */ }
      setWelcome(null)
    }
    return <CoachWelcome onDone={done} />
  }
  return <>{children}</>
}

export default function App() {
  return (
    <Suspense fallback={<PlateLoader className="pt-24" />}>
      <ScrollToTop />
      <Routes>
        {/* the public landing page; the installed app and logged-in people are sent on to /login from there */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/join/:token" element={<Join />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/refund" element={<Refund />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/cookies" element={<Cookies />} />
        <Route path="/prices" element={IN_STORE_APP ? <Navigate to="/login" replace /> : <Prices />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        {DevSkins && <Route path="/dev/skins" element={<DevSkins />} />}
        {DevBilling && <Route path="/dev/billing" element={<DevBilling />} />}
        {DevShots && <Route path="/dev/shots/:which" element={<DevShots />} />}
        {DevLandingShots && <Route path="/dev/landing/:which" element={<DevLandingShots />} />}
        <Route
          path="/admin"
          element={
            <AdminGuard>
              <Admin />
            </AdminGuard>
          }
        />
        {/* a PockFit shop program's workouts: the same builder coaches use (126) */}
        <Route
          path="/admin/program/:id"
          element={
            <AdminGuard>
              <ProgramBuilder shop />
            </AdminGuard>
          }
        />

        <Route
          path="/coach"
          element={
            <Protected key="coach" role="coach">
              <BillingGate>
                <CoachLayout />
              </BillingGate>
            </Protected>
          }
        >
          <Route index element={<Clients />} />
          <Route path="home" element={<Home />} />
          <Route path="clients/:id" element={<ClientDetail />} />
          <Route path="exercises" element={<Exercises />} />
          <Route path="programs" element={<Programs />} />
          <Route path="programs/:id" element={<ProgramBuilder />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="inbox" element={<Inbox />} />
          <Route path="automations" element={<Automations />} />
          <Route path="settings" element={<Profile />} />
          <Route path="settings/preview" element={<CoachProfile preview />} />
          <Route path="settings/marketplace" element={<MarketListing />} />
          <Route path="market/:id" element={<MarketThread side="coach" />} />
          <Route path="checkin/:id" element={<CheckinThread side="coach" />} />
          <Route path="plans" element={<Plans />} />
          <Route path="settings/billing" element={<BillingPage />} />
        </Route>

        <Route
          path="/client"
          element={
            <Protected key="client" role="client">
              <ClientLayout />
            </Protected>
          }
        >
          <Route index element={<Today />} />
          <Route path="home" element={<Home />} />
          <Route path="nutrition" element={<Nutrition />} />
          <Route path="progress" element={<Progress />} />
          <Route path="progress/steps" element={<Steps />} />
          <Route path="chat" element={<Chat />} />
          <Route path="coach" element={<CoachProfile />} />
          <Route path="history" element={<History />} />
          <Route path="plates" element={<Plates />} />
          <Route path="find" element={<FindCoach />} />
          <Route path="find/:id" element={<MarketCoach />} />
          <Route path="programs" element={<ProgramShop />} />
          <Route path="programs/:id" element={<ShopProgram />} />
          <Route path="market/:id" element={<MarketThread side="client" />} />
          <Route path="checkin/:id" element={<CheckinThread side="client" />} />
          <Route path="share" element={<Share />} />
          <Route path="settings" element={<Profile />} />
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  )
}
