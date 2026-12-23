import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePhoto } from '../lib/photos'
import { Moth } from './sigils'
import { useStore } from '../lib/store'
import { useSearchParams } from 'react-router-dom'

// ---------- icons (1.8px stroke, 24 grid) ----------
const P = {
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4.2-4.2',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z',
  photo: 'M4 5h16v14H4zM4 15l4.5-4.5L13 15m-1-1 2.5-2.5L20 17M15.5 8.5h.01',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  compare: 'M4 5h16v14H4zM12 3v18M15 9h2M15 12h2M15 15h2',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  collapse: 'M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5',
  'img-add': 'M14 5H4v14h16v-6M4 16l4.5-4.5L13 16m-1-1 2.5-2.5L20 17M18 3v6M15 6h6',
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5 10 17l9-10',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  ink: 'M21 3l-8 8M18 3l3 3M14.5 7.5l2 2M7.5 13s-3.5 3.7-3.5 5.6a3.5 3.5 0 0 0 7 0c0-1.9-3.5-5.6-3.5-5.6z',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  plane: 'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-3.5-2 .5-1.5-1L15 5h-4l-.5 2L9 8l-2-.5L5 11l2 1v0l-2 1 2 3.5 2-.5 1.5 1 .5 2h4l.5-2 1.5-1 2 .5L21 13z',
  shuffle: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c1.7 0 2.8-1.1 3.6-2.5M14.4 9.5C15.2 8.1 16.3 7 18 7h2M17 4l3 3-3 3M17 14l3 3-3 3',
  note: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  flip: 'M4 8h3l2-3h6l2 3h3v11H4zM9 12.5a3 3 0 0 1 5.2-2M15 14a3 3 0 0 1-5.2 1.9M14.4 8.4v2.3h-2.3M9.6 17.6v-2.3h2.3',
  sliders: 'M5 4v7M5 15v5M12 4v2M12 10v10M19 4v9M19 17v3M3 13h4M10 8h4M17 15h4',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M10 2h4',
  leak: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8',
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6z',
  'bolt-off': 'M13 3 9.5 8M7.6 10.6 5 14h6l-1 7 3.2-4.4M15.4 13.2 18 10h-4.6M4 4l16 16',
  jar: 'M8 3h8v3H8zM7 6c-2 2-2 4-2 6v6a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-6c0-2 0-4-2-6M10 13.5c0-1 1.8-1.6 2 0 .2-1.6 2-1 2 0 0 1.2-2 2.5-2 2.5s-2-1.3-2-2.5z',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  book: 'M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6.5v11',
  gift: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7S10.5 3 8 3.5 7.5 7 12 7zM12 7s1.5-4 4-3.5S16.5 7 12 7z',
  quiz: 'M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  spark: 'M12 2c.6 5 1.6 8 7 10-5.4 2-6.4 5-7 10-.6-5-1.6-8-7-10 5.4-2 6.4-5 7-10z',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.5v.1',
  lock: 'M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11',
  flame: 'M12 21c-4 0-6-2.7-6-6 0-4 4-6 4-11 3 2 4 4 4 6 1-1 1.5-2 1.5-3 2 2 2.5 4.5 2.5 7 0 4-2 7-6 7z',
  undo: 'M8 4.5 3.5 9 8 13.5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M16 4.5 20.5 9 16 13.5M20 9H10a6 6 0 0 0 0 12h3',
  reset: 'M4.5 12.5a7.7 7.7 0 1 0 2.6-6.2M4.5 3.5v4.8h4.8',
  layers: 'M12 3.5 21 8.5 12 13.5 3 8.5zM3.5 12.5 12 17.2l8.5-4.7M3.5 16.2 12 20.9l8.5-4.7',
  palette: 'M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 1.9-.9 1.9-1.9 0-1.1-.7-1.4-.7-2.3 0-.9.8-1.6 1.8-1.6h2a3.5 3.5 0 0 0 3.5-3.6c0-4.3-3.9-7.6-8.5-7.6zM7.6 12h.01M9.6 8h.01M14.3 7.6h.01M17.2 10.8h.01',
  circles: 'M12 12.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM8 20.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM16 20.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z',
  detail: 'M12 4 21 20H3zM12 4v16M15 11.5h-3M17 16h-5',
  lens: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM14.6 7.5H4.3M16.9 13.5 11.8 4.6M14.3 18l5.1-8.9M9.4 16.5h10.3M7.1 10.5l5.1 8.9M9.7 6l-5.1 8.9',
  perspective: 'M7.5 4.5h9L21 19.5H3zM12 4.5v15M5.4 11.5h13.2',
  curve: 'M4 4v16h16M4 20c9 0 7-13.5 16-13.5',
  crop: 'M7 2.5V17h14.5M2.5 7H17v14.5',
  rotate: 'M9 10.5h10.5v10H9zM4 11.5A7.5 7.5 0 0 1 13 4.2M10.7 1.8l2.6 2.5-2.7 2.3',
  mirror: 'M12 3v18M9 7.5 3 17.5h6zM15 7.5l6 10h-6z',
  copy: 'M9 9h11v11H9zM5.5 15H4V4h11v1.5',
  paste: 'M9 3.5h6v4H9zM9 5.5H5V21h14V5.5h-4',
  share: 'M12 15V3.5M8 7l4-4 4 4M8 10.5H5V21h14V10.5h-3',
  play: 'M7 4.5v15l12-7.5z',
  pause: 'M8 5v14M16 5v14',
  chat: 'M4 5.5h16v11H11l-4.5 3.5v-3.5H4z',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11',
  'sound-off': 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9.5l5 5M20.5 9.5l-5 5',
  'mic-off': 'M9 9V6a3 3 0 0 1 6 0v5M9 11v1a3 3 0 0 0 4.4 2.6M6 11.5a6 6 0 0 0 9.7 5.2M18 11.5a6 6 0 0 1-.6 2.6M12 17.5V21M4 4l16 16',
  phone: 'M8 2.5h8a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1zM11 18.5h2',
  moth: 'M12 6v13M12 8C9 4 5 3 3 5c-.5 3 2 6 9 6.5M12 8c3-4 7-5 9-3 .5 3-2 6-9 6.5M12 12c-3.5.5-6 3-5.5 7 2.5.5 4.5-2 5.5-5M12 12c3.5.5 6 3 5.5 7-2.5.5-4.5-2-5.5-5',
}
export function Icon({ name, ...rest }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={P[name]} />
    </svg>
  )
}

// ---------- sheet ----------
// Phone back button / back swipe closes the top sheet or viewer instead of
// leaving the page. One extra history entry stands in for all open layers.
const layers = []
let pushed = false
let ignorePop = false
let syncTimer = null
const syncHistory = () => {
  clearTimeout(syncTimer)
  // wait a tick so swapping one sheet for another doesn't touch history
  syncTimer = setTimeout(() => {
    if (layers.length && !pushed) { history.pushState({ ...history.state, gavvyLayer: true }, ''); pushed = true }
    else if (!layers.length && pushed) { pushed = false; if (history.state?.gavvyLayer) { ignorePop = true; history.back(); return } }
    if (!layers.length) flushAfter()
  }, 0)
}
// run something (like going Home) once every layer is closed and its history entry is gone
let after = []
const flushAfter = () => { const fns = after; after = []; for (const fn of fns) fn() }
export function afterLayersClose(fn) { after.push(fn); syncHistory() }
export const hasLayers = () => layers.length > 0
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ignorePop) { ignorePop = false; if (!layers.length) flushAfter(); return }
    if (!pushed) return
    pushed = false
    layers[layers.length - 1]?.current?.()
    syncHistory()
  })
}
export function useBackClose(onClose) {
  const ref = useRef(onClose)
  ref.current = onClose
  useEffect(() => {
    layers.push(ref)
    syncHistory()
    return () => { const k = layers.indexOf(ref); if (k >= 0) layers.splice(k, 1); syncHistory() }
  }, [])
}

// A layer that fills the screen: the keyboard moves into it and what's behind it can't be reached.
// Escape does the same as the phone's back button, and only for the layer on top.
export function useFullLayer(root, onClose) {
  useBackClose(onClose)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const el = root.current
    const from = document.activeElement
    const behind = [...el.parentElement.children].filter((x) => x !== el && !x.inert)
    behind.forEach((x) => { x.inert = true })
    if (!el.contains(from)) el.focus({ preventScroll: true })
    const me = layers.at(-1)
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || layers.at(-1) !== me) return
      e.preventDefault()
      close.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      behind.forEach((x) => { x.inert = false })
      const back = from?.isConnected ? from : el.parentElement || document.querySelector('.rc')
      back?.focus?.({ preventScroll: true })
    }
  }, [root])
}

// Sheets drop down from the top and are dragged up to close (from="bottom" for the old way)
export function Sheet({ title, onClose, children, from = 'top' }) {
  const top = from === 'top'
  const ref = useRef(null)
  const scrim = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const leaving = useRef(false)
  // Slide down, then close. Used by ✕, tapping outside, Escape, back and dragging down.
  const dismiss = useCallback((from = 0) => {
    if (leaving.current) return
    leaving.current = true
    const el = ref.current
    if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { closeRef.current(); return }
    const h = el.offsetHeight + 40
    scrim.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease', fill: 'forwards' })
    el.animate([{ transform: `translateY(${top ? -from : from}px)` }, { transform: `translateY(${top ? -h : h}px)` }], { duration: 220, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' })
      .finished.catch(() => {}).then(() => closeRef.current())
  }, [top])
  useBackClose(dismiss)
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && dismiss()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    ref.current?.querySelector('input, textarea, select')?.focus({ preventScroll: true })
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [dismiss]) // runs once: re-running it on every parent render used to move the cursor to the first box

  // Keyboard open (iPhone): the keyboard covers the bottom of the screen without
  // resizing the page, so fit the sheet into the part you can still see,
  // just above the keyboard, and keep the box you're typing in visible.
  useEffect(() => {
    const vv = window.visualViewport
    const box = scrim.current, el = ref.current
    if (!vv || !box || !el) return
    let raf = 0
    const fit = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const covered = window.innerHeight - vv.height
        if (covered > 80) {
          Object.assign(box.style, { top: `${vv.offsetTop}px`, bottom: 'auto', height: `${vv.height}px` })
          el.style.maxHeight = `${vv.height - 8}px`
          const f = document.activeElement
          if (f && el.contains(f)) f.scrollIntoView({ block: 'nearest' })
        } else {
          Object.assign(box.style, { top: '', bottom: '', height: '' })
          el.style.maxHeight = ''
        }
      })
    }
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    el.addEventListener('focusin', fit)
    fit()
    return () => { cancelAnimationFrame(raf); vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); el.removeEventListener('focusin', fit) }
  }, [])

  // Drag down to close: from the handle / title, or anywhere once the sheet is scrolled to the top
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let s = null
    const busy = (t) => t.closest('input, textarea, select, [contenteditable], canvas, .framer-box, .map-box, .cam, [data-no-drag]')
    const start = (e) => {
      if (e.touches.length > 1 || leaving.current) { s = null; return }
      const onHandle = e.target.closest('.grab, .sheet-head')
      const atEdge = top ? el.scrollTop + el.clientHeight >= el.scrollHeight - 1 : el.scrollTop <= 0
      if (!onHandle && (!atEdge || busy(e.target))) { s = null; return }
      s = { y: e.touches[0].clientY, x: e.touches[0].clientX, t: performance.now(), dy: 0, on: false }
    }
    const move = (e) => {
      if (!s) return
      const dy = (e.touches[0].clientY - s.y) * (top ? -1 : 1), dx = e.touches[0].clientX - s.x
      if (!s.on) {
        if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) { s = null; return }
        s.on = true
        el.style.transition = 'none'
      }
      e.preventDefault()
      s.dy = Math.max(0, dy)
      el.style.transform = `translateY(${top ? -s.dy : s.dy}px)`
      if (scrim.current) scrim.current.style.backgroundColor = `rgba(5, 3, 3, ${0.78 * Math.max(0.2, 1 - s.dy / 500)})`
    }
    const end = () => {
      if (!s?.on) { s = null; return }
      const v = s.dy / Math.max(1, performance.now() - s.t)
      const dy = s.dy
      s = null
      if (dy > 110 || (dy > 30 && v > 0.5)) { dismiss(dy); return }
      el.style.transition = 'transform .22s cubic-bezier(.2, .8, .2, 1)'
      el.style.transform = ''
      if (scrim.current) scrim.current.style.backgroundColor = ''
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => { el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end) }
  }, [dismiss, top])

  return createPortal(
    <div className={`scrim ${top ? 'top' : ''}`} ref={scrim} onMouseDown={(e) => e.target === e.currentTarget && dismiss()}>
      <div className={`sheet ${top ? 'top' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        {!top && <div className="grab" />}
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={() => dismiss()} aria-label="Close"><Icon name="x" /></button>
        </div>
        {children}
        {top && <div className="grab" />}
      </div>
    </div>,
    document.body,
  )
}

// Small helper for forms inside sheets
export function useForm(initial) {
  const [v, setV] = useState(initial)
  const bind = (k) => ({ value: v[k] ?? '', onChange: (e) => setV((s) => ({ ...s, [k]: e.target.value })) })
  return [v, setV, bind]
}

// Small "?" button that reveals a tip underneath
export function Help({ children, label = 'What is this?' }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={`help-btn ${open ? 'on' : ''}`} aria-label={label} aria-expanded={open}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((o) => !o) }}>?</button>
      {open && <span className="help-tip" role="note">{children}</span>}
    </>
  )
}

// Date / time input with a clear button. On iPhone, tapping an empty date
// fills in today and there's no way to empty it again; the x does that.
// Pass required to hide the x on fields that must have a value.
export function DateInput({ value, onChange, required, ...rest }) {
  return (
    <span className="date-wrap">
      <input {...rest} value={value || ''} onChange={onChange} />
      {value && !required ? (
        <button type="button" className="date-clear" aria-label="Clear" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onChange({ target: { value: '' } }) }}>
          <Icon name="x" />
        </button>
      ) : null}
    </span>
  )
}

export function Field({ label, help, children }) {
  return (
    <label className="field">
      <span className="field-l">{label}{help && <Help label={`About ${label}`}>{help}</Help>}</span>
      {children}
    </label>
  )
}

// ---------- toast ----------
const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children, register }) {
  const [list, setList] = useState([])
  // action: { label, fn } shows a button on the toast (e.g. Undo)
  const push = useCallback((msg, kind = 'info', action = null) => {
    const id = Math.random()
    setList((l) => [...l, { id, msg, kind, action }])
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), kind === 'err' || action ? 5000 : 2600)
  }, [])
  const act = (t) => { setList((l) => l.filter((x) => x.id !== t.id)); t.action.fn() }
  useEffect(() => { register?.(push) }, [register, push])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`toast ${t.kind}${t.action ? ' has-action' : ''}`}>
            <span>{t.msg}</span>
            {t.action && <button type="button" className="toast-act" onClick={() => act(t)}>{t.action.label}</button>}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

// ---------- bits ----------
export function Empty({ title, text, action }) {
  return (
    <div className="empty">
      <Moth size={60} className="empty-moth" />
      <h3>{title}</h3>
      {text && <p className="small">{text}</p>}
      {action}
    </div>
  )
}

export function Who({ slot, name }) {
  return <span className={`who p${slot}`}>{name}</span>
}

// frame: { x, y, z } — which part of the photo a cropped tile shows (see .framed in CSS)
export const frameStyle = (f) => (f ? { '--fx': `${f.x}%`, '--fy': `${f.y}%`, '--fz': f.z || 1 } : undefined)
export function Photo({ path, alt = '', className, fallback = null, eager = false, thumb = false, frame }) {
  const url = usePhoto(path, thumb)
  if (!path) return fallback
  if (!url) return <div className={className} aria-label="Loading photo" />
  return <img src={url} alt={alt} className={className} style={frameStyle(frame)} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} />
}

export function Fab({ onClick, label }) {
  // rendered on the screen itself, not inside the page: the page slides in when you switch tabs,
  // and a fixed button inside a moving page moves with it
  return createPortal(<button className="fab" onClick={onClick} aria-label={label} title={label}><Icon name="plus" /></button>, document.body)
}

export function PageHead({ title, sub, children }) {
  return (
    <header className="page-head">
      <div><h1>{title}</h1>{sub && <p className="sub">{sub}</p>}</div>
      {children}
    </header>
  )
}

export function Check({ on, onClick, label }) {
  return (
    <button className={`check ${on ? 'on' : ''}`} onClick={onClick} aria-pressed={!!on} aria-label={label}>
      {on && <Icon name="check" strokeWidth="3" />}
    </button>
  )
}

// Two-tap delete: first tap arms, second confirms
// Deletes straight away; a "Deleted · Undo" message follows (see store.remove)
export function DeleteButton({ onConfirm, label = 'Delete' }) {
  return (
    <button className="btn danger" onClick={() => onConfirm()}>
      <Icon name="trash" />{label}
    </button>
  )
}

// Tap-to-pick emoji grid (replaces typing an emoji into a box)
export function EmojiPick({ value, onChange, options }) {
  return (
    <div className="icon-pick">
      {options.map((e) => (
        <button key={e} type="button" className={value === e ? 'on' : ''} onClick={() => onChange(e)} aria-label={`Icon ${e}`} aria-pressed={value === e}>{e}</button>
      ))}
    </div>
  )
}

// Reactions on something the other person posted. data.react = { '1': '❤️', '2': '😂' }
export const REACTS = ['❤️', '😂', '🥺', '🔥', '😍']
// timed: also keep when, for the "new" dot in the Gavvy Cam gallery
export function Reactions({ item, timed }) {
  const { meSlot, update, nameOf } = useStore()
  const react = item.data.react || {}
  if (item.created_by === meSlot) {
    const got = Object.entries(react).filter(([slot]) => slot !== meSlot)
    if (!got.length) return null
    return <div className="reacts got">{got.map(([slot, e]) => <span key={slot} className={`react-chip p${slot}`}><span aria-hidden="true">{e}</span>{nameOf(slot)} reacted</span>)}</div>
  }
  const mine = react[meSlot]
  const pick = (e) => update(item.id, {
    react: { ...react, [meSlot]: mine === e ? undefined : e },
    ...(timed && { reactAt: { ...item.data.reactAt, [meSlot]: mine === e ? undefined : new Date().toISOString() } }),
  })
  return (
    <div className="reacts" role="group" aria-label="React">
      {REACTS.map((e) => (
        <button key={e} type="button" className={mine === e ? 'on' : ''} onClick={() => pick(e)} aria-pressed={mine === e} aria-label={`React ${e}`}>{e}</button>
      ))}
    </div>
  )
}

// Pull down at the top of the page to sync
export function usePullToRefresh(onRefresh) {
  const [pull, setPull] = useState(0)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let startY = null
    let dist = 0
    const start = (e) => {
      dist = 0
      // never while drawing, using the camera, or with a sheet open
      const busyArea = e.target.closest?.('canvas, video, .cam, .map-box, .lightbox, [data-no-pull]')
      startY = window.scrollY <= 0 && !busyArea && !document.querySelector('.scrim, .lightbox') ? e.touches[0].clientY : null
    }
    const move = (e) => { if (startY === null) return; const d = e.touches[0].clientY - startY; dist = d > 0 ? Math.min(d * 0.5, 90) : 0; setPull(dist) }
    const end = () => {
      if (startY === null) return
      startY = null
      if (dist >= 64) { setBusy(true); Promise.resolve(onRefresh()).finally(() => setTimeout(() => setBusy(false), 400)) }
      dist = 0
      setPull(0)
    }
    window.addEventListener('touchstart', start, { passive: true })
    window.addEventListener('touchmove', move, { passive: true })
    window.addEventListener('touchend', end)
    return () => { window.removeEventListener('touchstart', start); window.removeEventListener('touchmove', move); window.removeEventListener('touchend', end) }
  }, [onRefresh])
  return { pull, busy }
}

// Reads ?new=… once (sent by the quick-add sheet on Home), then clears it
export function useNewParam(onNew) {
  const [params, setParams] = useSearchParams()
  const v = params.get('new')
  useEffect(() => {
    if (!v) return
    onNew(v)
    setParams((p) => { p.delete('new'); return p }, { replace: true })
  }, [v]) // eslint-disable-line react-hooks/exhaustive-deps
}
