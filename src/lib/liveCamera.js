// The live camera behind Gavvy Cam and Locket: one controller for the stream, the picture on screen, zoom,
// exposure, tapping and taking the photo. No React in here: only what changes the buttons goes through
// getState(); zoom and exposure move many times a second and are passed on with watch().
//
// The picture is always drawn into a canvas by the same engine that makes the saved photo, so both match.
import { SIZES, applyCameraControls, canPoint, capabilitiesOf, findLenses, openCamera, rangeOf, stopCamera } from './cameraSession.js'
import { LOOK_H, LOOK_W, createZoom, zoomArrived } from './cameraZoom.js'
import { averageLight, createExposure, meter } from './cameraExposure.js'
import { AUTO, isoStops, plan, timeStops } from './cameraManual.js'
import { createStack } from './frameStack.js'
import { createEngine } from './develop/engine.js'
import { layoutOf, mappingOf, toSource } from './develop/geometry.js'
import { lookOf } from './develop/looks.js'
import { resolve, set as setEdit, toLegacy } from './develop/model.js'
import { createRenderer } from './retro.js'

const WIDE_KEY = 'gavvy-cam-wide' // the back camera that reaches 0.5x
const SIZE_KEY = 'gavvy-cam-size' // a smaller picture for phones that can't keep up
const ULTRA_ZOOM = 0.5 // what a separate ultra wide camera shows
const PHOTO_MAX = 2560
const PREVIEW_MAX = 1280
const VIDEO_SIZE = 2 // 1920 x 1080
const FOCUS_MS = 3000
const IDLE_MS = 20000 // covered for this long: turn the camera off
const SLOW = 24 // pictures a second

const load = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const save = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* ignore */ } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const still = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

// ---------- drawing ----------
// The engine, or the older renderer on phones without WebGL 2, or (plain pictures only) a simple copy
export function createPainter(canvas, plain) {
  const engine = createEngine(canvas)
  if (engine) return { light: true, draw: engine.draw, peek: engine.peek, dispose: () => engine.dispose(true) }
  const old = createRenderer(canvas)
  if (old) {
    let from = null, legacy = null, key = null
    return {
      light: true,
      draw(source, edits, o) {
        if (from !== edits) { from = edits; legacy = toLegacy(edits) }
        const same = o.sourceKey !== undefined && o.sourceKey === key
        key = o.sourceKey
        return old.draw(source, legacy, { ...o, upload: !same })
      },
      dispose: () => old.gl.getExtension('WEBGL_lose_context')?.loseContext(),
    }
  }
  const ctx = plain && canvas.getContext('2d')
  return ctx ? {
    light: false,
    draw(v, edits, { long, mirror, zoom }) {
      const side = Math.min(v.videoWidth, v.videoHeight) / zoom
      canvas.width = canvas.height = long
      if (mirror) { ctx.translate(long, 0); ctx.scale(-1, 1) }
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, long, long)
      return true
    },
    dispose() {},
  } : null
}

// Cameras on screen, the newest last. Only that one runs: Gavvy Cam opens on top of Locket.
const open = []
let steady = false // a smaller picture was tried and didn't help: don't try again this visit

// facing: which side to start with. edits: how the picture looks. plain: it has no look, just a square photo.
// keep: leave the camera on when this picture goes away (Locket's Retake picks it up again)
export function createLiveCamera({ facing = 'environment', edits, plain = false, keep = false, onNotice = () => {} }) {
  let state = { status: 'starting', facing, mode: 'photo', sound: false, recording: false, torch: false, wide: null, focus: null, light: true, own: { focus: false, exposure: false, zoom: false }, manual: { ...AUTO, gain: 0, temp: 0, isos: isoStops(), times: [], exposing: 0 } }
  const listeners = new Set(), watchers = new Set()
  const patch = (p) => {
    if (Object.keys(p).every((k) => Object.is(p[k], state[k]))) return
    state = { ...state, ...p }
    listeners.forEach((f) => f())
  }

  let host = null, video = null, canvas = null, painter = null, resize = null, side = 512
  let stream = null, track = null, lens = 'main' // main | ultra (a separate ultra wide camera)
  let lenses = null // { wide, ultra }, once looked up
  let paused = false, connecting = 0, opened = 0
  let frame = 0, fresh = false
  let arrived = false, drawn = false // this camera has sent a frame; there's a picture on the canvas
  let videoCall = 0, tick = 0
  let raw = false, look = edits, developed = null, developedFor = null
  let before = null // small copy of the last frame before a zoom request
  let focusTimer = 0, idleTimer = 0, told = ''
  const times = [] // when the last frames came in
  let size = Number(load(SIZE_KEY)) || 0, trial = null
  let take = null // the recording going on: { frame(seconds, crop, ev), stop(why) }
  let silent = false // the microphone was refused
  let stamp = 0 // when the last frame was taken, in seconds
  let manual = AUTO, hw = null, slow = null, stack = null, shutter = 0 // set by hand: see cameraManual.js. slow: can this phone add up frames
  let asked = '', metered = null // what the camera was last told; what it chose by itself before that

  const mirror = () => state.facing === 'user'
  const unit = () => (lens === 'ultra' ? ULTRA_ZOOM : 1)
  const settingOf = (name, fallback) => { const v = track?.getSettings?.()[name]; return Number.isFinite(v) ? v : fallback }
  const readZoom = () => unit() * (settingOf('zoom', 1) || 1)

  const zoom = createZoom({
    read: readZoom,
    request(to) {
      before = glance()
      return applyCameraControls(track, { zoom: to / unit() })
    },
    onStuck(wanted) {
      if (swaps()) { zoom.open(null, { wide: ULTRA_ZOOM, at: wanted }); chooseLens() }
      patch({ own: { ...state.own, zoom: false }, wide: reach() })
    },
  })
  const exposure = createExposure({
    request: (ev) => applyCameraControls(track, { exposureCompensation: ev }).then(() => settingOf('exposureCompensation', 0)),
  })
  // ---------- set by hand ----------
  const span = (name, by = 1) => { const x = rangeOf(track, name); return x && { min: x.min / by, max: x.max / by } }
  // Only what this browser says it can really set
  function abilities() {
    const caps = capabilitiesOf(track)
    const byHand = caps.exposureMode?.includes?.('manual') && span('iso') && span('exposureTime')
    hw = { iso: byHand ? span('iso') : null, time: byHand ? span('exposureTime', 1e4) : null, wb: caps.whiteBalanceMode?.includes?.('manual') ? span('colorTemperature') : null }
  }
  function applyManual() {
    const p = plan(manual, hw, metered || {})
    shutter = state.mode === 'photo' && slow ? p.stack : 0
    if (!shutter && stack) { stack.dispose(); stack = null }
    patch({ manual: { ...manual, gain: p.gain, temp: p.wb, isos: isoStops(hw), times: state.mode === 'photo' || hw?.time ? timeStops(hw, slow && state.mode === 'photo') : [], exposing: state.manual.exposing } })
    ask(p.ask)
    nudge()
  }
  async function ask(want) {
    const t = track, caps = capabilitiesOf(t), modes = caps.whiteBalanceMode || []
    if (!t) return
    const send = {}
    if (want.exposureMode) Object.assign(send, { exposureMode: 'manual', iso: want.iso, exposureTime: want.exposureTime })
    if (want.colorTemperature) Object.assign(send, { whiteBalanceMode: 'manual', colorTemperature: want.colorTemperature })
    // The colours are changed in the picture, so the camera shouldn't slowly correct its own under it
    else if (manual.wb !== null && modes.includes?.('manual')) send.whiteBalanceMode = 'manual'
    const key = JSON.stringify(send)
    if (key === (asked || '{}')) return
    const was = asked ? JSON.parse(asked) : {}
    asked = key
    if (send.exposureMode && !was.exposureMode) {
      const s = t.getSettings?.() || {}
      metered = { iso: s.iso, time: s.exposureTime / 1e4 || undefined }
      Object.assign(send, plan(manual, hw, metered).ask)
      exposure.open(0, null) // its own compensation does nothing now
      patch({ own: { ...state.own, exposure: false } })
    }
    const back = {}
    if (was.exposureMode && !send.exposureMode) Object.assign(back, { iso: undefined, exposureTime: undefined, exposureMode: caps.exposureMode?.includes('continuous') ? 'continuous' : undefined })
    if (was.whiteBalanceMode && !send.whiteBalanceMode) Object.assign(back, { colorTemperature: undefined, whiteBalanceMode: modes.includes?.('continuous') ? 'continuous' : undefined })
    if (was.exposureMode && !send.exposureMode) { metered = null; exposure.open(0, rangeOf(t, 'exposureCompensation')); patch({ own: { ...state.own, exposure: exposure.own } }) }
    let ok = true
    try { await applyCameraControls(t, { ...back, ...send }) } catch { ok = false }
    if (t !== track || asked !== key) return
    // It said it could but didn't: do it in the picture instead
    const got = t.getSettings?.() || {}
    const off = (name) => send[name] !== undefined && !(ok && Math.abs(got[name] / send[name] - 1) < 0.25)
    if (off('iso') || off('exposureTime') || off('colorTemperature')) {
      if (off('iso') || off('exposureTime')) hw = { ...hw, iso: null, time: null }
      if (off('colorTemperature')) hw = { ...hw, wb: null }
      if (manual.time !== null && !timeStops(hw, slow).includes(manual.time)) manual = { ...manual, time: null }
      applyManual()
    }
  }
  // One camera that zooms out below 1x by itself, or two cameras to swap between?
  const zoomsOut = () => lens === 'main' && zoom.ownMin < 0.95
  const swaps = () => !mirror() && Boolean(lenses?.ultra) && !zoomsOut()
  // The widest zoom there really is below 1x, or null
  const reach = () => (mirror() ? null : zoomsOut() ? zoom.ownMin : swaps() && !(take && lens === 'main') ? ULTRA_ZOOM : null)

  // ---------- the stream ----------
  const active = () => host && open.at(-1) === cam
  function release() {
    take?.stop('interrupted') // what there is gets saved
    connecting++
    stream = track = null
    cancel()
    if (video) video.srcObject = null
  }
  async function connect() {
    if (!active() || document.hidden) return
    if (!navigator.mediaDevices?.getUserMedia) { patch({ status: 'error' }); return }
    const mine = ++connecting
    const late = () => mine !== connecting
    const front = mirror(), filming = state.mode === 'video'
    patch({ status: drawn ? 'switching' : 'starting', focus: null, torch: false })
    try {
      const wide = front ? null : load(WIDE_KEY)
      const id = front ? null : lens === 'ultra' ? lenses?.ultra : wide
      const get = (deviceId) => openCamera({ facing: state.facing, deviceId, size: filming ? VIDEO_SIZE : size, video: filming, sound: filming && !silent })
      let s
      try { s = await get(id) } catch (e) {
        if (late()) return
        if (!id || e?.name === 'NotAllowedError') throw e
        if (lens === 'ultra') loseUltra(); else save(WIDE_KEY, null) // that lens is gone
        s = await get(null)
      }
      if (late() || !s) return
      let t = s.getVideoTracks()[0]
      if (!front && lens === 'main' && !lenses) {
        // Now that the camera is allowed, its lenses have names. If this one can't zoom out, another may.
        lenses = await findLenses()
        if (late()) return
        if (!(rangeOf(t, 'zoom')?.min < 0.95) && lenses.wide && lenses.wide !== t.getSettings?.().deviceId) {
          const better = await get(lenses.wide).catch(() => get(null))
          if (late() || !better) return
          t = better.getVideoTracks()[0]
          s = better
          if (rangeOf(t, 'zoom')?.min < 0.95) save(WIDE_KEY, lenses.wide)
        }
      }
      if (!front && t.getSettings?.().facingMode === 'user') { // asked for the back, got the front
        if (lens === 'ultra') { loseUltra(); return connect() }
        if (load(WIDE_KEY)) { save(WIDE_KEY, null); return connect() }
      }
      attach(s, t)
    } catch (e) {
      if (!late()) patch({ status: e?.name === 'NotAllowedError' ? 'denied' : 'error' })
    }
  }
  function loseUltra() {
    lenses = { ...lenses, ultra: null }
    lens = 'main'
    onNotice('Could not open the ultra-wide camera')
  }
  function attach(s, t) {
    const wanted = zoom.goal
    stream = s
    track = t
    opened = performance.now()
    cancel()
    times.length = 0
    trial = null
    before = null
    arrived = false
    const r = rangeOf(t, 'zoom')
    zoom.open(r && { min: r.min * unit(), max: r.max * unit() })
    if (swaps()) zoom.open(r && { min: r.min * unit(), max: r.max * unit() }, { wide: ULTRA_ZOOM, at: wanted })
    exposure.open(settingOf('exposureCompensation', 0), rangeOf(t, 'exposureCompensation'))
    const caps = capabilitiesOf(t)
    const sound = s.getAudioTracks().length > 0
    if (state.mode === 'video' && !sound) silent = true // don't ask again with every switch
    patch({ sound, torch: Boolean(caps.torch), wide: reach(), own: { focus: canPoint(t), exposure: exposure.own, zoom: zoom.own } })
    abilities()
    asked = ''
    metered = null
    applyManual()
    t.addEventListener('ended', () => { // another app took it
      if (track !== t) return
      release()
      if (performance.now() - opened < 2000) patch({ status: 'error' }) // it won't stay on
      else connect()
    }, { once: true })
    t.addEventListener('mute', () => { // a call, for example
      if (track !== t) return
      take?.stop('interrupted')
      if (state.status === 'live') patch({ status: 'switching' })
    })
    if (video.srcObject !== s) video.srcObject = s
    video.play().catch(() => {})
    run()
  }
  // Which of two cameras a zoom needs. The gap keeps it from going back and forth.
  function chooseLens() {
    const to = zoom.goal >= 1 ? 'main' : zoom.goal < 0.93 ? 'ultra' : lens
    if (take || !swaps() || to === lens) return
    lens = to
    cancel()
    connect()
  }

  // ---------- frames ----------
  const running = () => active() && track && !paused && !document.hidden
  function cancel() {
    if (videoCall) { if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(videoCall); else cancelAnimationFrame(videoCall) }
    cancelAnimationFrame(tick)
    videoCall = tick = 0
  }
  // Draws when the camera has a new picture, and in between only while something moves
  function run() {
    if (!running() || videoCall) return
    const next = (now, meta) => {
      videoCall = 0
      if (!running()) return
      run()
      if (video.readyState < 2 || !video.videoWidth) return
      arrived = true
      frame++
      stamp = (meta?.presentationTime ?? now) / 1000 // not mediaTime: it can be a frame off from what gets recorded
      fresh = true
      times.push(now)
      if (times.length > 30) times.shift()
      judge(now)
      if (!tick) paint(now)
    }
    videoCall = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(next) : requestAnimationFrame(next)
  }
  function nudge() {
    if (!tick && running() && arrived) tick = requestAnimationFrame((now) => { tick = 0; if (running()) paint(now) })
  }
  function paint(now) {
    let changed = false
    if (fresh && zoom.expecting) {
      const after = glance()
      if (before && after) changed = zoomArrived(before, after, zoom.expecting)
    }
    const zooming = zoom.step(now, changed), lighting = exposure.step(now)
    if (fresh) take?.frame(stamp, zoom.crop, exposure.rest)
    if (shutter && fresh) {
      if (!stack || stack.lost) { stack?.dispose(); stack = createStack() }
      if (stack) stack.add(video, shutter, stamp)
      else { slow = false; applyManual() }
    }
    if (!stack?.progress) draw() // the preview waits while the shutter is open
    if (state.status !== 'live' && fresh && drawn) patch({ status: 'live' })
    fresh = false
    tell()
    if (zooming || lighting) nudge()
  }
  // The look plus the exposure the camera didn't do itself
  function current() {
    const exp = Math.round(exposure.rest * 20) / 20
    if (developedFor?.look !== look || developedFor.exp !== exp) {
      developedFor = { look, exp }
      developed = { ...look, dev: setEdit(look.dev, 'light.exp', exp) }
    }
    return developed
  }
  const options = () => ({ mirror: mirror(), zoom: zoom.crop, sourceKey: frame })
  // What the picture is made of: the camera's last frame, or many of them with a slow shutter
  const source = () => (stack ? stack.canvas : video)
  function draw() {
    if (!painter || !video.videoWidth) return
    const long = Math.max(16, Math.min(side, lookOf(look).out))
    if (painter.draw(source(), current(), { ...options(), ...(stack && { sourceKey: `s${frame}` }), long, raw, live: true, time: state.mode === 'video' ? stamp : undefined })) drawn = true
  }
  const values = () => ({ zoom: zoom.shown, min: zoom.min, max: zoom.max, ev: exposure.ev, base: exposure.base })
  function tell() {
    const v = values(), key = Object.values(v).join()
    if (key === told) return
    told = key
    watchers.forEach((f) => f(v))
  }

  // ---------- keeping up ----------
  // Counts the pictures of 1.5 seconds. Too few: try a smaller one, and keep it only if that helps
  // (in the dark cameras slow down by themselves, whatever the size).
  function judge(now) {
    if (state.mode === 'video' || trial?.done || steady || state.status !== 'live') return
    if (!trial || now - trial.last > 500) { trial = { ...trial, from: now + 500, last: now, n: 0 }; return }
    trial.last = now
    if (now < trial.from) return
    if (trial.n++ === 0) { trial.start = now; return }
    if (now - trial.start < 1500) return
    const fps = (trial.n - 1) / (now - trial.start) * 1000
    const helped = trial.was && fps > trial.was * 1.15
    if (helped) save(SIZE_KEY, String(size))
    if (trial.was && !helped) { size--; resizeStream(); steady = true }
    else if (fps < SLOW && size < SIZES.length - 1) { size++; resizeStream(); trial = { was: fps, from: now + 700, last: now, n: 0 } }
    else trial = { done: true }
  }
  const resizeStream = () => applyCameraControls(track, { width: SIZES[size][0], height: SIZES[size][1] }).catch(() => {})

  // ---------- looking at the picture ----------
  // A small grey copy of the frame that's about to be drawn (from the engine: the very same one)
  function glance() {
    if (!arrived || !video.videoWidth) return null
    const data = painter.peek ? painter.peek(video, LOOK_W, LOOK_H, frame) : shrink(0, 0, video.videoWidth, video.videoHeight, LOOK_W, LOOK_H)
    if (!data) return null
    const out = new Float32Array(LOOK_W * LOOK_H)
    for (let i = 0; i < out.length; i++) out[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.6 + data[i * 4 + 2] * 0.1
    return out
  }
  let small = null
  function shrink(x, y, w, h, tw, th) {
    if (!small) {
      const c = document.createElement('canvas')
      c.width = c.height = 64
      small = c.getContext('2d', { willReadFrequently: true })
      small.imageSmoothingQuality = 'medium'
    }
    small.drawImage(video, x, y, w, h, 0, 0, tw, th)
    return small.getImageData(0, 0, tw, th).data
  }
  // A point of the preview (0..1) as a point of the camera's picture
  function sourceAt(x, y) {
    const p = resolve(current(), raw), { videoWidth: w, videoHeight: h } = video
    const layout = layoutOf(p, w, h, 1000), { inner } = layout
    const [u, v] = toSource(mappingOf(p, layout, { mirror: mirror(), zoom: zoom.crop }), (x * layout.w - inner.x) / inner.w, (y * layout.h - inner.y) / inner.h)
    return { x: Math.min(1, Math.max(0, u)), y: Math.min(1, Math.max(0, v)) }
  }
  function measure(at) {
    const { videoWidth: w, videoHeight: h } = video
    const box = Math.min(w, h) / zoom.crop * 0.14
    const x = Math.min(w - box, Math.max(0, at.x * w - box / 2)), y = Math.min(h - box, Math.max(0, at.y * h - box / 2))
    return meter(averageLight(shrink(x, y, box, box, 32, 32)) / 2 ** exposure.applied)
  }

  // ---------- controls ----------
  const keepFocus = () => {
    clearTimeout(focusTimer)
    focusTimer = setTimeout(() => {
      patch({ focus: null })
      // Back to focusing by itself, so walking on doesn't leave everything blurred
      if (state.own.focus && capabilitiesOf(track).focusMode?.includes('continuous')) applyCameraControls(track, { focusMode: 'continuous' }).catch(() => {})
    }, FOCUS_MS)
  }
  async function tap(x, y) {
    if (state.status !== 'live') return
    patch({ focus: { x, y, k: Date.now() } })
    keepFocus()
    const at = sourceAt(x, y), t = track
    exposure.aim(0, performance.now())
    if (state.own.focus) {
      const caps = capabilitiesOf(t), points = { pointsOfInterest: [at] }
      if (caps.focusMode?.includes('single-shot')) points.focusMode = 'single-shot'
      if (caps.exposureMode?.includes('continuous')) points.exposureMode = 'continuous'
      nudge()
      try { await applyCameraControls(t, points); return } catch { if (t !== track) return }
      patch({ own: { ...state.own, focus: false } })
    }
    // iPhones don't let websites point the camera: measure the spot in the picture instead
    if (state.light) aim(measure(at))
  }
  function aim(ev) {
    exposure.aim(ev, performance.now())
    if (still()) exposure.jump()
    nudge()
    tell()
  }
  function setEv(value) {
    if (!state.light && !exposure.own) return
    exposure.set(value, performance.now())
    if (state.focus) keepFocus()
    nudge()
    tell()
  }
  // Fingers on the zoom: the phone's own zoom waits until they let go
  function holdZoom(on) { zoom.hold(on, performance.now()); nudge() }
  function setZoom(value, { animate = false } = {}) {
    if (!track && state.status !== 'switching') return
    const now = performance.now()
    if (animate && still()) zoom.jump(value, now)
    else zoom.set(value, now, animate)
    chooseLens()
    nudge()
  }

  // ---------- the photo ----------
  const nextFrame = () => Promise.race([wait(1000), new Promise((r) => (video.requestVideoFrameCallback ? video.requestVideoFrameCallback(() => r()) : requestAnimationFrame(() => r())))])
  // What the camera sees, as you see it: mirrored for selfies, zoomed, nothing else done to it
  function grab() {
    const { videoWidth: vw, videoHeight: vh } = video
    const w = vw / zoom.crop, h = vh / zoom.crop
    const k = Math.min(1, PHOTO_MAX / Math.max(w, h))
    const c = document.createElement('canvas')
    c.width = Math.round(w * k)
    c.height = Math.round(h * k)
    const ctx = c.getContext('2d')
    if (mirror()) { ctx.translate(c.width, 0); ctx.scale(-1, 1) }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, c.width, c.height)
    return c
  }
  // The photo with a slow shutter: as many frames as fit in that time, as sharp as a normal photo.
  // undefined: no slow shutter is set. null: the camera was closed meanwhile.
  async function expose() {
    if (!shutter || !stack) return undefined
    const seconds = shutter, mine = stack, t = track
    const w = video.videoWidth / zoom.crop, h = video.videoHeight / zoom.crop, k = Math.min(1, PHOTO_MAX / Math.max(w, h))
    if (!mine.expose({ w: Math.round(w * k), h: Math.round(h * k), crop: zoom.crop, mirror: mirror() })) return undefined
    patch({ manual: { ...state.manual, exposing: seconds } })
    try {
      const end = performance.now() + seconds * 1000 + 2500
      for (;;) {
        await nextFrame()
        await wait(0)
        if (t !== track || mine !== stack || mine.lost) return null
        const { count, span } = mine.progress
        // Each frame stands for the time until the next one
        const each = count > 1 ? span / (count - 1) : 1 / 30
        if (count && span + each >= seconds - each / 2) return mine.develop()
        if (performance.now() > end) return count ? mine.develop() : null
      }
    } finally {
      if (mine.progress) mine.develop()
      patch({ manual: { ...state.manual, exposing: 0 } })
      nudge()
    }
  }
  // The finished picture, straight from the engine at full quality
  function finished(max) {
    const long = Math.round(Math.min(max, Math.min(video.videoWidth, video.videoHeight) / zoom.crop))
    if (!painter.draw(video, current(), { ...options(), sourceKey: undefined, long })) throw new Error('No picture yet')
    const c = document.createElement('canvas')
    c.width = canvas.width
    c.height = canvas.height
    c.getContext('2d').drawImage(canvas, 0, 0)
    draw() // the preview back at its own size before anything is shown
    return c
  }
  // Lights up if asked, waits for a frame and calls take() with it still in place
  async function shoot(take, { flash = false, onScreenLight = () => {} } = {}) {
    if (!running() || !video.videoWidth) return null
    const t = track, lamp = flash && state.torch, screen = flash && !lamp
    try {
      if (lamp) {
        await applyCameraControls(t, { torch: true }).catch(() => {})
        await wait(450) // let exposure settle with the light on
      }
      if (screen) {
        onScreenLight(true)
        await wait(320) // the screen lights the face, then the camera adjusts
      }
      await nextFrame()
      if (t !== track) return null // the camera was closed or switched meanwhile
      return await take()
    } finally {
      if (lamp) applyCameraControls(t, { torch: false }).catch(() => {})
      if (screen) onScreenLight(false)
    }
  }

  // ---------- on and off ----------
  const onVisible = () => {
    if (document.hidden) {
      release()
      if (state.status === 'live') patch({ status: 'switching', focus: null })
    } else if (!paused) connect()
  }
  const cam = {
    // Puts the picture into an element and turns the camera on. Returns how to undo that.
    mount(el) {
      host = el
      video = document.createElement('video')
      video.muted = video.playsInline = video.autoplay = true
      video.setAttribute('playsinline', '')
      video.setAttribute('aria-hidden', 'true')
      canvas = document.createElement('canvas')
      canvas.setAttribute('role', 'img')
      canvas.setAttribute('aria-label', 'Camera preview')
      host.append(video, canvas)
      const measureSide = () => {
        const { width, height } = host.getBoundingClientRect()
        side = Math.min(PREVIEW_MAX, Math.round(Math.max(width, height) * Math.min(2, window.devicePixelRatio || 1))) || 512
        nudge()
      }
      resize = new ResizeObserver(measureSide)
      resize.observe(host)
      open.at(-1)?.cover()
      open.push(cam)
      painter = createPainter(canvas, plain)
      if (!painter) { patch({ status: 'error' }); return cam.unmount }
      patch({ light: painter.light })
      slow ??= Boolean(painter.peek) // the same abilities as the engine
      measureSide()
      document.addEventListener('visibilitychange', onVisible)
      connect()
      return cam.unmount
    },
    unmount() {
      if (!host) return
      document.removeEventListener('visibilitychange', onVisible)
      clearTimeout(focusTimer)
      clearTimeout(idleTimer)
      resize.disconnect()
      open.splice(open.indexOf(cam), 1)
      release()
      painter?.dispose()
      stack?.dispose()
      stack = null
      video.remove()
      canvas.remove()
      host = painter = video = canvas = null
      drawn = paused = false
      state = { ...state, status: 'starting', focus: null }
      if (!keep) { stopCamera(); open.at(-1)?.uncover() }
    },
    cover() { release(); if (drawn) patch({ status: 'switching', focus: null }) },
    uncover() { connect() },
    // Something lies over the picture: stop drawing, and after a while turn the camera off
    pause(on) {
      if (paused === on) return
      paused = on
      clearTimeout(idleTimer)
      if (on) { cancel(); stack?.dispose(); stack = null; patch({ focus: null }); idleTimer = setTimeout(() => { release(); stopCamera(); patch({ status: 'switching' }) }, IDLE_MS) }
      else if (!track) connect()
      else { trial = null; run() }
    },
    subscribe(f) { listeners.add(f); return () => listeners.delete(f) },
    getState: () => state,
    // f({ zoom, min, max, ev, base }) now and whenever one of them moves
    watch(f) { watchers.add(f); f(values()); return () => watchers.delete(f) },
    show(next, original = false) {
      if (look === next && raw === original) return
      look = next
      raw = original
      nudge()
    },
    flip() {
      if (take) return state.facing
      const next = mirror() ? 'environment' : 'user'
      release()
      lens = 'main'
      zoom.jump(1, performance.now())
      exposure.open(0, null)
      patch({ facing: next, focus: null, wide: null })
      connect()
      return next
    },
    // 'video' turns the microphone on as well, 'photo' turns it off again
    setMode(mode) {
      if (take || mode === state.mode) return
      silent = false
      release()
      trial = null
      patch({ mode, sound: false, focus: null })
      applyManual()
      if (!paused) connect()
    },
    // A recording that wants to know every frame. The lens, the side and the size stay as they are until it's over.
    follow(t) {
      take = t
      patch({ recording: true, wide: reach() })
      return () => {
        take = null
        if (zoom.goal < zoom.shown) zoom.jump(zoom.shown, performance.now())
        patch({ recording: false, wide: reach() })
      }
    },
    setTorch(on) { if (state.torch) applyCameraControls(track, { torch: on }).catch(() => {}) },
    // { iso, time, wb }: null = auto
    setManual(next) { manual = { ...AUTO, ...next }; applyManual() },
    setZoom, holdZoom, setEv, tap, shoot, grab, expose, finished,
    resetEv() { aim(0) },
    get zoom() { return zoom.goal },
    get ev() { return exposure.ev },
    // The edits the picture is drawn with right now, exposure included: what a photo or video is saved with
    get edits() { return current() },
    // What a recorder needs besides those: the camera's stream and how its frames are shown
    get feed() { return { stream, mirror: mirror(), sound: state.sound, width: video.videoWidth, height: video.videoHeight } },
    // For the "Camera info" sheet
    info() {
      const span = times.at(-1) - times[0]
      return {
        name: track?.label || '', width: video?.videoWidth || 0, height: video?.videoHeight || 0,
        fps: span > 0 ? (times.length - 1) / span * 1000 : 0,
        zoom: { shown: zoom.shown, field: zoom.field, min: zoom.min, max: zoom.max, range: rangeOf(track, 'zoom') },
        torch: state.torch, own: state.own, twoCameras: swaps(), hw, slow, mode: state.mode, sound: state.sound,
      }
    },
  }
  return cam
}
