// A slider for thumbs: the whole row can be dragged, from wherever the finger lands, and scrolling past it
// never moves it. Double-tap puts the value back. The range input underneath is for keyboards and VoiceOver.
import { memo, useEffect, useRef, useState } from 'react'
import { GRAB, SLACK, sideways } from '../../lib/sideways'

let drags = 0 // every drag gets its own name, see editHistory.js

export const signed = (v) => `${v > 0 ? '+' : ''}${v}`.replace('-', '−')

// name: what it is, when the label is a hint
function SliderRow({ label, name = label, value, min, max, step = 1, def = 0, format, gain = 1, track, disabled, auto = false, onChange, onEnd }) {
  const row = useRef(null), input = useRef(null), rail = useRef(null)
  const drag = useRef(null), tapped = useRef(0), keys = useRef(null)
  const latest = useRef(null)
  latest.current = { onEnd }
  const [exact, setExact] = useState(null) // where the finger has it, between two steps
  const at = (v) => (v - min) / (max - min) * 100
  const fit = (v) => Number((Math.round((Math.min(max, Math.max(min, v)) - min) / step) * step + min).toFixed(3)) + 0
  const text = auto ? 'Auto' : format ? format(value) : min < 0 ? signed(value) : `${value}`

  // Arrow keys: presses close together are one step
  const byKey = (e) => {
    keys.current ??= { name: `key${++drags}` }
    clearTimeout(keys.current.timer)
    keys.current.timer = setTimeout(endKeys, 700)
    onChange(fit(Number(e.target.value)), keys.current.name)
  }
  const endKeys = () => {
    if (!keys.current) return
    clearTimeout(keys.current.timer)
    keys.current = null
    latest.current.onEnd()
  }
  useEffect(() => () => { endKeys(); if (drag.current?.on) latest.current.onEnd() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const onThumb = (x) => { const box = rail.current.lastChild.getBoundingClientRect(); return Math.abs(x - box.left - box.width / 2) <= GRAB }
  // Once it's a drag, the panel may not start scrolling under the finger: that would end it halfway.
  // On the thumb that's certain from the start, which also keeps the phone's own swipe back away from it.
  useEffect(() => {
    const el = row.current
    const stay = (e) => {
      const d = drag.current, t = e.targetTouches[0]
      if (d && t && e.cancelable && (d.on || d.held || sideways(t.clientX - d.x, t.clientY - d.y) !== null)) e.preventDefault()
    }
    const hold = (e) => { if (e.cancelable && !input.current.disabled && onThumb(e.targetTouches[0].clientX)) e.preventDefault() }
    el.addEventListener('touchstart', hold, { passive: false })
    el.addEventListener('touchmove', stay, { passive: false })
    return () => { el.removeEventListener('touchstart', hold); el.removeEventListener('touchmove', stay) }
  }, [])

  const down = (e) => {
    if (disabled || e.button !== 0 || drag.current) return
    endKeys()
    const box = rail.current.getBoundingClientRect()
    const d = drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: value, last: value, width: box.width, held: e.pointerType !== 'mouse' && onThumb(e.clientX), on: false, name: `drag${++drags}` }
    if (e.pointerType !== 'mouse') return
    input.current.focus({ preventScroll: true })
    // With a mouse, a click on the line goes there
    if (Math.abs(e.clientY - (box.top + box.height / 2)) < 14 && Math.abs(e.clientX - box.left - at(value) / 100 * box.width) > 14) {
      start(e)
      d.from = d.last = fit(min + (e.clientX - box.left) / box.width * (max - min))
      onChange(d.from, d.name)
    }
  }
  const start = (e) => {
    drag.current.on = true
    drag.current.x = e.clientX
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!d.on) {
      if (e.pointerType === 'mouse' && !e.buttons) { drag.current = null; return } // let go outside the row
      const dx = e.clientX - d.x, dy = e.clientY - d.y
      if (Math.hypot(dx, dy) >= SLACK) d.moved = true
      const by = d.panel ? null : sideways(dx, dy, d.held)
      if (by === null) {
        // When it's scrolling, the browser ends it with pointercancel. On the thumb it can't scroll, so that's done here.
        if (d.held && !d.panel && Math.abs(dy) >= 12) {
          const panel = row.current.closest('.ed-panel')
          if (panel && panel.scrollHeight > panel.clientHeight + 4) { d.panel = panel; d.top = panel.scrollTop + dy }
        }
        if (d.panel) d.panel.scrollTop = d.top - dy
        return
      }
      start(e)
      d.x -= by
    }
    const per = (max - min) * gain / d.width, raw = d.from + (e.clientX - d.x) * per, there = Math.min(max, Math.max(min, raw))
    d.x += (raw - there) / per // past the end: turning back moves it right away
    setExact(there)
    const v = fit(there)
    if (v === d.last) return
    d.last = v
    onChange(v, d.name)
  }
  const up = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    setExact(null)
    if (d.on) { onEnd(); return }
    if (d.moved || e.type !== 'pointerup') return
    const again = e.timeStamp - tapped.current < 350
    tapped.current = again ? 0 : e.timeStamp
    if (again) { onChange(def); onEnd() }
  }

  // A finger belongs to the part of the row it landed on until start() takes it over. That part then loses it,
  // which is heard here too but isn't the end of the drag.
  const lost = (e) => { if (e.target === e.currentTarget) up(e) }

  const a = at(exact ?? value), b = at(def)
  return (
    <div ref={row} className={`ed-slider ${disabled ? 'off' : ''} ${value !== def ? 'set' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={lost}>
      <input ref={input} type="range" min={min} max={max} step={step} value={value} disabled={disabled} aria-label={name} aria-valuetext={text} onChange={byKey} onBlur={endKeys} />
      <span aria-hidden="true">{label}</span><b aria-hidden="true">{text}</b>
      <div className="ed-rail" ref={rail} style={track && { background: track }}>
        {!track && <i style={{ left: `${Math.min(a, b)}%`, width: `${Math.abs(a - b)}%` }} />}
        {min < def && def < max && <s style={{ left: `${b}%` }} />}
        <em style={{ left: `${a}%` }} />
      </div>
    </div>
  )
}
// The functions it gets are new on every draw but always do the same, so they don't count
const shown = ['label', 'value', 'min', 'max', 'step', 'def', 'gain', 'track', 'disabled', 'auto']
export const Slider = memo(SliderRow, (a, b) => shown.every((k) => a[k] === b[k]))
