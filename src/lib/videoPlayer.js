// Plays a Gavvy Cam video through the same engine as the camera and the photos: look, shape, and the zoom and
// light from while it was recorded. The <video> only feeds it. No React in here: time goes through watch().
import { closeVideo, openVideo } from './camvideos.js'
import { lookById } from './develop/looks.js'
import { createPainter } from './liveCamera.js'
import { trackAt, withLight } from './videoTrack.js'

const PREVIEW_MAX = 1280
const FRAME = 1 / 30

// host: the element the picture goes into. file: the video itself. video: its saved record.
export function createVideoPlayer(host, file, { dur, mirror, track, edits: saved }) {
  let state = { status: 'loading', playing: false, muted: false, seconds: dur || 0 } // loading | ready | error
  const listeners = new Set(), watchers = new Set()
  const patch = (p) => { state = { ...state, ...p }; listeners.forEach((f) => f()) }

  const url = URL.createObjectURL(file)
  const el = document.createElement('video'), canvas = document.createElement('canvas')
  const painter = createPainter(canvas)
  let edits = saved, raw = false, dead = false
  let at = 0, frame = 0, step = FRAME, side = 512
  let call = 0, tick = 0
  let lit = null, litFor = null // the edits with the light of this moment
  let wanted = null // where to go once the last jump is done

  el.setAttribute('aria-hidden', 'true')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'Video')
  host.append(el, canvas)

  function draw() {
    tick = 0
    if (dead || !frame) return
    const { crop, ev } = trackAt(track, at)
    if (litFor?.edits !== edits || litFor.ev !== ev) { litFor = { edits, ev }; lit = withLight(edits, ev) }
    const long = Math.max(16, Math.min(side, lookById(edits.preset)?.out || PREVIEW_MAX))
    if (painter?.draw(el, lit, { long, mirror, zoom: crop, raw, time: at, live: true, sourceKey: frame }) && state.status === 'loading') patch({ status: 'ready' })
  }
  const nudge = () => { tick ||= requestAnimationFrame(draw) }
  const tell = () => watchers.forEach((f) => f(wanted ?? at))
  function shown(seconds) {
    if (state.playing && seconds > at) step = step * 0.8 + Math.min(0.1, seconds - at) * 0.2
    at = seconds
    frame++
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
  const onPause = () => patch({ playing: false })
  const onSeeked = () => {
    if (wanted !== null) { const to = wanted; wanted = null; if (Math.abs(to - el.currentTime) > 0.001) { jump(to); return } }
    if (!el.requestVideoFrameCallback) shown(el.currentTime)
    tell()
  }
  const onHidden = () => { if (document.hidden) el.pause(); else nudge() }
  const on = { play: onPlay, pause: onPause, seeked: onSeeked }
  for (const k in on) el.addEventListener(k, on[k])
  canvas.addEventListener('webglcontextrestored', nudge)
  document.addEventListener('visibilitychange', onHidden)
  const sizes = new ResizeObserver(() => {
    side = Math.min(PREVIEW_MAX, Math.round(Math.max(host.clientWidth, host.clientHeight) * Math.min(2, window.devicePixelRatio || 1))) || 512
    nudge()
  })
  sizes.observe(host)
  run()
  const ready = openVideo(url, el).then(() => {
    if (dead) return
    if (Number.isFinite(el.duration)) patch({ seconds: el.duration })
    if (!frame) shown(el.currentTime)
  }).catch((e) => { if (!dead) { patch({ status: 'error' }); throw e } })

  function jump(to) { el.currentTime = to }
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
    // The look may change at any time; raw = the original
    show(next, original = false) { if (next !== edits || original !== raw) { edits = next; raw = original; nudge() } },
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
      URL.revokeObjectURL(url)
      painter?.dispose()
      el.remove()
      canvas.remove()
    },
  }
}
