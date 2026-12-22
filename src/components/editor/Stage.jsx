// Where the picture sits: hold it to compare, pinch or use the wheel to zoom, drag to look around,
// double-tap to zoom in and back. Zoom stays until it's put back.
import { useEffect, useRef, useState } from 'react'

const MAX = 8, TAP_ZOOM = 2.5
const HOLD_MS = 160

// still: no gestures (something on the picture has its own, like the crop frame)
export function Stage({ still, badge, onHold, onZoom, children }) {
  const stage = useRef(null), view = useRef(null)
  const at = useRef({ s: 1, x: 0, y: 0 })
  const fingers = useRef(new Map()), g = useRef({}), tapped = useRef({ t: 0 })
  const [zoom, setZoom] = useState(1)

  const put = (s, x, y) => {
    const a = stage.current, v = view.current
    s = Math.min(MAX, Math.max(1, s))
    const mx = Math.max(0, (v.offsetWidth * s - a.clientWidth) / 2), my = Math.max(0, (v.offsetHeight * s - a.clientHeight) / 2)
    at.current = { s, x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) }
    v.style.transform = s === 1 ? '' : `translate(${at.current.x}px, ${at.current.y}px) scale(${s})`
  }
  // Zooms so that the spot under the finger stays under it. px, py from the middle of the stage.
  const about = (s, px, py, from = at.current, tx = px, ty = py) => { const k = Math.min(MAX, Math.max(1, s)) / from.s; put(from.s * k, tx - (px - from.x) * k, ty - (py - from.y) * k) }
  const done = () => { const s = Math.round(at.current.s * 10) / 10; setZoom(s); onZoom(s) }
  const reset = () => { put(1, 0, 0); done() }
  const spot = (x, y) => { const r = stage.current.getBoundingClientRect(); return [x - r.left - r.width / 2, y - r.top - r.height / 2] }
  const pair = () => { const [a, b] = [...fingers.current.values()]; return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), p: spot((a.x + b.x) / 2, (a.y + b.y) / 2) } }

  const drop = (hold = true) => { clearTimeout(g.current.timer); if (g.current.held && hold) onHold(false); g.current.held = false }
  const down = (e) => {
    if (still || e.button !== 0 || e.target.closest('button') || fingers.current.size > 1) return
    e.currentTarget.setPointerCapture(e.pointerId)
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.current.size === 2) {
      drop()
      g.current = { pinch: { ...pair(), from: at.current } }
      return
    }
    g.current = { x: e.clientX, y: e.clientY, from: at.current, t: e.timeStamp }
    g.current.timer = setTimeout(() => { g.current.held = true; onHold(true) }, HOLD_MS)
  }
  const move = (e) => {
    const f = fingers.current.get(e.pointerId), n = g.current
    if (!f) return
    f.x = e.clientX
    f.y = e.clientY
    if (n.pinch) {
      if (fingers.current.size < 2) return
      const { d, p } = pair()
      about(n.pinch.from.s * d / n.pinch.d, n.pinch.p[0], n.pinch.p[1], n.pinch.from, p[0], p[1])
      return
    }
    const dx = e.clientX - n.x, dy = e.clientY - n.y
    if (!n.moved && Math.hypot(dx, dy) < 8) return
    n.moved = true
    if (n.held) return
    clearTimeout(n.timer)
    if (n.from.s > 1) put(n.from.s, n.from.x + dx, n.from.y + dy)
  }
  const up = (e) => {
    if (!fingers.current.delete(e.pointerId)) return
    const n = g.current
    if (n.pinch) {
      if (at.current.s < 1.05) put(1, 0, 0)
      done()
      const [left] = fingers.current.values() // the other finger goes on moving the picture
      g.current = left ? { x: left.x, y: left.y, from: at.current, moved: true } : {}
      return
    }
    const quick = !n.held && !n.moved && e.type === 'pointerup'
    drop()
    if (!quick) return
    const l = tapped.current, twice = e.timeStamp - l.t < 320 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 40
    tapped.current = twice ? { t: 0 } : { t: e.timeStamp, x: e.clientX, y: e.clientY }
    if (!twice) return
    if (at.current.s > 1) reset()
    else { about(TAP_ZOOM, ...spot(e.clientX, e.clientY)); done() }
  }

  const latest = useRef(null)
  latest.current = { still, about, spot, done, reset, put, drop }
  useEffect(() => { if (still) { fingers.current.clear(); latest.current.drop(); if (at.current.s !== 1) latest.current.reset() } }, [still])
  useEffect(() => {
    const el = stage.current
    let timer
    const onWheel = (e) => {
      const l = latest.current
      if (l.still) return
      e.preventDefault()
      l.about(at.current.s * Math.exp(-e.deltaY / (e.ctrlKey ? 100 : 400)), ...l.spot(e.clientX, e.clientY))
      clearTimeout(timer)
      timer = setTimeout(l.done, 150)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    const o = new ResizeObserver(() => { const a = at.current; if (a.s > 1) latest.current.put(a.s, a.x, a.y) })
    o.observe(el)
    return () => { el.removeEventListener('wheel', onWheel); o.disconnect(); clearTimeout(timer); clearTimeout(g.current.timer) }
  }, [])

  return (
    <div className={`ed-stage ${still ? 'still' : ''}`} ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={(e) => e.preventDefault()}>
      <div className="ed-view" ref={view}>{children}</div>
      {badge && <span className="ed-badge" role="status">{badge}</span>}
      {zoom > 1 && <button type="button" className="ed-zoom" onClick={reset} aria-label={`Zoomed ${zoom} times. Show the whole picture`}>{zoom}×</button>}
    </div>
  )
}
