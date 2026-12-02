import { Suspense, lazy, useCallback, useRef } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { StoreProvider, useStore } from './lib/store'
import { isCloud } from './lib/supabase'
import { Icon, ToastProvider } from './components/ui'
import { SigilDivider } from './components/sigils'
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
  { to: '/more', icon: 'spark', label: 'Explore', center: true },
  { to: '/lists', icon: 'list', label: 'Lists' },
  { to: '/calendar', icon: 'cal', label: 'Calendar' },
]
const RAIL_EXTRA = [
  { to: '/letters', icon: 'mail', label: 'Letters & notes' },
  { to: '/period', icon: 'drop', label: 'Cycle' },
  { to: '/more', icon: 'spark', label: 'Explore' },
]

function Shell() {
  const { authed, meSlot, online } = useStore()
  const location = useLocation()
  if (authed === null) return <div className="loading">Gavvy</div>
  if (!authed || !meSlot) return <Login />
  const status = !online ? 'Offline' : !isCloud ? 'Local' : null
  return (
    <div className="shell">
      <nav className="rail" aria-label="Main">
        <div className="brand">Gavvy</div>
        <SigilDivider className="rail-sigil" />
        {[...TABS.filter((t) => t.to !== '/more'), ...RAIL_EXTRA].map((t) => (
          <NavLink key={t.to} to={t.to} end><Icon name={t.icon} />{t.label}</NavLink>
        ))}
        <div className="spacer" />
        {status && <div className={`sync ${online ? '' : 'off'}`}><i />{status}</div>}
        <NavLink to="/settings"><Icon name="gear" />Settings</NavLink>
      </nav>
      <header className="topbar">
        <Link to="/" className="brand">Gavvy</Link>
        <div className="row" style={{ gap: 4 }}>
          {status && <span className={`sync ${online ? '' : 'off'}`}><i />{status}</span>}
          <Link to="/settings" className="icon-btn" aria-label="Settings"><Icon name="gear" /></Link>
        </div>
      </header>
      <main className="main">
        <div className="page" key={location.pathname}>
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
        </div>
      </main>
      <nav className="tabbar" aria-label="Main">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end className={({ isActive }) => `tab ${t.center ? 'center' : ''} ${isActive ? 'active' : ''}`}>
            {t.center ? <span className="tab-gem"><Icon name={t.icon} /></span> : <Icon name={t.icon} />}{t.label}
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
