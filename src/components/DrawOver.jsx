// Draw on top of a photo and send it back, like a Locket reply.
import { useEffect, useRef, useState } from 'react'
import { usePhoto } from '../lib/photos'
import { Icon } from './ui'

const COLORS = [['#F2EDE9', 'Bone'], ['#DE2A31', 'Blood'], ['#F0647A', 'Rose'], ['#AE92F0', 'Violet'], ['#111111', 'Ink']]
const SIZES = [4, 8, 16]

export default function DrawOver({ path, onSend, busy }) {
  const url = usePhoto(path)
  const canvas = useRef(null)
  const img = useRef(null)
  const strokes = useRef([])
  const current = useRef(null)
  const [color, setColor] = useState(COLORS[0][0])
  const [size, setSize] = useState(SIZES[1])
  const [count, setCount] = useState(0)
  const [ready, setReady] = useState(false)

  const redraw = () => {
    const c = canvas.current
    if (!c) return
    const ctx = c.getContext('2d'), k = c.width
    ctx.clearRect(0, 0, k, k)
    const i = img.current
    if (i) { // cover-crop the photo into the square
      const side = Math.min(i.naturalWidth, i.naturalHeight)
      ctx.drawImage(i, (i.naturalWidth - side) / 2, (i.naturalHeight - side) / 2, side, side, 0, 0, k, k)
    }
    for (const s of strokes.current) {
      ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.size * k / 360; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
      if (s.pts.length === 1) { ctx.beginPath(); ctx.arc(s.pts[0][0] * k, s.pts[0][1] * k, ctx.lineWidth / 2, 0, 7); ctx.fill(); continue }
      ctx.beginPath(); ctx.moveTo(s.pts[0][0] * k, s.pts[0][1] * k)
      for (let j = 1; j < s.pts.length - 1; j++) {
        const [x, y] = s.pts[j], [nx, ny] = s.pts[j + 1]
        ctx.quadraticCurveTo(x * k, y * k, ((x + nx) / 2) * k, ((y + ny) / 2) * k)
      }
      const l = s.pts[s.pts.length - 1]; ctx.lineTo(l[0] * k, l[1] * k); ctx.stroke()
    }
  }

  useEffect(() => {
    if (!url) return
    const i = new Image()
    i.crossOrigin = 'anonymous' // so the drawing can be saved
    i.onload = () => { img.current = i; setReady(true); redraw() }
    i.src = url
  }, [url])
  useEffect(() => {
    const c = canvas.current
    const w = c.getBoundingClientRect().width
    c.width = c.height = Math.round(w * Math.min(2, window.devicePixelRatio || 1))
    redraw()
  }, [])

  const point = (e) => { const r = canvas.current.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width] }
  const down = (e) => { e.preventDefault(); canvas.current.setPointerCapture(e.pointerId); current.current = { color, size, pts: [point(e)] }; strokes.current.push(current.current); redraw() }
  const move = (e) => { if (!current.current) return; current.current.pts.push(point(e)); redraw() }
  const up = () => { if (current.current) { current.current = null; setCount(strokes.current.length) } }
  const undo = () => { strokes.current.pop(); setCount(strokes.current.length); redraw() }
  const send = () => canvas.current.toBlob((b) => b && onSend(b), 'image/jpeg', 0.9)

  return (
    <div className="draw-over">
      <canvas ref={canvas} className="doodle-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Draw on the photo" />
      <div className="doodle-tools">
        <div className="row" style={{ gap: 6 }}>
          {COLORS.map(([c, n]) => <button key={c} className={`swatch ${color === c ? 'on' : ''}`} style={{ '--c': c }} onClick={() => setColor(c)} aria-label={n} aria-pressed={color === c} />)}
        </div>
        <div className="row" style={{ gap: 6 }}>
          {SIZES.map((s) => <button key={s} className={`brush ${size === s ? 'on' : ''}`} onClick={() => setSize(s)} aria-label={`Brush ${s}`} aria-pressed={size === s}><i style={{ width: s / 2 + 3, height: s / 2 + 3 }} /></button>)}
        </div>
      </div>
      <div className="row" style={{ gap: 8, marginTop: 12 }}>
        <button className="btn ghost sm" onClick={undo} disabled={!count}><Icon name="left" />Undo</button>
        <div className="grow" />
        <button className="btn" onClick={send} disabled={!count || !ready || busy}><Icon name="heart" />{busy ? 'Sending…' : 'Send back'}</button>
      </div>
    </div>
  )
}
