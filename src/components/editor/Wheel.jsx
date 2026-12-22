// A colour wheel: the direction is the hue, the distance from the middle is how strong it is.
import { useRef } from 'react'

let drags = 0

// onChange(h, s, key), onEnd()
export function Wheel({ label, h, s, onChange, onEnd }) {
  const ref = useRef(null), drag = useRef(null), tapped = useRef(0)
  const rad = h * Math.PI / 180

  const send = (e) => {
    const box = ref.current.getBoundingClientRect(), d = drag.current
    const x = e.clientX - box.left - box.width / 2, y = e.clientY - box.top - box.height / 2
    const far = Math.min(100, Math.round(Math.hypot(x, y) / (box.width / 2 - 8) * 100))
    d.on = true
    onChange(far ? Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360) % 360 : h, far, d.name)
  }
  const down = (e) => {
    if (e.button !== 0 || drag.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, name: `wheel${++drags}` }
  }
  const move = (e) => {
    const d = drag.current
    if (d?.id === e.pointerId && (d.on || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 3)) send(e)
  }
  const up = (e) => {
    const d = drag.current
    if (d?.id !== e.pointerId) return
    if (!d.on && e.type === 'pointerup') {
      const again = e.timeStamp - tapped.current < 350
      tapped.current = again ? 0 : e.timeStamp
      if (again) onChange(0, 0, d.name)
      else send(e)
    }
    drag.current = null
    onEnd()
  }
  const byKey = (e) => {
    const go = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]
    if (!go) return
    e.preventDefault()
    onChange((h + go[0] + 360) % 360, Math.min(100, Math.max(0, s + go[1])), 'wheel keys')
  }
  const dot = `hsl(${h} 100% ${100 - s / 2}%)`
  return (
    <div className="ed-wheel" ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
      role="slider" tabIndex={0} aria-label={`${label} color`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={s} aria-valuetext={s ? `Hue ${h}, strength ${s}` : 'No color'}
      aria-description="Left and right change the hue, up and down the strength" onKeyDown={byKey} onKeyUp={onEnd} onBlur={onEnd}>
      <em style={{ left: `calc(50% + ${Math.cos(rad) * s / 100} * (50% - 8px))`, top: `calc(50% + ${Math.sin(rad) * s / 100} * (50% - 8px))`, background: dot }} />
    </div>
  )
}
