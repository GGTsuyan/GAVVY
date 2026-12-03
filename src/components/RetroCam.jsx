// Gavvy Cam: a retro camera with built-in looks (4S, digicam, film, flip phone…).
// Opened from the camera button in the top bar.
// - live preview through the chosen look; swipe the preview or tap a card to change it, hold a card to see the original
// - 1:1 / 4:3 / 16:9, pinch or tap 1x/2x to zoom
// - tap to focus, then drag up/down to change the exposure
// - flash, self-timer, light leak, date stamp (all optional)
// - every shot goes to the gallery (bottom left), where it can be edited, downloaded or saved to Memories.
//   The gallery lives on this phone; nothing is uploaded unless you save to Memories.
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, useBackClose, useToast } from './ui'
import { getStream, stopShared } from './Camera'
import { PRESETS, RATIOS, presetById, ratioById, createRenderer, cropOf, makeLeak, stampText, defaultEdits, renderThumb, blobToCanvas, photoDate, toBlob, listShots, putShot } from '../lib/retro'

const CamGallery = lazy(() => import('./CamGallery'))

const load = (k, d) => { try { return localStorage.getItem(k) ?? d } catch { return d } }
const save = (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const nextFrame = (v) => new Promise((r) => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => r()) : requestAnimationFrame(() => r())))
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const TIMERS = [0, 3, 10]
const SRC_MAX = 2560
const MAX_ZOOM = 5
const fmtZoom = (z) => `${Math.round(z * 10) / 10}`.replace(/\.0$/, '') + 'x'
const fmtEv = (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`

// A little buzz: Android vibrates; iPhone (Safari 18+) gives a tick from a hidden switch
function haptic() {
  try { navigator.vibrate?.(20) } catch { /* ignore */ }
  try {
    const l = document.createElement('label')
    const i = document.createElement('input')
    i.type = 'checkbox'
    i.setAttribute('switch', '')
    l.appendChild(i)
    l.style.display = 'none'
    document.body.appendChild(l)
    l.click()
    l.remove()
  } catch { /* ignore */ }
}

// The whole video frame as you see it (selfies mirrored, digital zoom applied)
function grab(v, mirror, zoom) {
  const vw = v.videoWidth, vh = v.videoHeight
  const sw = vw / zoom, sh = vh / zoom
  const k = Math.min(1, SRC_MAX / Math.max(sw, sh))
  const c = document.createElement('canvas')
  c.width = Math.round(sw * k)
  c.height = Math.round(sh * k)
  const ctx = c.getContext('2d')
  if (mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1) }
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, c.width, c.height)
  return c
}

// A new gallery photo from a source canvas
async function makeShot(source, edits, date) {
  const src = await toBlob(source, 0.92)
  return { id: crypto.randomUUID(), at: Date.now(), date: date.getTime(), src, edits, thumb: renderThumb(source, edits, date) }
}

export default function RetroCam({ onClose, onHome = onClose }) {
  useBackClose(onClose)
  const toast = useToast()
  const video = useRef(null)
  const view = useRef(null)
  const picker = useRef(null)
  const reel = useRef(null)
  const renderer = useRef(null)
  const hold = useRef(0)
  const gesture = useRef(null)
  const pointers = useRef(new Map())
  const pinch = useRef(null)
  const countRef = useRef(null)
  const focusTimer = useRef(0)
  const zoomRaf = useRef(0)

  const [facing, setFacing] = useState(() => load('gavvy-retro-facing', 'environment'))
  const [presetId, setPresetId] = useState(() => presetById(load('gavvy-retro-preset', '4s')).id)
  const [ratio, setRatio] = useState(() => ratioById(load('gavvy-retro-ratio', '1:1')).id)
  const [flash, setFlash] = useState(() => load('gavvy-retro-flash', 'off') === 'on')
  const [leakOn, setLeakOn] = useState(() => load('gavvy-retro-leak', 'off') === 'on')
  const [stamp, setStamp] = useState(() => load('gavvy-retro-stamp2', 'off') === 'on')
  const [timer, setTimer] = useState(() => Number(load('gavvy-retro-timer', '0')) || 0)
  const [ev, setEv] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [hw, setHw] = useState(null) // hardware zoom range { min, max } or null
  const [focus, setFocus] = useState(null) // { x, y, k } in 0..1 of the preview
  const [state, setState] = useState('starting') // starting | live | error | denied
  const [torch, setTorch] = useState(false)
  const [shots, setShots] = useState([])
  const [gallery, setGallery] = useState(null) // null | { edit?: id }
  const [raw, setRaw] = useState(false)
  const [count, setCount] = useState(0)
  const [snap, setSnap] = useState(0)
  const [flashing, setFlashing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [thumbs, setThumbs] = useState({})
  const [label, setLabel] = useState(0)
  const [wake, setWake] = useState(0)
  const [previewLeak, setPreviewLeak] = useState(() => makeLeak())

  const preset = presetById(presetId)
  const ar = ratioById(ratio).ar
  const front = facing === 'user'
  const digital = hw ? 1 : zoom
  const live = state === 'live' && !gallery

  // what the drawing loop reads every frame
  const cur = useRef({})
  cur.current = { edits: { preset: presetId, ratio, ev, leak: leakOn ? previewLeak : null }, front, raw, digital }

  useEffect(() => { listShots().then(setShots).catch(() => {}) }, [])

  // ---- camera ----
  useEffect(() => {
    let alive = true
    setState((s) => (s === 'live' ? s : 'starting'))
    ;(async () => {
      try {
        const s = await getStream(facing, null, facing)
        if (!alive) return
        const v = video.current
        if (v.srcObject !== s) v.srcObject = s
        await v.play().catch(() => {})
        const track = s.getVideoTracks()[0]
        const caps = track?.getCapabilities?.() || {}
        setHw(caps.zoom && caps.zoom.max > caps.zoom.min ? { min: caps.zoom.min, max: caps.zoom.max } : null)
        setTorch(!!caps.torch)
        setState('live')
        track?.addEventListener('ended', () => alive && setWake((n) => n + 1), { once: true })
      } catch (e) {
        if (alive) setState(e?.name === 'NotAllowedError' ? 'denied' : 'error')
      }
    })()
    return () => { alive = false }
  }, [facing, wake])

  useEffect(() => {
    const onVis = () => { if (!document.hidden) setWake((n) => n + 1) }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      clearInterval(countRef.current)
      clearTimeout(focusTimer.current)
      stopShared()
      window.dispatchEvent(new Event('gavvy-cam-wake')) // the Locket camera picks its stream back up
    }
  }, [])

  // hardware zoom when the camera has it; otherwise the preview and photo are cropped to match
  useEffect(() => {
    if (!hw || state !== 'live') return
    cancelAnimationFrame(zoomRaf.current)
    zoomRaf.current = requestAnimationFrame(() => {
      const track = video.current?.srcObject?.getVideoTracks?.()[0]
      track?.applyConstraints({ advanced: [{ zoom: clamp(zoom, hw.min, hw.max) }] }).catch(() => {})
    })
  }, [zoom, hw, state])

  // ---- drawing ----
  const longFor = (p) => {
    const box = view.current?.getBoundingClientRect()
    const css = box ? Math.max(box.width, box.height) : 400
    return Math.min(p.out, Math.round(css * Math.min(2, window.devicePixelRatio || 1)), 1280)
  }

  useEffect(() => {
    renderer.current = createRenderer(view.current.querySelector('canvas'))
    if (!renderer.current) setState('error')
  }, [])

  useEffect(() => {
    if (!live || !renderer.current) return
    let id = 0
    const loop = () => {
      const v = video.current, c = cur.current
      if (v?.readyState >= 2) renderer.current.draw(v, c.edits, { long: longFor(presetById(c.edits.preset)), mirror: c.front, zoom: c.digital, raw: c.raw, animate: true })
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [live])

  // little previews on the cards, made from one frame
  useEffect(() => {
    if (state !== 'live') return
    const t = setTimeout(() => {
      const v = video.current
      if (!v?.videoWidth) return
      const tr = createRenderer(document.createElement('canvas'), true)
      if (!tr) return
      const src = grab(v, front, 1)
      const out = {}
      PRESETS.forEach((p, i) => { tr.draw(src, { preset: p.id, ratio: '1:1', seed: 0.5 }, { long: 144, upload: i === 0 }); out[p.id] = tr.canvas.toDataURL('image/jpeg', 0.75) })
      tr.gl.getExtension('WEBGL_lose_context')?.loseContext()
      setThumbs(out)
    }, 700)
    return () => clearTimeout(t)
  }, [state, facing]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- looks ----
  const pick = (id) => {
    setPresetId(id)
    save('gavvy-retro-preset', id)
    setLabel((n) => n + 1)
    reel.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }
  useEffect(() => { reel.current?.querySelector(`[data-id="${presetId}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const step = (d) => {
    const i = PRESETS.findIndex((p) => p.id === presetId)
    pick(PRESETS[(i + d + PRESETS.length) % PRESETS.length].id)
  }
  const holdStart = () => { clearTimeout(hold.current); hold.current = setTimeout(() => setRaw(true), 220) }
  const holdEnd = () => { clearTimeout(hold.current); setRaw(false) }

  // ---- focus & exposure ----
  const keepFocus = () => {
    clearTimeout(focusTimer.current)
    focusTimer.current = setTimeout(() => setFocus(null), 3000)
  }
  const focusAt = (x, y) => {
    setFocus({ x, y, k: Date.now() })
    keepFocus()
    // Ask the camera to focus there (Android Chrome; iPhone browsers don't offer this)
    const v = video.current
    const track = v?.srcObject?.getVideoTracks?.()[0]
    if (!track || !v.videoWidth) return
    const c = cropOf(v.videoWidth, v.videoHeight, ar, digital)
    const u = front ? 1 - x : x
    const pt = { x: (c.x + u * c.w) / v.videoWidth, y: (c.y + y * c.h) / v.videoHeight }
    const caps = track.getCapabilities?.() || {}
    const adv = { pointsOfInterest: [pt] }
    if (caps.focusMode?.includes?.('single-shot')) adv.focusMode = 'single-shot'
    if (caps.exposureMode?.includes?.('continuous')) adv.exposureMode = 'continuous'
    track.applyConstraints({ advanced: [adv] }).catch(() => {})
  }

  // ---- touches on the preview: tap = focus, drag up/down = exposure, swipe = next look, pinch = zoom ----
  const zoomRange = () => {
    const max = hw ? Math.min(hw.max, MAX_ZOOM) : MAX_ZOOM
    const min = hw && hw.min < 1 ? hw.min : 1
    return [min, max]
  }
  const onPointerDown = (e) => {
    if (e.target.closest('button') || state !== 'live') return
    view.current.setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom }
      gesture.current = null
    } else if (pointers.current.size === 1) {
      gesture.current = { x: e.clientX, y: e.clientY, ev, mode: null }
    }
  }
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const [min, max] = zoomRange()
      setZoom(Math.round(clamp(pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d), min, max) * 10) / 10)
      return
    }
    const g = gesture.current
    if (!g) return
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    if (!g.mode) {
      if (focus && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) g.mode = 'ev'
      else if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) g.mode = 'swipe'
    }
    if (g.mode === 'ev') { setEv(Math.round(clamp(g.ev - dy / 110, -2, 2) * 10) / 10); keepFocus() }
  }
  const onPointerUp = (e) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.delete(e.pointerId)
    if (pinch.current) { if (!pointers.current.size) pinch.current = null; return }
    const g = gesture.current
    gesture.current = null
    if (!g || e.type === 'pointercancel') return
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    if (!g.mode && Math.hypot(dx, dy) < 10) {
      const r = view.current.getBoundingClientRect()
      focusAt(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1))
    } else if (g.mode === 'swipe' && Math.abs(dx) > 40) step(dx < 0 ? 1 : -1)
  }

  // ---- toggles ----
  const toggle = (setter, key, value) => { setter(value); save(key, value === true ? 'on' : value === false ? 'off' : String(value)) }
  const flip = () => { const n = front ? 'environment' : 'user'; save('gavvy-retro-facing', n); setZoom(1); setFocus(null); setFacing(n) }
  const nextRatio = () => {
    const i = RATIOS.findIndex((r) => r.id === ratio)
    toggle(setRatio, 'gavvy-retro-ratio', RATIOS[(i + 1) % RATIOS.length].id)
    setFocus(null)
  }

  // ---- shooting ----
  async function take() {
    const v = video.current
    if (!v?.videoWidth) return
    setBusy(true)
    haptic()
    const track = v.srcObject?.getVideoTracks?.()[0]
    let source
    try {
      if (flash && !front && torch) {
        await track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {})
        await wait(450)
        await nextFrame(v)
        source = grab(v, front, digital)
        track.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {})
      } else if (flash) {
        setFlashing(true)
        await wait(320)
        await nextFrame(v)
        source = grab(v, front, digital)
        setFlashing(false)
      } else {
        source = grab(v, front, digital)
      }
      setSnap((n) => n + 1)
      const edits = defaultEdits({ preset: presetId, ratio, ev, leak: leakOn ? previewLeak : null, stamp })
      setPreviewLeak(makeLeak()) // the next one gets a different leak
      const shot = await makeShot(source, edits, new Date())
      setShots((l) => [shot, ...l])
      await putShot(shot).catch(() => toast("Couldn't keep it in the gallery (storage full?)", 'err'))
    } catch (e) {
      toast(`Couldn't take the photo: ${e?.message || e}`, 'err')
    } finally { setFlashing(false); setBusy(false) }
  }

  const shutter = () => {
    if (count) { clearInterval(countRef.current); setCount(0); return }
    if (!timer) return take()
    let n = timer
    setCount(n)
    countRef.current = setInterval(() => {
      n -= 1
      if (n > 0) { setCount(n); return }
      clearInterval(countRef.current)
      setCount(0)
      take()
    }, 1000)
  }

  // a photo from the library: into the gallery, straight to editing
  const onPick = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const [source, date] = await Promise.all([blobToCanvas(f, SRC_MAX), photoDate(f)])
      const shot = await makeShot(source, defaultEdits({ preset: presetId, ratio, stamp }), date)
      setShots((l) => [shot, ...l])
      await putShot(shot).catch(() => {})
      setGallery({ edit: shot.id })
    } catch { toast("Couldn't open that photo", 'err') }
  }

  const showStamp = stamp && !raw
  const pills = state === 'live'
  const wideZoom = hw && hw.min <= 0.6
  const twoX = zoom >= 1.5
  const latest = shots[0]

  return (
    <div className="rc" data-no-pull>
      <div className="rc-top">
        <button type="button" className="icon-btn" onClick={onHome} aria-label="Home"><Icon name="home" /></button>
        <div className="rc-brand">Gavvy Cam</div>
        <button type="button" className="icon-btn" onClick={() => picker.current.click()} aria-label="Filter a photo from your library"><Icon name="upload" /></button>
      </div>

      <div className="rc-stage">
        <div
          className="rc-view"
          ref={view}
          style={{ '--ar': ar }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <video ref={video} playsInline muted autoPlay aria-hidden="true" />
          <canvas aria-label={`Preview, ${preset.name}`} />
          {showStamp && <span className="rc-stamp">{stampText(new Date())}</span>}
          {snap > 0 && <i key={`s${snap}`} className="rc-snap" aria-hidden="true" />}
          {label > 0 && <span key={`l${label}`} className="rc-name">{preset.name}</span>}
          {count > 0 && <span key={`c${count}`} className="rc-count">{count}</span>}
          {raw && <span className="rc-raw">Original</span>}
          {focus && (
            <span key={focus.k} className="rc-focus" style={{ left: `${focus.x * 100}%`, top: `${focus.y * 100}%` }} aria-hidden="true">
              <span className="rc-ev-track"><i style={{ bottom: `${((ev + 2) / 4) * 100}%` }}><Icon name="leak" /></i></span>
            </span>
          )}
          {state !== 'live' && (
            <div className="cam-msg">
              {state === 'starting' && 'Opening camera…'}
              {state === 'error' && <>Camera isn't available here.<br />Pick a photo to filter instead.</>}
              {state === 'denied' && <>Camera is blocked.<br /><span className="small">In Safari: tap <b>aA</b> → Website Settings → Camera → Allow.<br />Or pick a photo to filter.</span></>}
            </div>
          )}
          {state === 'live' && (
            <>
              <div className="rc-tools left">
                <button type="button" className={`rc-tool ${flash ? 'on' : ''}`} onClick={() => toggle(setFlash, 'gavvy-retro-flash', !flash)} aria-label={flash ? 'Flash on' : 'Flash off'} aria-pressed={flash}><Icon name={flash ? 'bolt' : 'bolt-off'} /></button>
                <button type="button" className={`rc-tool ${timer ? 'on' : ''}`} onClick={() => toggle(setTimer, 'gavvy-retro-timer', TIMERS[(TIMERS.indexOf(timer) + 1) % TIMERS.length])} aria-label={timer ? `Self-timer ${timer} seconds` : 'Self-timer off'}>
                  <Icon name="timer" />{timer > 0 && <b>{timer}</b>}
                </button>
                <button type="button" className="rc-tool txt" onClick={nextRatio} aria-label={`Shape ${ratio}`}>{ratio}</button>
                {ev !== 0 && <button type="button" className="rc-tool txt on" onClick={() => setEv(0)} aria-label="Reset exposure">{fmtEv(ev)}</button>}
              </div>
              <div className="rc-tools right">
                <button type="button" className={`rc-tool ${leakOn ? 'on' : ''}`} onClick={() => toggle(setLeakOn, 'gavvy-retro-leak', !leakOn)} aria-label={leakOn ? 'Light leak on' : 'Light leak off'} aria-pressed={leakOn}><Icon name="leak" /></button>
                <button type="button" className={`rc-tool ${stamp ? 'on' : ''}`} onClick={() => toggle(setStamp, 'gavvy-retro-stamp2', !stamp)} aria-label={stamp ? 'Date stamp on' : 'Date stamp off'} aria-pressed={stamp}><Icon name="cal" /></button>
              </div>
            </>
          )}
          {pills && (
            <div className="cam-lenses rc-zoom" role="group" aria-label="Zoom">
              {wideZoom && <button type="button" className={zoom < 0.95 ? 'on' : ''} onClick={() => setZoom(hw.min)}>{zoom < 0.95 ? fmtZoom(zoom) : '.5'}</button>}
              <button type="button" className={zoom >= 0.95 && !twoX ? 'on' : ''} onClick={() => setZoom(1)}>{zoom >= 0.95 && !twoX ? fmtZoom(zoom) : '1'}</button>
              <button type="button" className={twoX ? 'on' : ''} onClick={() => setZoom(2)}>{twoX ? fmtZoom(zoom) : '2'}</button>
            </div>
          )}
        </div>
      </div>

      <div className="rc-reel" ref={reel} role="listbox" aria-label="Looks">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            data-id={p.id}
            role="option"
            aria-selected={p.id === presetId}
            className={`rc-card ${p.id === presetId ? 'on' : ''}`}
            onClick={() => pick(p.id)}
            onPointerDown={holdStart}
            onPointerUp={holdEnd}
            onPointerLeave={holdEnd}
            onPointerCancel={holdEnd}
            onContextMenu={(e) => e.preventDefault()}
          >
            <span className="rc-card-img">{thumbs[p.id] && <img src={thumbs[p.id]} alt="" draggable="false" />}</span>
            <span className="rc-card-name">{p.name}</span>
          </button>
        ))}
      </div>

      <div className="rc-bar">
        <button type="button" className="rc-last" onClick={() => setGallery({})} aria-label={`Gallery, ${shots.length} photos`}>
          {latest ? <img key={latest.id} src={latest.thumb} alt="" /> : <Icon name="photo" />}
        </button>
        <button type="button" className={`cam-shutter ${count ? 'counting' : ''}`} onClick={shutter} disabled={state !== 'live' || busy} aria-label={count ? 'Cancel timer' : 'Take photo'}><span /></button>
        <button type="button" className="cam-side" onClick={flip} disabled={state === 'starting'} aria-label="Switch camera"><Icon name="flip" /></button>
      </div>

      <input ref={picker} type="file" accept="image/*" hidden onChange={onPick} />
      {flashing && createPortal(<div className="cam-flash" aria-hidden="true" />, document.body)}
      {gallery && (
        <Suspense fallback={null}>
          <CamGallery shots={shots} setShots={setShots} startEdit={gallery.edit} onClose={() => setGallery(null)} onHome={onHome} />
        </Suspense>
      )}
    </div>
  )
}
