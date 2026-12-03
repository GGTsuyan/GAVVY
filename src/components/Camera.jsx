// Square in-app camera, like Locket.
// - 0.5 / 1x / 2x on the back camera. It opens the phone's combined back camera, which zooms smoothly
//   from 0.5x (iPhones with an ultra wide). Only when that can't go below 1x does 0.5 switch to the ultra wide lens.
// - pinch to zoom (hardware zoom when the camera supports it, otherwise a matching crop)
// - flash: the real torch when the camera has one, otherwise a bright screen flash
// - one camera stream is kept while you stay on Locket (Retake reuses it), and turned off when you leave
// - tap to focus, then drag up/down to brighten or darken (like Gavvy Cam); the photo is saved as you see it
// The front camera is saved the way you see it in the preview (mirrored), like the iPhone Camera app.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './ui'

const OUT = 2048 // longest side of the saved photo
const MAX_ZOOM = 5

// ---- one shared stream for the whole app visit ----
const shared = { stream: null, ids: [], timer: null, devices: null, pending: null }

// Turns the camera off. Locket calls this when you leave the page.
export function stopShared() {
  clearTimeout(shared.timer)
  shared.stream?.getTracks().forEach((t) => t.stop())
  shared.stream = null
  shared.ids = []
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopShared() })
}

const live = (s) => s && s.getVideoTracks().some((t) => t.readyState === 'live')

export function getStream(key, deviceId, facing) {
  clearTimeout(shared.timer)
  if (live(shared.stream) && shared.ids.includes(key)) return Promise.resolve(shared.stream)
  if (shared.pending?.key === key) return shared.pending.p // already asking for this camera
  const p = openStream(key, deviceId, facing).finally(() => { if (shared.pending?.p === p) shared.pending = null })
  shared.pending = { key, p }
  return p
}

async function openStream(key, deviceId, facing) {
  stopShared()
  const base = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: facing }
  let s
  try {
    s = await navigator.mediaDevices.getUserMedia({ video: { ...base, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false })
  } catch (e) {
    if (e?.name === 'NotAllowedError') throw e
    s = await navigator.mediaDevices.getUserMedia({ video: { ...base, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
  }
  // A different camera was asked for while this one was opening: drop this one
  if (shared.pending && shared.pending.key !== key) { s.getTracks().forEach((t) => t.stop()); return s }
  const track = s.getVideoTracks()[0]
  shared.stream = s
  shared.ids = [key, track?.getSettings?.().deviceId].filter(Boolean)
  // Keep focus, exposure and white balance adjusting on their own where the browser lets us.
  const caps = track?.getCapabilities?.() || {}
  const adv = ['focusMode', 'exposureMode', 'whiteBalanceMode']
    .filter((k) => caps[k]?.includes?.('continuous'))
    .map((k) => ({ [k]: 'continuous' }))
  if (adv.length) await track.applyConstraints({ advanced: adv }).catch(() => {})
  return s
}

async function backLenses() {
  if (shared.devices) return shared.devices
  const all = await navigator.mediaDevices.enumerateDevices().catch(() => [])
  const cams = all.filter((d) => d.kind === 'videoinput' && d.label)
  if (!cams.length) return { ultra: null, main: null }
  // Some iPhones call the selfie camera "Front Ultra Wide", so only count cameras on the back
  const facingOf = (d) => { try { return d.getCapabilities?.().facingMode || [] } catch { return [] } }
  const isBack = (d) => !/front|user|face/i.test(d.label) && !facingOf(d).includes('user') && (/back|rear|environment/i.test(d.label) || facingOf(d).includes('environment'))
  const backs = cams.filter(isBack)
  const ultra = backs.find((d) => /ultra ?wide/i.test(d.label))
  const main = backs.find((d) => !/ultra|dual|triple|telephoto/i.test(d.label))
  shared.devices = { ultra: ultra?.deviceId || null, main: main?.deviceId || null }
  return shared.devices
}

const load = (k, d) => { try { return localStorage.getItem(k) || d } catch { return d } }
const save = (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }
const nextFrame = (v) => new Promise((r) => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => r()) : requestAnimationFrame(() => r())))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const fmtZoom = (z) => `${Math.round(z * 10) / 10}`.replace(/\.0$/, '') + 'x'

// Same as CSS brightness(k) on the preview: every colour multiplied by k
function brighten(ctx, w, h, k) {
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const lut = new Uint8ClampedArray(256)
  for (let i = 0; i < 256; i++) lut[i] = i * k
  for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]] }
  ctx.putImageData(img, 0, 0)
}

export default function Camera({ onShot, label = 'Take photo' }) {
  const video = useRef(null)
  const gallery = useRef(null)
  const native = useRef(null)
  const pinch = useRef(null)
  const viewRef = useRef(null)
  const gesture = useRef(null) // one finger: { x, y, ev, mode: null | 'ev' | 'scroll' }
  const focusTimer = useRef(0)
  const [focus, setFocus] = useState(null) // { x, y, k } in 0..1 of the preview
  const [ev, setEv] = useState(0) // exposure, -2..+2 stops
  const focusOn = useRef(false)
  focusOn.current = !!focus
  const zoomRaf = useRef(0)
  const [facing, setFacing] = useState(() => load('gavvy-cam', 'user'))
  const [lens, setLens] = useState('main') // main | ultra (back camera only, when smooth zoom can't reach 0.5)
  const [lenses, setLenses] = useState(shared.devices || { ultra: null, main: null })
  const [flash, setFlash] = useState(() => load('gavvy-flash', 'off') === 'on')
  const [zoom, setZoom] = useState(1)
  const [hw, setHw] = useState(null) // hardware zoom range { min, max } or null
  const [torch, setTorch] = useState(false)
  const [state, setState] = useState('starting') // starting | live | error | denied
  const [flashing, setFlashing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wake, setWake] = useState(0)

  const back = facing === 'environment'
  const useUltra = back && lens === 'ultra' && lenses.ultra
  const deviceId = useUltra ? lenses.ultra : null // null = the combined back camera, like Gavvy Cam
  const key = !back ? 'user' : deviceId || 'environment'

  // Start (or reuse) the camera
  useEffect(() => {
    let alive = true
    setState((s) => (s === 'live' ? s : 'starting'))
    const start = async () => {
      try {
        const s = await getStream(key, deviceId, facing)
        if (!alive) return
        const v = video.current
        if (v.srcObject !== s) v.srcObject = s
        await v.play().catch(() => {})
        const track = s.getVideoTracks()[0]
        // Asked for a back lens but got the selfie camera: forget that lens and use the main one
        if (back && deviceId && (track?.getSettings?.().facingMode === 'user' || /front/i.test(track?.label || ''))) {
          return dropLens(deviceId)
        }
        const caps = track?.getCapabilities?.() || {}
        setHw(caps.zoom && caps.zoom.max > caps.zoom.min ? { min: caps.zoom.min, max: caps.zoom.max } : null)
        setTorch(!!caps.torch)
        setState('live')
        track?.addEventListener('ended', () => alive && setWake((n) => n + 1), { once: true })
        if (!shared.devices) {
          const found = await backLenses()
          if (alive && (found.main || found.ultra)) setLenses(found)
        }
      } catch (e) {
        if (alive && back && deviceId && deviceId === lenses.ultra) return dropLens(deviceId)
        if (alive) setState(e?.name === 'NotAllowedError' ? 'denied' : 'error')
      }
    }
    start()
    return () => {
      alive = false
    }
  }, [key, deviceId, facing, wake])

  function dropLens(id) {
    stopShared()
    const next = { ...lenses, ultra: lenses.ultra === id ? null : lenses.ultra, main: lenses.main === id ? null : lenses.main }
    shared.devices = next
    setLenses(next)
    save('gavvy-lens', 'main')
    setLens('main')
  }

  // Two fingers on the preview = zoom, never scroll the page (React's touch handlers can't block scrolling)
  useEffect(() => {
    const el = viewRef.current
    // ...and while the focus box is up, a one-finger drag changes the exposure instead of scrolling
    const stop = (e) => { if (e.touches.length > 1 || (focusOn.current && !e.target.closest?.('button'))) e.preventDefault() }
    el.addEventListener('touchstart', stop, { passive: false })
    el.addEventListener('touchmove', stop, { passive: false })
    return () => { el.removeEventListener('touchstart', stop); el.removeEventListener('touchmove', stop) }
  }, [])

  // Coming back to the app: the camera was turned off while hidden, start it again
  useEffect(() => {
    const onVis = () => { if (!document.hidden) setWake((n) => n + 1) }
    const onWake = () => setWake((n) => n + 1) // Gavvy Cam was opened on top and has closed
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('gavvy-cam-wake', onWake)
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('gavvy-cam-wake', onWake) }
  }, [])

  // Apply zoom: hardware when possible, otherwise the preview is scaled and the photo cropped to match
  const digital = hw ? 1 : zoom
  useEffect(() => {
    if (!hw || state !== 'live') return
    cancelAnimationFrame(zoomRaf.current)
    zoomRaf.current = requestAnimationFrame(() => {
      const track = shared.stream?.getVideoTracks()[0]
      const z = Math.min(hw.max, Math.max(hw.min, zoom))
      track?.applyConstraints({ advanced: [{ zoom: z }] }).catch(() => {})
    })
  }, [zoom, hw, state])

  const flip = () => {
    const next = back ? 'user' : 'environment'
    save('gavvy-cam', next)
    setZoom(1)
    setFacing(next)
  }

  const pickLens = (l, z = 1) => {
    if (l !== lens) { save('gavvy-lens', l); setLens(l) }
    setZoom(z)
  }

  const toggleFlash = () => { const n = !flash; save('gavvy-flash', n ? 'on' : 'off'); setFlash(n) }

  const keepFocus = () => {
    clearTimeout(focusTimer.current)
    focusTimer.current = setTimeout(() => setFocus(null), 3000)
  }
  useEffect(() => () => clearTimeout(focusTimer.current), [])
  const focusAt = (x, y) => {
    setFocus({ x, y, k: Date.now() })
    keepFocus()
    // Ask the camera to focus there (Android Chrome; iPhone browsers don't offer this)
    const v = video.current
    const track = shared.stream?.getVideoTracks()[0]
    if (!track || !v?.videoWidth) return
    const side = Math.min(v.videoWidth, v.videoHeight) / digital
    const u = back ? x : 1 - x
    const pt = { x: ((v.videoWidth - side) / 2 + u * side) / v.videoWidth, y: ((v.videoHeight - side) / 2 + y * side) / v.videoHeight }
    const caps = track.getCapabilities?.() || {}
    const adv = { pointsOfInterest: [pt] }
    if (caps.focusMode?.includes?.('single-shot')) adv.focusMode = 'single-shot'
    track.applyConstraints({ advanced: [adv] }).catch(() => {})
  }

  const onTouchStart = (e) => {
    if (e.target.closest('button')) return
    if (e.touches.length === 1) {
      const t = e.touches[0]
      gesture.current = { x: t.clientX, y: t.clientY, ev, mode: null }
      return
    }
    gesture.current = null
    if (e.touches.length !== 2) return
    const [a, b] = e.touches
    pinch.current = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: zoom }
  }
  const onTouchMove = (e) => {
    const g = gesture.current
    if (g && e.touches.length === 1) {
      const t = e.touches[0]
      const dx = t.clientX - g.x, dy = t.clientY - g.y
      if (!g.mode && Math.hypot(dx, dy) > 8) g.mode = focus && Math.abs(dy) > Math.abs(dx) ? 'ev' : 'scroll'
      if (g.mode === 'ev') { setEv(Math.round(Math.min(2, Math.max(-2, g.ev - dy / 110)) * 10) / 10); keepFocus() }
      return
    }
    if (e.touches.length !== 2 || !pinch.current) return
    const [a, b] = e.touches
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
    const max = hw ? Math.min(hw.max, MAX_ZOOM) : MAX_ZOOM
    const min = back && hw && hw.min < 1 ? hw.min : 1
    let z = Math.min(max, Math.max(min, pinch.current.z * (d / pinch.current.d)))
    // Pinching in on the ultra wide moves over to the main camera
    if (useUltra && z > 1.15) { pickLens('main', 1); pinch.current = null; return }
    setZoom(Math.round(z * 10) / 10)
  }
  const onTouchEnd = (e) => {
    pinch.current = null
    const g = gesture.current
    gesture.current = null
    if (!g || g.mode || e.type === 'touchcancel' || state !== 'live') return
    const t = e.changedTouches[0]
    const r = viewRef.current.getBoundingClientRect()
    focusAt(Math.min(1, Math.max(0, (t.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (t.clientY - r.top) / r.height)))
  }

  const capture = (v) => {
    const vw = v.videoWidth, vh = v.videoHeight
    const side = Math.min(vw, vh) / digital
    const sx = (vw - side) / 2, sy = (vh - side) / 2
    const c = document.createElement('canvas')
    c.width = c.height = Math.round(Math.min(OUT, side))
    const ctx = c.getContext('2d')
    if (!back) { ctx.translate(c.width, 0); ctx.scale(-1, 1) } // keep the selfie as you saw it
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(v, sx, sy, side, side, 0, 0, c.width, c.height)
    if (ev) brighten(ctx, c.width, c.height, Math.pow(2, ev))
    return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92))
  }

  const shoot = async () => {
    const v = video.current
    if (!v?.videoWidth || busy) return
    setBusy(true)
    const track = shared.stream?.getVideoTracks()[0]
    let blob
    try {
      if (flash && back && torch) {
        await track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {})
        await wait(450) // let exposure settle with the light on
        await nextFrame(v)
        blob = await capture(v)
        track.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {})
      } else if (flash) {
        setFlashing(true)
        await wait(320) // the screen lights the face, then the camera adjusts
        await nextFrame(v)
        blob = await capture(v)
        setFlashing(false)
      } else {
        await nextFrame(v)
        blob = await capture(v)
      }
    } finally { setBusy(false); setFlashing(false) }
    if (blob) onShot(blob)
  }

  const showPills = back && state === 'live'
  const wideZoom = back && hw && hw.min <= 0.6
  const twoX = !useUltra && zoom >= 1.5
  const oneLabel = !useUltra && !twoX ? fmtZoom(zoom) : '1x'
  const twoLabel = twoX ? fmtZoom(zoom) : '2'

  return (
    <div className="cam">
      <div className="cam-view" ref={viewRef} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
        <video
          ref={video}
          playsInline
          muted
          autoPlay
          style={{ transform: `${back ? '' : 'scaleX(-1) '}scale(${digital})`, filter: ev ? `brightness(${Math.pow(2, ev)})` : undefined }}
        />
        {focus && (
          <span key={focus.k} className="rc-focus" style={{ left: `${focus.x * 100}%`, top: `${focus.y * 100}%` }} aria-hidden="true">
            <span className="rc-ev-track"><i style={{ bottom: `${((ev + 2) / 4) * 100}%` }}><Icon name="leak" /></i></span>
          </span>
        )}
        {ev !== 0 && state === 'live' && <button className="cam-ev" onClick={() => setEv(0)} aria-label="Reset exposure">{ev > 0 ? '+' : ''}{ev.toFixed(1)}</button>}
        <button className="cam-native" onClick={() => native.current.click()}><Icon name="camera" />Camera app</button>
        {state === 'live' && (
          <button className={`cam-flash-btn ${flash ? 'on' : ''}`} onClick={toggleFlash} aria-label={flash ? 'Flash on' : 'Flash off'} aria-pressed={flash}>
            <Icon name={flash ? 'bolt' : 'bolt-off'} />
          </button>
        )}
        {showPills && (
          <div className="cam-lenses" role="group" aria-label="Lens">
            {lenses.ultra && (!wideZoom || useUltra) && <button className={useUltra ? 'on' : ''} onClick={() => pickLens('ultra')}>{useUltra ? '0.5x' : '.5'}</button>}
            {wideZoom && !useUltra && <button className={zoom < 0.95 ? 'on' : ''} onClick={() => setZoom(hw.min)}>{zoom < 0.95 ? fmtZoom(zoom) : '.5'}</button>}
            <button className={!useUltra && !twoX && zoom >= 0.95 ? 'on' : ''} onClick={() => pickLens('main', 1)}>{!useUltra && !twoX && zoom >= 0.95 ? oneLabel : '1'}</button>
            <button className={twoX ? 'on' : ''} onClick={() => pickLens('main', 2)}>{twoLabel}</button>
          </div>
        )}
        {!back && state === 'live' && zoom > 1 && (
          <div className="cam-lenses"><button className="on" onClick={() => setZoom(1)}>{fmtZoom(zoom)}</button></div>
        )}
        {state !== 'live' && (
          <div className="cam-msg">
            {state === 'starting' && 'Opening camera…'}
            {state === 'error' && <>Camera isn't available here.<br />Pick a photo instead.</>}
            {state === 'denied' && <>Camera is blocked.<br /><span className="small">In Safari: tap <b>aA</b> → Website Settings → Camera → Allow.<br />Or pick a photo instead.</span></>}
          </div>
        )}
      </div>
      <div className="cam-bar">
        <button className="cam-side" onClick={() => gallery.current.click()} aria-label="Pick from photos"><Icon name="photo" /></button>
        <button className="cam-shutter" onClick={shoot} disabled={state !== 'live' || busy} aria-label={label}><span /></button>
        <button className="cam-side" onClick={flip} aria-label="Switch camera"><Icon name="flip" /></button>
      </div>
      {/* Opens the phone's own camera app (best quality, real flash and lenses) */}
      <input ref={native} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onShot(f); e.target.value = '' }} />
      <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onShot(f); e.target.value = '' }} />
      {flashing && createPortal(<div className="cam-flash" aria-hidden="true" />, document.body)}
    </div>
  )
}
