// A slider for thumbs: the whole row can be dragged, from wherever the finger lands, and scrolling past it
// never moves it. Double-tap puts the value back. The range input underneath is for keyboards and VoiceOver.
import { memo, useEffect, useRef } from 'react'

let drags = 0 // every drag gets its own name, see editHistory.js

export const signed = (v) => `${v > 0 ? '+' : ''}${v}`.replace('-', '−')

function SliderRow({ label, value, min, max, step = 1, def = 0, format, gain = 1, track, disabled, onChange, onEnd }) {
  const input = useRef(null), rail = useRef(null)
  const drag = useRef(null), tapped = useRef(0), keys = useRef(null)
  const latest = useRef(null)
  latest.current = { onEnd }
  const at = (v) => (v - min) / (max - min) * 100
  const fit = (v) => Number((Math.round((Math.min(max, Math.max(min, v)) - min) / step) * step + min).toFixed(3)) + 0
  const text = format ? format(value) : min < 0 ? signed(value) : `${value}`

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

  const down = (e) => {
    if (disabled || e.button !== 0 || drag.current) return
    endKeys()
    const box = rail.current.getBoundingClientRect()
    const d = drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: value, last: value, width: box.width, on: false, name: `drag${++drags}` }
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
      const dx = Math.abs(e.clientX - d.x), dy = Math.abs(e.clientY - d.y)
      if (Math.max(dx, dy) < 5) return
      if (dy > dx) { drag.current = null; return }
      start(e)
      return
    }
    const v = fit(d.from + (e.clientX - d.x) / d.width * (max - min) * gain)
    if (v === d.last) return
    d.last = v
    onChange(v, d.name)
  }
  const up = (e) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (d.on) { onEnd(); return }
    if (e.type !== 'pointerup') return
    const again = e.timeStamp - tapped.current < 350
    tapped.current = again ? 0 : e.timeStamp
    if (again) { onChange(def); onEnd() }
  }

  const a = at(value), b = at(def)
  return (
    <div className={`ed-slider ${disabled ? 'off' : ''} ${value !== def ? 'set' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
      <input ref={input} type="range" min={min} max={max} step={step} value={value} disabled={disabled} aria-label={label} aria-valuetext={text} onChange={byKey} onBlur={endKeys} />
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
const shown = ['label', 'value', 'min', 'max', 'step', 'def', 'gain', 'track', 'disabled']
export const Slider = memo(SliderRow, (a, b) => shown.every((k) => a[k] === b[k]))
