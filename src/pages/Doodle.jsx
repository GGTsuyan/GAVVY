// Draw something for each other. The latest one shows on the other person's Home.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { fmt, timeAgo } from '../lib/dates'
import { prefetchPhoto, uploadPhoto } from '../lib/photos'
import { Icon, PageHead, Photo, useToast } from '../components/ui'
import { Lightbox } from './Memories'

const COLORS = [['#F2EDE9', 'Bone'], ['#DE2A31', 'Blood'], ['#F0647A', 'Rose'], ['#AE92F0', 'Violet'], ['#A8A19E', 'Chrome']]
const SIZES = [3, 7, 14]
const BG = '#0A0808'

export default function Doodle() {
  const { list, add, partner, partnerSlot, nameOf } = useStore()
  const toast = useToast()
  const canvas = useRef(null)
  const strokes = useRef([])
  const current = useRef(null)
  const [color, setColor] = useState(COLORS[0][0])
  const [size, setSize] = useState(SIZES[1])
  const [count, setCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [viewing, setViewing] = useState(null)
  const past = useMemo(() => list('doodle'), [list])

  const redraw = () => {
    const c = canvas.current, ctx = c.getContext('2d')
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = BG; ctx.fillRect(0, 0, c.width, c.height)
    const k = c.width
    for (const s of strokes.current) {
      ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.size * k / 360; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
      if (s.pts.length === 1) { ctx.beginPath(); ctx.arc(s.pts[0][0] * k, s.pts[0][1] * k, ctx.lineWidth / 2, 0, 7); ctx.fill(); continue }
      ctx.beginPath(); ctx.moveTo(s.pts[0][0] * k, s.pts[0][1] * k)
      for (let i = 1; i < s.pts.length - 1; i++) {
        const [x, y] = s.pts[i], [nx, ny] = s.pts[i + 1]
        ctx.quadraticCurveTo(x * k, y * k, ((x + nx) / 2) * k, ((y + ny) / 2) * k)
      }
      const l = s.pts[s.pts.length - 1]; ctx.lineTo(l[0] * k, l[1] * k); ctx.stroke()
    }
  }
  useEffect(() => {
    const c = canvas.current
    const fit = () => { const w = c.getBoundingClientRect().width; c.width = c.height = Math.round(w * Math.min(2, window.devicePixelRatio || 1)); redraw() }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  const point = (e) => { const r = canvas.current.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width] }
  const down = (e) => { e.preventDefault(); canvas.current.setPointerCapture(e.pointerId); current.current = { color, size, pts: [point(e)] }; strokes.current.push(current.current); redraw() }
  const move = (e) => { if (!current.current) return; current.current.pts.push(point(e)); redraw() }
  const up = () => { if (current.current) { current.current = null; setCount(strokes.current.length) } }
  const undo = () => { strokes.current.pop(); setCount(strokes.current.length); redraw() }
  const clear = () => { strokes.current = []; setCount(0); redraw() }

  const send = async () => {
    setBusy(true)
    try {
      const blob = await new Promise((res) => canvas.current.toBlob(res, 'image/png'))
      const photo = await uploadPhoto(blob)
      await add('doodle', { photo, to: partnerSlot })
      clear()
      toast(`Sent to ${partner}`)
    } catch (e) { toast(`Could not send: ${e.message}`, 'err') }
    setBusy(false)
  }

  return (
    <>
      <PageHead title="Doodle" sub={`Draw something for ${partner}`} />
      <div className="doodle-pad">
        <canvas ref={canvas} className="doodle-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Drawing canvas" />
        <div className="doodle-tools">
          <div className="row" style={{ gap: 6 }}>
            {COLORS.map(([c, n]) => <button key={c} className={`swatch ${color === c ? 'on' : ''}`} style={{ '--c': c }} onClick={() => setColor(c)} aria-label={n} aria-pressed={color === c} />)}
          </div>
          <div className="row" style={{ gap: 6 }}>
            {SIZES.map((s) => <button key={s} className={`brush ${size === s ? 'on' : ''}`} onClick={() => setSize(s)} aria-label={`Brush ${s}`} aria-pressed={size === s}><i style={{ width: s + 2, height: s + 2 }} /></button>)}
          </div>
        </div>
        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          <button className="btn ghost sm" onClick={undo} disabled={!count}><Icon name="left" />Undo</button>
          <button className="btn ghost sm" onClick={clear} disabled={!count}><Icon name="x" />Clear</button>
          <div className="grow" />
          <button className="btn" onClick={send} disabled={!count || busy}><Icon name="heart" />{busy ? 'Sending…' : 'Send'}</button>
        </div>
      </div>

      {past.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Our doodles</h2></div>
          <div className="doodle-grid">
            {past.map((d) => (
              <button key={d.id} data-photo-id={d.id} onPointerDown={() => prefetchPhoto(d.data.photo)} className="doodle-thumb" onClick={() => setViewing(d)}>
                <Photo path={d.data.photo} alt={`Doodle by ${nameOf(d.created_by)}`} thumb />
                <span className={`who-tag p${d.created_by}`}>{nameOf(d.created_by)}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {viewing && <Lightbox items={past.map((d) => ({ ...d, data: { ...d.data, title: `By ${nameOf(d.created_by)}`, date: d.created_at.slice(0, 10) } }))} start={viewing}
        onClose={() => setViewing(null)} onInfo={() => setViewing(null)} caption={(d) => `${fmt(d.data.date)} · ${timeAgo(d.created_at)}`} />}
    </>
  )
}
