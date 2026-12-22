// What Gavvy Cam and Locket share on top of lib/liveCamera.js: the hook, the touches on the picture,
// the focus box, the zoom buttons with their dial, and the messages.
// Zoom and exposure move with every touch, so those parts write to the page directly instead of re-rendering.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Icon } from './ui'
import { isHomeScreenApp } from '../lib/geo'
import { createLiveCamera } from '../lib/liveCamera'
import { SLIDE } from '../lib/cameraExposure'

const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const fmtZoom = (z) => `${Math.round(z * 10) / 10}x`
const fmtEv = (v) => `${v > 0.04 ? '+' : ''}${(Math.round(v * 10) / 10 || 0).toFixed(1)}`

// box: ref of the element the picture goes into. Returns the controller and what the buttons need to know.
export function useLiveCamera(box, options) {
  const [cam] = useState(() => createLiveCamera(options))
  const state = useSyncExternalStore(cam.subscribe, cam.getState)
  useEffect(() => cam.mount(box.current), [cam, box])
  return [cam, state]
}

// Touches on the picture: tap = focus, then slide up/down = exposure, two fingers = zoom.
//   scroll: the page may still be scrolled with one finger, except while the focus box is up
//   onDown: return true to use the touch for something else; onSwipe(-1 | 1), onHold(true | false)
export function useCameraTouches(box, cam, options) {
  const latest = useRef(options)
  latest.current = options
  useEffect(() => {
    const el = box.current
    const fingers = new Map()
    let one = null, two = null, holdTimer = 0
    const skip = (e) => e.target.closest('button, input, label, .cam-zoom, .rc-drawer')
    const spread = () => { const [a, b] = fingers.values(); return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
    const release = () => { clearTimeout(holdTimer); if (one?.held) latest.current.onHold(false); one = null }
    const down = (e) => {
      if (skip(e) || e.button > 0 || latest.current.onDown?.() || cam.getState().status !== 'live') return
      el.setPointerCapture?.(e.pointerId)
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (fingers.size === 1) {
        const g = one = { x: e.clientX, y: e.clientY, ev: cam.ev, aimed: Boolean(cam.getState().focus), mode: null, held: false }
        // One frame later: on a busy phone the finger may have moved already without us having heard yet
        const hold = () => { if (one === g && !g.mode) { g.held = true; latest.current.onHold(true) } }
        if (latest.current.onHold) holdTimer = setTimeout(() => requestAnimationFrame(hold), 350)
      } else {
        release()
        if (fingers.size === 2) { two = { d: spread(), z: cam.zoom }; cam.holdZoom(true) }
      }
    }
    const move = (e) => {
      if (!fingers.has(e.pointerId)) return
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (two && fingers.size === 2) { cam.setZoom(two.z * spread() / two.d); return }
      const g = one
      if (!g || g.held) return
      const dx = e.clientX - g.x, dy = e.clientY - g.y
      if (!g.mode && Math.hypot(dx, dy) > 8) {
        g.mode = Math.abs(dy) > Math.abs(dx) ? (g.aimed ? 'ev' : 'none') : 'swipe'
        clearTimeout(holdTimer)
      }
      if (g.mode === 'ev') cam.setEv(g.ev - dy / 110)
    }
    const up = (e) => {
      if (!fingers.delete(e.pointerId)) return
      if (two) { cam.holdZoom(false); if (!fingers.size) two = null; return }
      const g = one
      const held = g?.held
      release()
      if (!g || held || e.type === 'pointercancel') return
      if (!g.mode) {
        const r = el.getBoundingClientRect()
        cam.tap(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1))
      } else if (g.mode === 'swipe' && Math.abs(e.clientX - g.x) > 40) latest.current.onSwipe?.(e.clientX < g.x ? 1 : -1)
    }
    const stop = (e) => { if (!skip(e) && (!latest.current.scroll || e.touches.length > 1 || cam.getState().focus)) e.preventDefault() }
    const on = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, touchstart: stop, touchmove: stop }
    for (const k in on) el.addEventListener(k, on[k], { passive: false })
    return () => { clearTimeout(holdTimer); if (two) cam.holdZoom(false); for (const k in on) el.removeEventListener(k, on[k]) }
  }, [box, cam])
}

// The square where you tapped, with a sun that shows how far you slid
export function FocusBox({ cam, focus }) {
  const sun = useRef(null)
  useEffect(() => cam.watch(({ ev, base }) => { sun.current.style.bottom = `${50 + 50 * clamp((ev - base) / SLIDE, -1, 1)}%` }), [cam])
  return (
    <span className={`rc-focus ${focus.x > 0.72 ? 'left' : ''}`} style={{ left: `${focus.x * 100}%`, top: `${focus.y * 100}%` }} aria-hidden="true">
      <span className="rc-ev-track"><i ref={sun}><Icon name="leak" /></i></span>
    </span>
  )
}

// "+0.7", only while the exposure isn't the camera's own choice. Tap it to go back.
export function EvReset({ cam, className, name }) {
  const ref = useRef(null)
  useEffect(() => cam.watch(({ ev }) => {
    ref.current.hidden = Math.abs(ev) < 0.05
    ref.current.lastChild.textContent = fmtEv(ev)
  }), [cam])
  return <button ref={ref} type="button" className={className} onClick={() => cam.resetEv()} aria-label={`Reset ${name.toLowerCase()}`} hidden><Icon name="x" /><span /></button>
}

// Out of sight until reached with the keyboard, unless it's opened with its button
export function EvSlider({ cam, className, name }) {
  const ref = useRef(null)
  useEffect(() => cam.watch(({ ev, base }) => {
    const input = ref.current
    input.min = base - SLIDE
    input.max = base + SLIDE
    input.value = ev
    input.setAttribute('aria-valuetext', fmtEv(ev))
    input.previousSibling.textContent = `☀ ${fmtEv(ev)}`
  }), [cam])
  return (
    <label className={className}>
      <span />
      <input ref={ref} type="range" step="0.1" onInput={(e) => cam.setEv(Number(e.target.value))} aria-label={name} />
    </label>
  )
}

// .5 / 1 / 2. Drag sideways over it for the dial; every zoom in between is real.
// quiet: only shown while zoomed (Locket's selfie camera)
const DIAL = 70 // px for twice as close
export function ZoomControl({ cam, stops, quiet = false }) {
  const group = useRef(null), range = useRef(null), strip = useRef(null), read = useRef(null)
  useEffect(() => cam.watch(({ zoom, min, max }) => {
    const text = fmtZoom(zoom)
    const marks = [...group.current.querySelectorAll('button')]
    const on = marks.findLast((b) => zoom >= b.dataset.z * 0.985) || marks[0]
    for (const b of marks) {
      b.classList.toggle('on', b === on)
      b.setAttribute('aria-pressed', b === on)
      const label = b === on ? text : b.dataset.z.replace(/^0/, '')
      if (b.textContent !== label) b.textContent = label
    }
    if (quiet) group.current.classList.toggle('rest', zoom < 1.02)
    range.current.min = min
    range.current.max = max
    range.current.value = zoom
    range.current.setAttribute('aria-valuetext', text)
    read.current.textContent = text
    strip.current.style.left = `calc(50% - ${Math.log2(zoom / min) * DIAL}px)`
    strip.current.style.width = `${Math.log2(max / min) * DIAL}px`
  }), [cam, stops, quiet])

  useEffect(() => {
    const el = group.current
    let g = null, dragged = false, timer = 0
    const down = (e) => { if (e.button > 0 || !e.isPrimary) return; dragged = false; g = { x: e.clientX, z: cam.zoom, id: e.pointerId } }
    const move = (e) => {
      if (g?.id !== e.pointerId) return
      const dx = e.clientX - g.x
      if (!dragged) {
        if (Math.abs(dx) < 6) return
        dragged = true
        g.x = e.clientX
        clearTimeout(timer)
        el.setPointerCapture(e.pointerId)
        el.classList.add('dial')
        cam.holdZoom(true)
        return
      }
      cam.setZoom(g.z * 2 ** (-dx / DIAL))
    }
    const up = (e) => {
      if (g?.id !== e.pointerId) return
      g = null
      if (!dragged) return
      cam.holdZoom(false)
      timer = setTimeout(() => el.classList.remove('dial'), 700)
    }
    const click = (e) => { if (dragged) { e.stopPropagation(); e.preventDefault() } dragged = false }
    const on = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up }
    for (const k in on) el.addEventListener(k, on[k])
    el.addEventListener('click', click, true)
    return () => { clearTimeout(timer); if (g && dragged) cam.holdZoom(false); for (const k in on) el.removeEventListener(k, on[k]); el.removeEventListener('click', click, true) }
  }, [cam])

  const marks = [...stops.filter((z) => z < 1), 1, 2, 4]
  return (
    <div ref={group} className="cam-lenses cam-zoom" role="group" aria-label="Zoom">
      {stops.map((z) => <button key={z} type="button" data-z={z} onClick={() => cam.setZoom(z, { animate: true })} aria-label={`Zoom ${z}x`} />)}
      <input ref={range} className="cam-hidden" type="range" step="0.1" onInput={(e) => cam.setZoom(Number(e.target.value))} aria-label="Zoom level" />
      <div className="cam-dial" aria-hidden="true">
        <b ref={read} />
        <div ref={strip}>{marks.map((z) => <i key={z} style={{ left: Math.log2(z / marks[0]) * DIAL }}>{`${z}`.replace(/^0/, '')}</i>)}</div>
      </div>
    </div>
  )
}
export const zoomStops = (wide) => (wide ? [Math.round(wide * 10) / 10, 1, 2] : [1, 2])

export function CameraMessage({ status, instead }) {
  if (status === 'live' || status === 'switching') return null
  return (
    <div className={`cam-msg ${status}`} role="status">
      {status === 'starting' && 'Opening camera…'}
      {status === 'error' && <>Camera isn't available here.<br />Pick a photo {instead} instead.</>}
      {status === 'denied' && <>Camera is blocked.<br /><span className="small">{isHomeScreenApp()
        ? <>Close GAVVY completely and open it again.<br />Still blocked? Allow the camera in the phone's Settings.</>
        : <>In Safari: tap <b>aA</b> → Website Settings → Camera → Allow.</>}<br />Or pick a photo {instead} instead.</span></>}
    </div>
  )
}
