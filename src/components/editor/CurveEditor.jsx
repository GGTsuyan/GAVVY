// The tone curve: tap to add a point, drag it, drag it out of the box or double-tap to remove it.
import { useRef, useState } from 'react'
import { MAX_POINTS, cleanCurve, curveFn, sampleCurve } from '../../lib/develop/curves'
import { Icon } from '../ui'

const GAP = 0.02 // points stay this far apart, so each can still be picked up
const OUT = 34 // px outside the box where letting go removes a point
const HIT = 24 // px around a point that belong to it
const same = (a, b) => JSON.stringify(cleanCurve(a)) === JSON.stringify(cleanCurve(b))
const keep = (v, a, b) => Math.min(b, Math.max(a, v))
let drags = 0

// points: [[x, y]...] from 0 to 1. children: what goes left of the two buttons.
export function CurveEditor({ label, color, points, onChange, onEnd, children }) {
  const box = useRef(null), drag = useRef(null), tapped = useRef({ t: 0, i: -1 })
  // Points that don't bend the line yet aren't worth saving, but they stay on screen
  const [mine, setMine] = useState(points)
  const [picked, setPicked] = useState(-1)
  const [leaving, setLeaving] = useState(-1)
  const list = same(mine, points) ? mine : points
  const on = picked < list.length ? picked : -1

  const put = (next, key) => { setMine(next); onChange(next, key) }
  const middle = (i) => i > 0 && i < list.length - 1
  const without = (from, i) => from.filter((_, j) => j !== i)
  const removeAt = (i) => {
    if (!middle(i)) return
    put(without(list, i), `cut${++drags}`)
    setPicked(-1)
    onEnd()
  }
  const moved = (from, i, x, y) => {
    const lo = i ? from[i - 1][0] + GAP : 0, hi = i < from.length - 1 ? from[i + 1][0] - GAP : 1
    return from.map((p, j) => (j === i ? [keep(x, lo, hi), keep(y, 0, 1)] : p))
  }
  // Where a new point fits on the line, or null
  const added = (x) => {
    if (list.length >= MAX_POINTS) return null
    const i = list.findIndex((p) => p[0] > x)
    if (i < 1 || x - list[i - 1][0] < GAP || list[i][0] - x < GAP) return null
    return { i, next: [...list.slice(0, i), [x, curveFn(list)(x)], ...list.slice(i)] }
  }
  const addInGap = () => {
    let at = 1
    for (let i = 1; i < list.length; i++) if (list[i][0] - list[i - 1][0] > list[at][0] - list[at - 1][0]) at = i
    const made = added((list[at][0] + list[at - 1][0]) / 2)
    if (made) { setMine(made.next); setPicked(made.i) }
  }

  const down = (e) => {
    if (e.button !== 0 || drag.current) return
    const r = box.current.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    const far = list.map((p) => Math.hypot(p[0] * r.width - x, (1 - p[1]) * r.height - y))
    let i = far.indexOf(Math.min(...far)), from = list
    const fresh = far[i] > HIT
    if (fresh) {
      const made = added(keep(x / r.width, 0, 1))
      if (!made) return
      i = made.i
      from = made.next
      setMine(from)
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, i, r, from, x: e.clientX, y: e.clientY, on: false, fresh, name: `curve${++drags}` }
    setPicked(i)
  }
  const move = (e) => {
    const d = drag.current
    if (d?.id !== e.pointerId) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.on && Math.hypot(dx, dy) < 4) return
    d.on = true
    const { r, i, from } = d
    d.out = i > 0 && i < from.length - 1 && (e.clientX < r.left - OUT || e.clientX > r.right + OUT || e.clientY < r.top - OUT || e.clientY > r.bottom + OUT)
    setLeaving(d.out ? i : -1)
    const next = moved(from, i, from[i][0] + dx / r.width, from[i][1] - dy / r.height)
    setMine(d.out ? from : next)
    onChange(d.out ? without(from, i) : next, d.name)
  }
  const up = (e) => {
    const d = drag.current
    if (d?.id !== e.pointerId) return
    drag.current = null
    setLeaving(-1)
    if (d.out) { setMine(without(d.from, d.i)); setPicked(-1) }
    if (!d.on && !d.fresh && e.type === 'pointerup') {
      const again = e.timeStamp - tapped.current.t < 350 && tapped.current.i === d.i
      tapped.current = { t: again ? 0 : e.timeStamp, i: d.i }
      if (again) removeAt(d.i)
    }
    onEnd()
  }
  const byKey = (e, i) => {
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeAt(i); return }
    const go = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, 0.01], ArrowDown: [0, -0.01] }[e.key]
    if (!go) return
    e.preventDefault()
    const k = e.shiftKey ? 5 : 1
    put(moved(list, i, list[i][0] + go[0] * k, list[i][1] + go[1] * k), `curve keys ${i}`)
  }

  const shown = leaving >= 0 ? without(list, leaving) : list
  const line = sampleCurve(shown, 97).map((v, i) => `${i ? 'L' : 'M'}${(i / 96 * 100).toFixed(2)} ${(100 - keep(v, 0, 1) * 100).toFixed(2)}`).join('')
  const pc = (v) => Math.round(v * 100)
  return (
    <div className="ed-curve" style={{ '--ch': color }}>
      <div className="ed-curve-top">
        {children}
        <button type="button" className="ed-mini" onClick={addInGap} disabled={list.length >= MAX_POINTS} aria-label="Add a point"><Icon name="plus" /></button>
        <button type="button" className="ed-mini" onClick={() => removeAt(on)} disabled={!middle(on)} aria-label="Remove this point"><Icon name="trash" /></button>
      </div>
      <div className="ed-curve-box" ref={box} role="group" aria-label={`${label} curve`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="grid" d="M25 0V100M50 0V100M75 0V100M0 25H100M0 50H100M0 75H100M0 100L100 0" />
          <path className="line" d={line} />
        </svg>
        {list.map((p, i) => (
          <span key={i} className={`ed-point ${i === on ? 'on' : ''} ${i === leaving ? 'out' : ''}`} style={{ left: `${p[0] * 100}%`, top: `${100 - p[1] * 100}%` }}
            role="slider" tabIndex={0} aria-label={`Point ${i + 1} of ${list.length}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pc(p[1])} aria-valuetext={`${pc(p[0])} becomes ${pc(p[1])}`}
            onFocus={() => setPicked(i)} onKeyDown={(e) => byKey(e, i)} onKeyUp={onEnd} onBlur={onEnd} />
        ))}
      </div>
    </div>
  )
}
