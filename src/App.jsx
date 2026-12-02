import { Suspense, lazy, useCallback, useRef } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { StoreProvider, useStore } from './lib/store'
import { isCloud } from './lib/supabase'
import { Icon, ToastProvider } from './components/ui'
import Login from './pages/Login'
import Home from './pages/Home'
import Memories from './pages/Memories'
import Calendar from './pages/Calendar'
import Lists from './pages/Lists'
import More from './pages/More'
import Letters from './pages/Letters'
import Trips from './pages/Trips'
import Period from './pages/Period'
import Goals from './pages/Goals'
import Settings from './pages/Settings'
import Daily from './pages/Daily'
import Jar from './pages/Jar'
import Music from './pages/Music'
import Money from './pages/Money'
import Wishlist from './pages/Wishlist'
import Quiz from './pages/Quiz'
import Review from './pages/Review'
import Wellness from './pages/Wellness'
const MapPage = lazy(() => import('./pages/MapPage'))

const TABS = [
  { to: '/', icon: 'home', label: 'Home' },
  { to: '/memories', icon: 'photo', label: 'Memories' },
  { to: '/calendar', icon: 'cal', label: 'Calendar' },
  { to: '/lists', icon: 'list', label: 'Lists' },
  { to: '/more', icon: 'more', label: 'More' },
]
const RAIL_EXTRA = [
  { to: '/letters', icon: 'mail', label: 'Letters & notes' },
  { to: '/period', icon: 'drop', label: 'Cycle' },
  { to: '/more', icon: 'more', label: 'Everything else' },
]

function Shell() {
  const { authed, meSlot, online } = useStore()
  if (authed === null) return <div className="loading">GAVVY</div>
  if (!authed || !meSlot) return <Login />
  return (
    <div className="shell">
      <nav className="rail" aria-label="Main">
        <div className="brand">Gavvy</div>
        {[...TABS.filter((t) => t.to !== '/more'), ...RAIL_EXTRA].map((t) => (
          <NavLink key={t.to} to={t.to} end><Icon name={t.icon} />{t.label}</NavLink>
        ))}
        <div className="spacer" />
        <NavLink to="/settings"><Icon name="gear" />Settings</NavLink>
      </nav>
      {!online && <div className="status-pill">You're offline</div>}
      {!isCloud && <div className="status-pill">Local mode</div>}
      <main className="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/memories" element={<Memories />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/lists" element={<Lists />} />
          <Route path="/more" element={<More />} />
          <Route path="/letters" element={<Letters />} />
          <Route path="/trips" element={<Trips />} />
          <Route path="/period" element={<Period />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/daily" element={<Daily />} />
          <Route path="/jar" element={<Jar />} />
          <Route path="/music" element={<Music />} />
          <Route path="/money" element={<Money />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/review" element={<Review />} />
          <Route path="/wellness" element={<Wellness />} />
          <Route path="/map" element={<Suspense fallback={<p className="muted">Loading map…</p>}><MapPage /></Suspense>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="tabbar" aria-label="Main">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
            <Icon name={t.icon} />{t.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export default function App() {
  const toastRef = useRef(null)
  const onError = useCallback((msg) => toastRef.current?.(msg, 'err'), [])
  return (
    <ToastProvider register={(fn) => { toastRef.current = fn }}>
      <StoreProvider onError={onError}>
        <Shell />
      </StoreProvider>
    </ToastProvider>
  )
}
