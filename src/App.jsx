import { useCallback, useRef } from 'react'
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

const TABS = [
  { to: '/', icon: 'home', label: 'Home' },
  { to: '/memories', icon: 'photo', label: 'Memories' },
  { to: '/calendar', icon: 'cal', label: 'Calendar' },
  { to: '/lists', icon: 'list', label: 'Lists' },
  { to: '/more', icon: 'more', label: 'More' },
]
const RAIL_EXTRA = [
  { to: '/letters', icon: 'mail', label: 'Letters & notes' },
  { to: '/trips', icon: 'plane', label: 'Trips' },
  { to: '/period', icon: 'drop', label: 'Cycle' },
  { to: '/goals', icon: 'target', label: 'Goals' },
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
