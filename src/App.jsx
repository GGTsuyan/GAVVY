import { Suspense, lazy, memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { StoreProvider, useStore, useSync } from './lib/store'
import { isCloud } from './lib/supabase'
import { Icon, ToastProvider, afterLayersClose, hasLayers, usePullToRefresh } from './components/ui'
import { isHomeScreenApp } from './lib/geo'
import { SigilDivider, Spark } from './components/sigils'
import Login from './pages/Login'
import Home from './pages/Home'
import { useLocationPinger } from './lib/where'
import { markSeen, setIconBadge, useUnseen } from './lib/seen'
// Everything but Home is its own file. Once it has loaded, the page opens right away: lazy() alone would
// still show "loading" first, and React keeps that on screen for at least 300 ms.
const loaders = []
function page(load) {
  let Loaded = null
  const get = () => load().then((m) => { Loaded = m.default; return m })
  const Later = lazy(get)
  loaders.push(get)
  return function Page(props) {
    const [View] = useState(() => Loaded || Later)
    return <View {...props} />
  }
}
const Memories = page(() => import('./pages/Memories'))
const Calendar = page(() => import('./pages/Calendar'))
const Lists = page(() => import('./pages/Lists'))
const More = page(() => import('./pages/More'))
const Letters = page(() => import('./pages/Letters'))
const Trips = page(() => import('./pages/Trips'))
const Period = page(() => import('./pages/Period'))
const Goals = page(() => import('./pages/Goals'))
const Settings = page(() => import('./pages/Settings'))
const Jar = page(() => import('./pages/Jar'))
const Music = page(() => import('./pages/Music'))
const Money = page(() => import('./pages/Money'))
const Wishlist = page(() => import('./pages/Wishlist'))
const Quiz = page(() => import('./pages/Quiz'))
const Review = page(() => import('./pages/Review'))
const Wellness = page(() => import('./pages/Wellness'))
const MapPage = page(() => import('./pages/MapPage'))
const Places = page(() => import('./pages/Places'))
const Tattoos = page(() => import('./pages/Tattoos'))
const Doodle = page(() => import('./pages/Doodle'))
const Locket = page(() => import('./pages/Locket'))
const Search = page(() => import('./components/Search'))
const RetroCam = page(() => import('./components/RetroCam'))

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

// apart from the shell, so pulling down or a new dot doesn't draw the page again
const Pages = memo(function Pages() {
  const { pathname } = useLocation()
  return (
    <div className="page" key={pathname}>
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
  )
})

function Shell() {
  const { authed, meSlot, online, refresh, items } = useStore()
  const { pending } = useSync()
  const location = useLocation()
  const navigate = useNavigate()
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
  // the page you're on counts as seen, including anything that arrives while you're there
  useEffect(() => { markSeen(location.pathname); return () => markSeen(location.pathname) }, [location.pathname, items])
  // once signed in, quietly load the other pages one by one so opening them later is instant
  const ready = authed && meSlot
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(async () => { for (const load of loaders) await load().catch(() => {}) }, 2500)
    return () => clearTimeout(t)
  }, [ready])
  // ‹ in the top bar: one step back, or Explore when the page was opened straight from a notification
  const isTab = TABS.some((t) => t.to === location.pathname)
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate('/more', { replace: true }))
  // ⌂ in Gavvy Cam: close every layer, then land on Home
  const goHome = () => {
    setShooting(false)
    afterLayersClose(() => navigate('/', { replace: window.location.pathname === '/' }))
  }
  useEdgeSwipeBack(() => {
    if (hasLayers() || location.key !== 'default') { history.back(); return true }
    if (!isTab) { navigate('/more', { replace: true }); return true }
    return false
  }, () => hasLayers() || location.key !== 'default' || !isTab)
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
        <button type="button" className="rail-search" onClick={() => setShooting(true)}><Icon name="camera" />Gavvy Cam</button>
        <button type="button" className="rail-search" onClick={() => setSearching(true)}><Icon name="search" />Search</button>
        <NavLink to="/settings"><Icon name="gear" />Settings</NavLink>
      </nav>
      <header className={`topbar ${isTab ? '' : 'has-back'}`}>
        <div className="row topbar-left">
          {!isTab && <button type="button" className="icon-btn" onClick={goBack} aria-label="Back"><Icon name="left" /></button>}
          <Link to="/" className="brand">Gavvy</Link>
        </div>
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
        <Pages />
      </main>
      {searching && <Suspense fallback={null}><Search onClose={() => setSearching(false)} onCamera={() => setShooting(true)} /></Suspense>}
      {shooting && <Suspense fallback={null}><RetroCam onClose={() => setShooting(false)} onHome={goHome} /></Suspense>}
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

// Swipe in from the left edge to go back (home-screen iPhone app has no back gesture of its own).
// The page or the open layer follows the finger; letting go past a third of the screen goes back.
// Not on sliders and nowhere in Gavvy Cam (.rc): its own swipes and sliders come right up to that edge, and it has buttons to go back.
function useEdgeSwipeBack(onBack, canBack) {
  const cb = useRef({ onBack, canBack })
  cb.current = { onBack, canBack }
  useEffect(() => {
    if (!isHomeScreenApp()) return
    let g = null
    const layerOf = (t) => {
      const layer = t.closest?.('.lightbox, .scrim, [data-swipe-layer]')
      return layer || document.querySelector('.main .page')
    }
    const start = (e) => {
      if (e.touches.length !== 1) return
      const p = e.touches[0]
      if (p.clientX > 20 || !cb.current.canBack()) return
      if (e.target.closest?.('.doodle-canvas, .leaflet-container, input[type=range], .rc, [data-no-swipe]')) return
      const el = layerOf(e.target)
      if (el) g = { el, x: p.clientX, y: p.clientY, dx: 0, on: false }
    }
    const move = (e) => {
      if (!g) return
      const p = e.touches[0]
      const dx = p.clientX - g.x, dy = p.clientY - g.y
      if (!g.on) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > dx) { g = null; return }
        if (dx < 10) return
        g.on = true
        g.el.style.transition = 'none'
        g.el.style.willChange = 'transform'
      }
      e.preventDefault()
      g.dx = Math.max(0, dx)
      g.el.style.transform = `translateX(${g.dx}px)`
    }
    const end = () => {
      if (!g) return
      const { el, dx, on } = g
      g = null
      if (!on) return
      const w = window.innerWidth
      const go = dx > w / 3
      el.style.transition = 'transform .2s cubic-bezier(.2, .8, .2, 1)'
      el.style.transform = go ? `translateX(${w}px)` : ''
      const reset = () => { el.style.transition = 'none'; el.style.transform = ''; el.style.willChange = ''; requestAnimationFrame(() => { el.style.transition = '' }) }
      setTimeout(() => {
        if (!go) { reset(); return }
        if (!cb.current.onBack()) { el.style.transition = ''; el.style.transform = ''; return }
        // the closed layer or old page normally unmounts; if it's still here, put it back quietly
        setTimeout(() => { if (el.isConnected) reset() }, 600)
      }, go ? 200 : 220)
    }
    document.addEventListener('touchstart', start, { passive: true })
    document.addEventListener('touchmove', move, { passive: false })
    document.addEventListener('touchend', end)
    document.addEventListener('touchcancel', end)
    return () => {
      document.removeEventListener('touchstart', start)
      document.removeEventListener('touchmove', move)
      document.removeEventListener('touchend', end)
      document.removeEventListener('touchcancel', end)
    }
  }, [])
}
