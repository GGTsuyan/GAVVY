import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { StoreProvider, useStore } from './lib/store'
import { isCloud } from './lib/supabase'
import { Icon, ToastProvider, usePullToRefresh } from './components/ui'
import { SigilDivider, Spark } from './components/sigils'
import Login from './pages/Login'
import Home from './pages/Home'
import { useLocationPinger } from './lib/where'
import { markSeen, setIconBadge, useUnseen } from './lib/seen'
const Memories = lazy(() => import('./pages/Memories'))
const Calendar = lazy(() => import('./pages/Calendar'))
const Lists = lazy(() => import('./pages/Lists'))
const More = lazy(() => import('./pages/More'))
const Letters = lazy(() => import('./pages/Letters'))
const Trips = lazy(() => import('./pages/Trips'))
const Period = lazy(() => import('./pages/Period'))
const Goals = lazy(() => import('./pages/Goals'))
const Settings = lazy(() => import('./pages/Settings'))
const Jar = lazy(() => import('./pages/Jar'))
const Music = lazy(() => import('./pages/Music'))
const Money = lazy(() => import('./pages/Money'))
const Wishlist = lazy(() => import('./pages/Wishlist'))
const Quiz = lazy(() => import('./pages/Quiz'))
const Review = lazy(() => import('./pages/Review'))
const Wellness = lazy(() => import('./pages/Wellness'))
const MapPage = lazy(() => import('./pages/MapPage'))
const Places = lazy(() => import('./pages/Places'))
const Tattoos = lazy(() => import('./pages/Tattoos'))
const Doodle = lazy(() => import('./pages/Doodle'))
const Locket = lazy(() => import('./pages/Locket'))
const Search = lazy(() => import('./components/Search'))
const RetroCam = lazy(() => import('./components/RetroCam'))
const PAGES = [() => import('./pages/Memories'), () => import('./pages/Calendar'), () => import('./pages/Lists'), () => import('./pages/More'), () => import('./pages/Letters'), () => import('./pages/Jar'), () => import('./pages/Goals'), () => import('./pages/Period'), () => import('./pages/Settings')]

// Each page remembers how far down you were. Coming back puts you there again;
// tapping the tab you're already on goes back to the top.
const scrolls = new Map()
function useScrollMemory(location) {
  const path = location.pathname
  const current = useRef(path) // which page scroll events belong to right now
  useEffect(() => {
    let raf = 0
    const onScroll = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!document.querySelector('.scrim, .lightbox')) scrolls.set(current.current, window.scrollY) }) }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf) }
  }, [])
  useLayoutEffect(() => {
    current.current = path
    const want = location.search ? 0 : scrolls.get(path) || 0
    window.scrollTo(0, want)
    if (!want) return
    // the page may still be loading: keep trying for a moment until it's tall enough
    let tries = 0, raf = 0
    const again = () => {
      if (Math.abs(window.scrollY - want) < 2 || tries++ > 60) return
      window.scrollTo(0, want)
      raf = requestAnimationFrame(again)
    }
    raf = requestAnimationFrame(again)
    const stop = () => { tries = 99 }
    window.addEventListener('touchstart', stop, { passive: true, once: true })
    return () => { cancelAnimationFrame(raf); window.removeEventListener('touchstart', stop) }
  }, [location.key]) // eslint-disable-line react-hooks/exhaustive-deps
}
const toTop = (to, location) => (e) => {
  if (location.pathname !== to) return
  e.preventDefault()
  scrolls.delete(to)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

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
  const { authed, meSlot, online, refresh, pending } = useStore()
  const location = useLocation()
  const { pull, busy } = usePullToRefresh(refresh)
  useLocationPinger()
  useScrollMemory(location)
  const unseen = useUnseen()
  // "N waiting" in the status pill when changes haven't reached the server for a few seconds
  const [waiting, setWaiting] = useState(false)
  const [searching, setSearching] = useState(false)
  const [shooting, setShooting] = useState(false)
  useEffect(() => {
    if (!pending) { setWaiting(false); return }
    const t = setTimeout(() => setWaiting(true), 3000)
    return () => clearTimeout(t)
  }, [pending])
  // number on the home-screen icon = new things from your partner
  const badge = Object.entries(unseen).reduce((n, [k, v]) => (k === '/more' ? n : n + (v || 0)), 0)
  useEffect(() => { setIconBadge(badge) }, [badge])
  const { items } = useStore()
  // the page you're on counts as seen, including anything that arrives while you're there
  useEffect(() => { markSeen(location.pathname); return () => markSeen(location.pathname) }, [location.pathname, items])
  // once signed in, quietly load the other pages so opening them later is instant
  const ready = authed && meSlot
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(() => { for (const load of PAGES) load().catch(() => {}) }, 2500)
    return () => clearTimeout(t)
  }, [ready])
  if (authed === null) return <div className="loading">Gavvy</div>
  if (!authed || !meSlot) return <Login />
  const status = !online ? (pending ? `Offline · ${pending} waiting` : 'Offline') : !isCloud ? 'Local' : waiting ? `Sending ${pending}` : null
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
        <button type="button" className="rail-search" onClick={() => setSearching(true)}><Icon name="search" />Search</button>
        <NavLink to="/settings"><Icon name="gear" />Settings</NavLink>
      </nav>
      <header className="topbar">
        <Link to="/" className="brand">Gavvy</Link>
        <div className="row" style={{ gap: 4 }}>
          {status && <span className={`sync ${online ? '' : 'off'}`}><i />{status}</span>}
          <button type="button" className="icon-btn" onClick={() => setSearching(true)} aria-label="Search"><Icon name="search" /></button>
          <button type="button" className="icon-btn" onClick={() => setShooting(true)} aria-label="Gavvy Cam"><Icon name="camera" /></button>
          <Link to="/settings" className="icon-btn" aria-label="Settings"><Icon name="gear" /></Link>
        </div>
      </header>
      {(pull > 0 || busy) && (
        <div className={`ptr ${pull >= 64 || busy ? 'ready' : ''} ${busy ? 'busy' : ''}`} style={{ transform: `translate(-50%, ${busy ? 56 : pull}px)` }} aria-hidden="true">
          <Spark size={18} />
        </div>
      )}
      <main className="main">
        <div className="page" key={location.pathname}>
        <Suspense fallback={<div className="page-loading" aria-label="Loading"><Spark size={16} /></div>}>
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
          <Route path="/daily" element={<Navigate to="/locket" replace />} />
          <Route path="/jar" element={<Jar />} />
          <Route path="/music" element={<Music />} />
          <Route path="/money" element={<Money />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/review" element={<Review />} />
          <Route path="/wellness" element={<Wellness />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/places" element={<Places />} />
          <Route path="/tattoos" element={<Tattoos />} />
          <Route path="/doodle" element={<Doodle />} />
          <Route path="/locket" element={<Locket />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </div>
      </main>
      {searching && <Suspense fallback={null}><Search onClose={() => setSearching(false)} onCamera={() => setShooting(true)} /></Suspense>}
      {shooting && <Suspense fallback={null}><RetroCam onClose={() => setShooting(false)} /></Suspense>}
      <nav className="tabbar" aria-label="Main">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end onClick={toTop(t.to, location)} className={({ isActive }) => `tab ${t.center ? 'center' : ''} ${isActive ? 'active' : ''}`}>
            {t.center ? <span className="tab-gem"><Icon name={t.icon} /></span> : <Icon name={t.icon} />}{t.label}
            {unseen[t.to] > 0 && <span className="new-dot" role="status" aria-label={`New in ${t.label}`} />}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export default function App() {
  const toastRef = useRef(null)
  const onError = useCallback((msg) => toastRef.current?.(msg, 'err'), [])
  const onUndo = useCallback((msg, fn) => toastRef.current?.(msg, 'info', { label: 'Undo', fn }), [])
  return (
    <ToastProvider register={(fn) => { toastRef.current = fn }}>
      <StoreProvider onError={onError} onUndo={onUndo}>
        <Shell />
      </StoreProvider>
    </ToastProvider>
  )
}
