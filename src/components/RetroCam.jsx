// Gavvy Cam: a retro camera with built-in looks (4S, digicam, film, flip phone…).
// Opened from the camera button in the top bar.
// - live preview through the chosen look; tap the device (bottom right) to pick one, or swipe the preview
// - hold the picture to see the original; ✦ (bottom left of the picture) picks an effect
// - 1:1 / 4:3 / 16:9, pinch or tap 0.5x/1x/2x to zoom
// - tap to focus, then drag up/down to change the exposure
// - flash, self-timer, light leak, date stamp (all optional)
// - every shot goes to the shared gallery (bottom left), where it can be edited, downloaded or saved to Memories.
//   Both of you see every photo; the gallery can show everyone's or just one person's.
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, Photo, useBackClose, useToast } from './ui'
import { useStore } from '../lib/store'
import { moveLocalShots, uploadShot, useShots } from '../lib/camshots'
import { backLenses, getStream, stopShared } from './Camera'
import { applyCameraControls, useCameraExposure } from '../lib/cameraExposure'
import { useCameraZoom } from '../lib/cameraZoom'
import { LookDefs, LookIcon } from './LookIcons'
import { FxCards, FxEdit } from './Effects'
import { CAMERA_RENDER_VERSION, NO_FILTER_ID, PRESETS, CATS, RATIOS, withFx, presetById, ratioById, createRenderer, cropOf, makeLeak, stampText, defaultEdits, blobToCanvas, photoDate } from '../lib/retro'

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

export default function RetroCam({ onClose, onHome = onClose }) {
  useBackClose(onClose)
  const toast = useToast()
  const video = useRef(null)
  const view = useRef(null)
  const picker = useRef(null)
  const renderer = useRef(null)
  const gesture = useRef(null)
  const pointers = useRef(new Map())
  const pinch = useRef(null)
  const countRef = useRef(null)
  const focusTimer = useRef(0)

  const [facing, setFacing] = useState(() => load('gavvy-retro-facing', 'environment'))
  const [presetId, setPresetId] = useState(() => presetById(load('gavvy-retro-preset', '4s')).id)
  const [ratio, setRatio] = useState(() => ratioById(load('gavvy-retro-ratio', '1:1')).id)
  const [flash, setFlash] = useState(() => load('gavvy-retro-flash', 'off') === 'on')
  const [fx, setFxState] = useState(() => {
    try { const v = localStorage.getItem('gavvy-retro-fx'); if (v) return JSON.parse(v) } catch { /* ignore */ }
    return load('gavvy-retro-leak', 'off') === 'on' ? { id: 'leak' } : null // the old Light leak switch
  })
  const setFx = (v) => { setFxState(v); save('gavvy-retro-fx', JSON.stringify(v)) }
  const [fxOpen, setFxOpen] = useState(false) // the ✦ effect panel
  const [fxEdit, setFxEdit] = useState(null) // { was } while editing the chosen effect
  const holdTimer = useRef(0)
  const [stamp, setStamp] = useState(() => load('gavvy-retro-stamp2', 'off') === 'on')
  const [timer, setTimer] = useState(() => Number(load('gavvy-retro-timer', '0')) || 0)
  const [ev, setEv] = useState(0)
  const [exposureTrack, setExposureTrack] = useState(null)
  const { digitalEV, exposureLabel, exposureForCapture } = useCameraExposure(exposureTrack, ev)
  const [zoom, setZoom] = useState(1)
  const [ultraDevice, setUltraDevice] = useState(undefined)
  const [preferSeparateWide, setPreferSeparateWide] = useState(false)
  const [ultra, setUltra] = useState(false)
  const { digital, wideMinimum, wideFailed, cropForCapture } = useCameraZoom(ultra ? null : exposureTrack, zoom)
  const [focus, setFocus] = useState(null) // { x, y, k } in 0..1 of the preview
  const [state, setState] = useState('starting') // starting | live | error | denied
  const [torch, setTorch] = useState(false)
  const shots = useShots()
  const { add } = useStore()
  const [gallery, setGallery] = useState(null) // null | { edit?: id }
  const [raw, setRaw] = useState(false)
  const [count, setCount] = useState(0)
  const [snap, setSnap] = useState(0)
  const [flashing, setFlashing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [drawer, setDrawer] = useState(false) // the look picker
  const [tab, setTab] = useState('all')
  const [menu, setMenu] = useState(false) // ⋯ more
  const [evOpen, setEvOpen] = useState(false)
  const [label, setLabel] = useState(0)
  const [wake, setWake] = useState(0)
  const [previewLeak, setPreviewLeak] = useState(() => makeLeak())
  const seed = useRef(previewLeak.seed)

  const preset = presetById(presetId)
  const ar = ratioById(ratio).ar
  const front = facing === 'user'
  const deviceId = !front && ultra ? ultraDevice : null
  const nativeWide = front || ultra || preferSeparateWide ? null : wideMinimum
  const live = state === 'live' && !gallery

  // what the drawing loop reads every frame
  const cur = useRef({})
  cur.current = { edits: { renderVersion: CAMERA_RENDER_VERSION, preset: presetId, ratio, ev: digitalEV, seed: seed.current, fx, leak: fx?.id === 'leak' ? previewLeak : null }, front, raw, digital }

  // photos from before the gallery was shared: move them in
  useEffect(() => { moveLocalShots(add).then((n) => { if (n) toast(`Moved ${n} photo${n === 1 ? '' : 's'} into the shared gallery`) }) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- camera ----
  useEffect(() => {
    let alive = true
    setState('starting')
    ;(async () => {
      try {
        const s = await getStream(deviceId || facing, deviceId, facing)
        if (!alive) return
        const track = s.getVideoTracks()[0]
        const settings = track?.getSettings?.()
        if (deviceId && (settings?.facingMode === 'user' || /front/i.test(track?.label || '') ||
          (settings?.deviceId && settings.deviceId !== deviceId))) throw new Error('Ultra-wide camera unavailable')
        const v = video.current
        if (v.srcObject !== s) v.srcObject = s
        await v.play().catch(() => {})
        if (!alive) return
        setExposureTrack(track)
        const caps = track?.getCapabilities?.() || {}
        setTorch(!!caps.torch)
        setState('live')
        track?.addEventListener('ended', () => alive && setWake((n) => n + 1), { once: true })
        if (!front && ultraDevice === undefined) {
          const lenses = await backLenses()
          if (alive) setUltraDevice(lenses.ultra)
        }
      } catch (e) {
        if (!alive) return
        if (deviceId) {
          setUltraDevice(null)
          setUltra(false)
          setZoom(1)
          setPreferSeparateWide(true)
          toast('Could not open the ultra-wide camera', 'err')
        } else {
          setState(e?.name === 'NotAllowedError' ? 'denied' : 'error')
        }
      }
    })()
    return () => { alive = false }
  }, [facing, deviceId, wake]) // eslint-disable-line react-hooks/exhaustive-deps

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

  useEffect(() => {
    if (front || zoom >= 1 || !wideFailed || ultraDevice === undefined) return
    setPreferSeparateWide(true)
    if (ultraDevice) setUltra(true)
    setZoom(1)
  }, [front, wideFailed, zoom, ultraDevice])

  const pickWide = () => {
    if (ultra) { setZoom(1); return }
    if (nativeWide !== null) { setZoom(nativeWide); return }
    if (ultraDevice) { setZoom(1); setUltra(true); setFocus(null) }
  }
  const pickMain = (value) => {
    setUltra(false)
    setZoom(value)
  }

  // ---- drawing ----
  useEffect(() => {
    renderer.current = createRenderer(view.current.querySelector('canvas'))
    if (!renderer.current) setState('error')
  }, [])

  useEffect(() => {
    const v = video.current
    const preview = view.current
    if (!live || !v || !preview || !renderer.current) return
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1)
    let side = 0
    const measure = () => {
      const { width, height } = preview.getBoundingClientRect()
      side = Math.min(1280, Math.round(Math.max(width, height) * pixelRatio))
    }
    const resize = new ResizeObserver(measure)
    resize.observe(preview)
    measure()
    const supportsVideoFrame = typeof v.requestVideoFrameCallback === 'function'
    const schedule = (callback) => supportsVideoFrame ? v.requestVideoFrameCallback(callback) : requestAnimationFrame(callback)
    let id = schedule(function drawFrame() {
      const c = cur.current
      if (v.readyState >= 2) {
        const long = Math.min(side || 512, presetById(c.edits.preset).out)
        renderer.current.draw(v, c.edits, { long, mirror: c.front, zoom: c.digital, raw: c.raw })
      }
      id = schedule(drawFrame)
    })
    return () => {
      resize.disconnect()
      if (supportsVideoFrame) v.cancelVideoFrameCallback(id)
      else cancelAnimationFrame(id)
    }
  }, [live])

  // ---- looks ----
  const pick = (id) => {
    setPresetId(id)
    save('gavvy-retro-preset', id)
    setLabel((n) => n + 1)
    setDrawer(false)
  }
  const openDrawer = () => {
    if (drawer) { setDrawer(false); return }
    setTab(preset.cat || 'all')
    setMenu(false)
    setEvOpen(false)
    closeFx(true)
    setDrawer(true)
  }
  const step = (d) => {
    const i = PRESETS.findIndex((p) => p.id === presetId)
    pick(PRESETS[(i + d + PRESETS.length) % PRESETS.length].id)
  }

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
    applyCameraControls(track, adv).catch(() => {})
  }

  // ---- touches on the preview: tap = focus, drag up/down = exposure, swipe = next look, pinch = zoom ----
  const onPointerDown = (e) => {
    if (e.target.closest('button, .rc-drawer, .rc-evbar')) return
    if (drawer || menu || fxOpen) { setDrawer(false); setMenu(false); closeFx(true); return } // a tap on the picture closes the picker
    if (state !== 'live') return
    view.current.setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom }
      gesture.current = null
    } else if (pointers.current.size === 1) {
      const g = gesture.current = { x: e.clientX, y: e.clientY, ev, mode: null }
      // hold still on the picture = see the original
      clearTimeout(holdTimer.current)
      holdTimer.current = setTimeout(() => { if (gesture.current === g && !g.mode) { g.held = true; setRaw(true) } }, 350)
    }
    if (pointers.current.size !== 1) clearTimeout(holdTimer.current)
  }
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      const z = pinch.current.z * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d)
      if (ultra && z > 1.15) { pinch.current = null; pickMain(1); return }
      setZoom(Math.round(clamp(z, nativeWide ?? 1, MAX_ZOOM) * 10) / 10)
      return
    }
    const g = gesture.current
    if (!g) return
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    if (!g.mode) {
      if (focus && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) g.mode = 'ev'
      else if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) g.mode = 'swipe'
    }
    if (g.mode) clearTimeout(holdTimer.current)
    if (g.mode === 'ev') { setEv(Math.round(clamp(g.ev - dy / 110, -2, 2) * 10) / 10); keepFocus() }
  }
  const onPointerUp = (e) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.delete(e.pointerId)
    if (pinch.current) { if (!pointers.current.size) pinch.current = null; return }
    const g = gesture.current
    gesture.current = null
    clearTimeout(holdTimer.current)
    if (g?.held) { setRaw(false); return }
    if (!g || e.type === 'pointercancel') return
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    if (!g.mode && Math.hypot(dx, dy) < 10) {
      const r = view.current.getBoundingClientRect()
      focusAt(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1))
    } else if (g.mode === 'swipe' && Math.abs(dx) > 40) step(dx < 0 ? 1 : -1)
  }

  // ---- effects ----
  const openFx = () => {
    if (fxOpen) { closeFx(true); return }
    setDrawer(false); setMenu(false); setEvOpen(false); setFxOpen(true)
  }
  // keep = true: whatever is being edited stays (✓ or tapping away)
  const closeFx = (keep) => {
    if (fxEdit && !keep) setFx(fxEdit.was)
    setFxEdit(null)
    setFxOpen(false)
  }
  const pickFx = (v) => { setFx(v); if (v?.id === 'leak') setPreviewLeak(makeLeak()) }

  // ---- toggles ----
  const toggle = (setter, key, value) => { setter(value); save(key, value === true ? 'on' : value === false ? 'off' : String(value)) }
  const flip = () => { const n = front ? 'environment' : 'user'; save('gavvy-retro-facing', n); pickMain(1); setFocus(null); setFacing(n) }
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
      const adjustment = await exposureForCapture()
      if (flash && !front && torch) {
        await applyCameraControls(track, { torch: true }).catch(() => {})
        await wait(450)
        await nextFrame(v)
        source = grab(v, front, cropForCapture())
        applyCameraControls(track, { torch: false }).catch(() => {})
      } else if (flash) {
        setFlashing(true)
        await wait(320)
        await nextFrame(v)
        source = grab(v, front, cropForCapture())
        setFlashing(false)
      } else {
        await nextFrame(v)
        source = grab(v, front, cropForCapture())
      }
      setSnap((n) => n + 1)
      const edits = withFx(defaultEdits({ preset: presetId, ratio, ev: adjustment, stamp, seed: seed.current, leak: previewLeak }), fx)
      seed.current = Math.random()
      setPreviewLeak(makeLeak()) // the next one gets a different leak
      await add('cam', await uploadShot(source, edits, new Date()))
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
      const row = await add('cam', await uploadShot(source, defaultEdits({ preset: presetId, ratio, stamp }), date))
      setGallery({ edit: row.id })
    } catch { toast("Couldn't open that photo", 'err') }
  }

  const showStamp = stamp && !raw
  const pills = state === 'live'
  const wideZoom = !front && (nativeWide !== null || ultraDevice)
  const wideActive = ultra || zoom < 0.95
  const twoX = !ultra && zoom >= 1.5
  const latest = shots[0]

  const looks = PRESETS.filter((p) => p.id === NO_FILTER_ID || tab === 'all' || p.cat === tab)

  return (
    <div className="rc" data-no-pull>
      <LookDefs />
      <div className="rc-top rc-head">
        <button type="button" className="rc-home" onClick={onHome} aria-label="Home"><Icon name="home" /></button>
        <div className="rc-pill">
          <button type="button" className={flash ? 'on' : ''} onClick={() => toggle(setFlash, 'gavvy-retro-flash', !flash)} aria-label={flash ? 'Flash on' : 'Flash off'} aria-pressed={flash}><Icon name={flash ? 'bolt' : 'bolt-off'} /></button>
          <button type="button" className={timer ? 'on' : ''} onClick={() => toggle(setTimer, 'gavvy-retro-timer', TIMERS[(TIMERS.indexOf(timer) + 1) % TIMERS.length])} aria-label={timer ? `Self-timer ${timer} seconds` : 'Self-timer off'}>
            <Icon name="timer" />{timer > 0 && <b>{timer}</b>}
          </button>
          <button type="button" className="txt" onClick={nextRatio} aria-label={`Shape ${ratio}`}><span>{ratio}</span></button>
          <button type="button" className={menu || stamp ? 'on-dot' : ''} onClick={() => { setMenu((m) => !m); setDrawer(false); closeFx(true) }} aria-label="More" aria-expanded={menu}><Icon name="more" /></button>
        </div>
        {menu && (
          <div className="rc-menu" role="menu">
            <button type="button" role="menuitemcheckbox" aria-checked={stamp} onClick={() => toggle(setStamp, 'gavvy-retro-stamp2', !stamp)}><Icon name="cal" />Date stamp<i className={stamp ? 'on' : ''} /></button>
          </div>
        )}
      </div>

      <div className="rc-stage">
        <div className="rc-screen">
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
          {ev !== 0 && !drawer && <button type="button" className="rc-evreset" onClick={() => setEv(0)} aria-label={`Reset ${exposureLabel.toLowerCase()}`}>☀ {fmtEv(ev)}</button>}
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
          {pills && !drawer && !fxOpen && (
            <>
              {evOpen && (
                <label className="rc-evbar">
                  <span>☀ {fmtEv(ev)}</span>
                  <input type="range" min="-2" max="2" step="0.1" value={ev} onChange={(e) => setEv(Number(e.target.value))} aria-label={exposureLabel} />
                </label>
              )}
              <div className="rc-ovl">
                <button type="button" className={`rc-round ${fx ? 'on' : ''}`} onClick={openFx} aria-label="Effects" aria-expanded={fxOpen}><Icon name="spark" /></button>
                <div className="cam-lenses rc-zoom" role="group" aria-label="Zoom">
                  {wideZoom && <button type="button" className={wideActive ? 'on' : ''} onClick={pickWide}>{ultra ? '0.5x' : wideActive ? fmtZoom(zoom) : '.5'}</button>}
                  <button type="button" className={!wideActive && !twoX ? 'on' : ''} onClick={() => pickMain(1)}>{!wideActive && !twoX ? fmtZoom(zoom) : '1'}</button>
                  <button type="button" className={twoX ? 'on' : ''} onClick={() => pickMain(2)}>{twoX ? fmtZoom(zoom) : '2'}</button>
                </div>
                <button type="button" className={`rc-round ${evOpen || ev !== 0 ? 'on' : ''}`} onClick={() => setEvOpen((o) => !o)} aria-label={exposureLabel} aria-expanded={evOpen}><Icon name="leak" /></button>
              </div>
            </>
          )}
          {fxOpen && (
            <div className="rc-drawer rc-fx">
              {fxEdit
                ? <FxEdit fx={fx} onChange={setFx} onCancel={() => { setFx(fxEdit.was); setFxEdit(null) }} onDone={() => setFxEdit(null)} />
                : <>
                    <div className="rc-tabs"><button type="button" className="on" tabIndex={-1}>Effect</button></div>
                    <FxCards fx={fx} onPick={pickFx} onEdit={() => setFxEdit({ was: fx })} />
                  </>}
            </div>
          )}
          {drawer && (
            <div className="rc-drawer">
              <div className="rc-tabs" role="tablist" aria-label="Look categories">
                {CATS.map((c) => <button key={c.id} type="button" role="tab" aria-selected={tab === c.id} className={tab === c.id ? 'on' : ''} onClick={() => setTab(c.id)}>{c.name}</button>)}
              </div>
              <div className="rc-sprocket" aria-hidden="true" />
              <div className="rc-looks" role="listbox" aria-label="Looks">
                {looks.map((p) => (
                  <button key={p.id} type="button" role="option" data-id={p.id} aria-selected={p.id === presetId} className={`rc-look ${p.id === presetId ? 'on' : ''}`} onClick={() => pick(p.id)}>
                    <span className="rc-look-ic"><LookIcon id={p.id} /></span>
                    <span className="rc-look-name">{p.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        </div>
      </div>

      <div className="rc-bar">
        <button type="button" className="rc-last" onClick={() => setGallery({})} aria-label={`Gallery, ${shots.length} photos`}>
          {latest ? <Photo key={latest.id} path={latest.view} thumb eager fallback={<Icon name="photo" />} /> : <Icon name="photo" />}
        </button>
        <button type="button" className={`cam-shutter rc-shutter ${count ? 'counting' : ''}`} onClick={shutter} disabled={state !== 'live' || busy} aria-label={count ? 'Cancel timer' : 'Take photo'}><span /></button>
        <button type="button" className={`rc-dev ${drawer ? 'on' : ''}`} onClick={openDrawer} aria-label={`Look: ${preset.name}. Change look`} aria-expanded={drawer}><LookIcon id={preset.id} /></button>
      </div>
      <div className="rc-bar rc-bar2">
        <button type="button" className="cam-side" onClick={() => picker.current.click()} aria-label="Filter a photo from your library"><Icon name="img-add" /></button>
        <button type="button" className="rc-lookname" onClick={openDrawer} aria-label={`Change look, now ${preset.name}`}><i />{preset.name}</button>
        <button type="button" className="cam-side" onClick={flip} disabled={state === 'starting'} aria-label="Switch camera"><Icon name="flip" /></button>
      </div>

      <input ref={picker} type="file" accept="image/*" hidden onChange={onPick} />
      {flashing && createPortal(<div className="cam-flash" aria-hidden="true" />, document.body)}
      {gallery && (
        <Suspense fallback={null}>
          <CamGallery shots={shots} startEdit={gallery.edit} onClose={() => setGallery(null)} onHome={onHome} />
        </Suspense>
      )}
    </div>
  )
}
