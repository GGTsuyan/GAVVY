// Plays a Gavvy Cam video through the same engine as the camera and the photos: look, shape, and the zoom and
// light from while it was recorded. The <video> only feeds it. No React in here: time goes through watch().
// A video from the shared gallery has all of that in it already: that one is just shown.
// While it plays the engine takes its quick way; standing still it shows exactly what gets saved.
import { closeVideo, openVideo } from './camvideos.js'
import { DEVELOP_VERSION } from './develop/model.js'
import { createStack } from './frameStack.js'
import { createPainter } from './liveCamera.js'
import { renderCanvas } from './retro.js'
import { createLight, trackAt, withLight } from './videoTrack.js'

const PREVIEW_MAX = 1280
const STILL_MAX = 1920 // when zoomed in on a still picture
const FRAME = 1 / 30
const PLAIN = { renderVersion: DEVELOP_VERSION, preset: 'none', dev: { crop: { ar: 'orig' } } }

// host: the element the picture goes into. file: the video itself, or a link to a shared one. video: its saved record.
// start: where to begin, in seconds
export function createVideoPlayer(host, file, { dur, mirror, track, edits: saved }, start = 0) {
  let state = { status: 'loading', playing: false, muted: false, seconds: dur || 0 } // loading | ready | error
  const listeners = new Set(), watchers = new Set()
  const patch = (p) => { state = { ...state, ...p }; listeners.forEach((f) => f()) }

  const plain = typeof file === 'string', url = plain ? file : URL.createObjectURL(file)
  const el = document.createElement('video'), canvas = document.createElement('canvas')
  const painter = plain ? null : createPainter(canvas)
  const light = createLight()
  let edits = saved, view = {}, dead = false
  let at = 0, frame = 0, step = FRAME, side = 512
  let call = 0, tick = 0
  let stack = null, open = 0 // a slow shutter: the frames added up, and for how many seconds
  let wanted = null // where to go once the last jump is done

  if (plain) el.className = 'vid-plain'
  el.setAttribute('aria-hidden', 'true')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'Video')
  host.append(el, canvas)

  // Recorded with a slow shutter: the recording is sharp, the blur is added here like the camera screen did
  function expose() {
    const seconds = plain ? 0 : edits.cam?.time || 0
    if (stack && (!seconds || stack.lost)) { stack.dispose(); stack = null }
    if (seconds && !stack) stack = createStack()
    open = seconds
    stack?.add(el, seconds, at)
  }
  const source = () => (stack ? stack.canvas : el)
  function draw() {
    tick = 0
    if (dead || !frame) return
    if (plain) { if (state.status === 'loading') patch({ status: 'ready' }); return }
    const { crop, ev } = trackAt(track, at)
    const { raw = false, whole = false, fast = false, zoom = 1 } = view
    const long = Math.max(16, Math.min(Math.round(side * zoom), state.playing ? PREVIEW_MAX : STILL_MAX))
    const paint = (live) => painter?.draw(source(), light(edits, ev), { long, mirror, zoom: crop, raw, whole, fast, time: at, live, sourceKey: frame })
    const first = state.status === 'loading'
    if (first) paint(true) // gets both ways ready, so playing starts smoothly
    if (paint(state.playing) && first) patch({ status: 'ready' })
  }
  const nudge = () => { tick ||= requestAnimationFrame(draw) }
  const tell = () => watchers.forEach((f) => f(wanted ?? at))
  function shown(seconds) {
    if (state.playing && seconds > at) step = step * 0.8 + Math.min(0.1, seconds - at) * 0.2
    at = seconds
    frame++
    expose()
    cancelAnimationFrame(tick)
    draw()
    tell()
  }
  // The only loop: runs once for every new picture, also after a jump while paused
  function run() {
    if (!el.requestVideoFrameCallback) return
    call = el.requestVideoFrameCallback((now, meta) => { run(); shown(meta.mediaTime) })
  }
  // Browsers without that
  function follow() {
    if (el.requestVideoFrameCallback || el.paused) return
    shown(el.currentTime)
    call = requestAnimationFrame(follow)
  }

  const onPlay = () => { patch({ playing: true }); follow() }
  const onPause = () => { patch({ playing: false }); nudge() }
  const onSeeked = () => {
    if (wanted !== null) { const to = wanted; wanted = null; if (Math.abs(to - el.currentTime) > 0.001) { jump(to); return } }
    if (!el.requestVideoFrameCallback) shown(el.currentTime)
    tell()
  }
  const onHidden = () => { if (document.hidden) el.pause(); else nudge() }
  const on = { play: onPlay, pause: onPause, seeked: onSeeked }
  if (plain) on.error = () => patch({ status: 'error', playing: false }) // the connection was lost while it played
  for (const k in on) el.addEventListener(k, on[k])
  canvas.addEventListener('webglcontextrestored', nudge)
  document.addEventListener('visibilitychange', onHidden)
  const sizes = new ResizeObserver(() => {
    side = Math.min(PREVIEW_MAX, Math.round(Math.max(host.clientWidth, host.clientHeight) * Math.min(2, window.devicePixelRatio || 1))) || 512
    nudge()
  })
  sizes.observe(host)
  run()
  const ready = openVideo(url, el, plain ? 40000 : undefined).then(() => {
    if (dead) return
    if (Number.isFinite(el.duration)) patch({ seconds: el.duration })
    if (!frame) shown(el.currentTime)
    if (start) seek(start)
  }).catch((e) => { if (!dead) { patch({ status: 'error' }); throw e } })

  function jump(to) {
    if (to < at || to > at + 0.1) stack?.restart()
    el.currentTime = to
  }
  function seek(seconds) {
    const to = Math.min(Math.max(0.001, seconds), Math.max(0.001, state.seconds - 0.001))
    if (el.seeking) wanted = to // the newest wins
    else jump(to)
  }

  return {
    file,
    ready, // rejects when this phone can't play it
    subscribe(f) { listeners.add(f); return () => listeners.delete(f) },
    getState: () => state,
    // f(seconds) now and whenever the time moves
    watch(f) { watchers.add(f); f(at); return () => watchers.delete(f) },
    play() { el.play().catch(() => {}) },
    pause() { el.pause() },
    toggle() { if (el.paused) this.play(); else el.pause() },
    seek,
    // One picture on or back
    step(d) {
      el.pause()
      seek(at + (d > 0 ? 1.5 : -0.5) * step)
    },
    mute(on) { el.muted = on; patch({ muted: on }) },
    // The look may change at any time. options: raw (the original), whole (uncropped), fast (while dragging),
    // zoom (how much bigger it's shown)
    show(next, options = {}) {
      edits = next
      view = options
      if (frame && !plain && (edits.cam?.time || 0) !== open) { stack?.restart(); frame++; expose() }
      nudge()
    },
    // This moment as the camera showed it, without the look
    still() {
      const { crop, ev } = trackAt(track, at)
      return renderCanvas(source(), withLight(PLAIN, ev), new Date(), 640, { mirror, zoom: crop })
    },
    get size() { return { width: el.videoWidth, height: el.videoHeight } },
    get basic() { return !canvas.getContext('webgl2') }, // no WebGL 2: the older renderer draws it
    get time() { return at },
    dispose() {
      if (dead) return
      dead = true
      if (el.cancelVideoFrameCallback) el.cancelVideoFrameCallback(call); else cancelAnimationFrame(call)
      cancelAnimationFrame(tick)
      sizes.disconnect()
      document.removeEventListener('visibilitychange', onHidden)
      canvas.removeEventListener('webglcontextrestored', nudge)
      for (const k in on) el.removeEventListener(k, on[k])
      closeVideo(el)
      if (!plain) URL.revokeObjectURL(url)
      painter?.dispose()
      stack?.dispose()
      el.remove()
      canvas.remove()
    },
  }
}
