// Square in-app camera, like Locket. The front camera is saved the way you see it
// in the preview (mirrored), the same as the iPhone Camera app.
import { useEffect, useRef, useState } from 'react'
import { Icon } from './ui'

const SIZE = 1200

export default function Camera({ onShot, label = 'Take photo' }) {
  const video = useRef(null)
  const stream = useRef(null)
  const gallery = useRef(null)
  const [facing, setFacing] = useState(() => { try { return localStorage.getItem('gavvy-cam') || 'user' } catch { return 'user' } })
  const [state, setState] = useState('starting') // starting | live | error

  useEffect(() => {
    let alive = true
    setState('starting')
    const start = async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1920 } }, audio: false })
        if (!alive) { s.getTracks().forEach((t) => t.stop()); return }
        stream.current = s
        video.current.srcObject = s
        await video.current.play().catch(() => {})
        setState('live')
      } catch { if (alive) setState('error') }
    }
    start()
    return () => { alive = false; stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null }
  }, [facing])

  const flip = () => {
    const next = facing === 'user' ? 'environment' : 'user'
    try { localStorage.setItem('gavvy-cam', next) } catch { /* ignore */ }
    setFacing(next)
  }

  const shoot = () => {
    const v = video.current
    if (!v?.videoWidth) return
    const side = Math.min(v.videoWidth, v.videoHeight)
    const sx = (v.videoWidth - side) / 2, sy = (v.videoHeight - side) / 2
    const c = document.createElement('canvas')
    c.width = c.height = Math.min(SIZE, side)
    const ctx = c.getContext('2d')
    if (facing === 'user') { ctx.translate(c.width, 0); ctx.scale(-1, 1) } // keep the selfie as you saw it
    ctx.drawImage(v, sx, sy, side, side, 0, 0, c.width, c.height)
    c.toBlob((b) => b && onShot(b), 'image/jpeg', 0.9)
  }

  return (
    <div className="cam">
      <div className="cam-view">
        <video ref={video} playsInline muted autoPlay className={facing === 'user' ? 'mirror' : ''} />
        {state !== 'live' && (
          <div className="cam-msg">
            {state === 'starting' ? 'Opening camera…' : <>Camera isn't available here.<br />Pick a photo instead.</>}
          </div>
        )}
      </div>
      <div className="cam-bar">
        <button className="cam-side" onClick={() => gallery.current.click()} aria-label="Pick from photos"><Icon name="photo" /></button>
        <button className="cam-shutter" onClick={shoot} disabled={state !== 'live'} aria-label={label}><span /></button>
        <button className="cam-side" onClick={flip} aria-label="Switch camera"><Icon name="shuffle" /></button>
      </div>
      <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onShot(f); e.target.value = '' }} />
    </div>
  )
}
