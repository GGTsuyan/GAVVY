// The crop frame on top of the picture: drag inside to move it, a corner or an edge to resize it.
import { useRef } from 'react'

const SIDES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
let drags = 0

// box: { x, y, w, h } as shares of the picture. begin() gives what works out the moves (see crop.js).
export function CropFrame({ box, begin, onChange, onEnd }) {
  const ref = useRef(null), drag = useRef(null)
  const down = (e) => {
    if (e.button !== 0 || drag.current) return
    e.preventDefault()
    ref.current.focus({ preventScroll: true })
    const r = ref.current.parentElement.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, side: e.target.dataset.side, x: e.clientX, y: e.clientY, r, tool: begin(), name: `crop${++drags}` }
  }
  const move = (e) => {
    const d = drag.current
    if (d?.id !== e.pointerId) return
    const dx = (e.clientX - d.x) / d.r.width, dy = (e.clientY - d.y) / d.r.height
    onChange(d.tool, d.side ? d.tool.resize(d.side, dx, dy) : d.tool.move(dx, dy), d.name)
  }
  const up = (e) => {
    if (drag.current?.id !== e.pointerId) return
    drag.current = null
    onEnd()
  }
  const byKey = (e) => {
    const go = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key]
    if (!go) return
    e.preventDefault()
    const tool = begin()
    onChange(tool, e.shiftKey ? tool.resize(go[0] ? 'e' : 's', ...go) : tool.move(...go), 'crop keys')
  }
  const pc = (v) => `${v * 100}%`
  return (
    <div className="ed-crop" ref={ref} style={{ left: pc(box.x), top: pc(box.y), width: pc(box.w), height: pc(box.h) }}
      role="group" tabIndex={0} aria-roledescription="crop frame" aria-label={`Crop, ${Math.round(box.w * 100)}% wide, ${Math.round(box.h * 100)}% high`} aria-description="Arrow keys move it, with Shift they resize it"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onKeyDown={byKey} onKeyUp={onEnd} onBlur={onEnd}>
      <span className="ed-thirds" />
      {SIDES.map((s) => <i key={s} className={`ed-grip ${s}`} data-side={s} />)}
    </div>
  )
}
