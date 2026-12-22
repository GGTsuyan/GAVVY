// Zoom for the live camera: timing and maths only, no DOM and no camera, so it can be tested on its own.
//   goal   what was asked for
//   shown  what's on screen: follows the goal smoothly
//   field  what the frames coming in show (the phone's own zoom)
// shown / field is cropped out of the picture. The crop does the moving, frame by frame; the phone's own zoom
// is brought in once the fingers rest (sharper), or right away when the lens has to get wider.
export const MAX_ZOOM = 5
const RAMP = 250 // ms, for a tap on a zoom button
const FOLLOW = 30 // ms, how closely the picture follows the fingers
const SETTLE = 120 // ms without a change before the phone's zoom is set
const LATE = 250 // ms after which a zoom that didn't show in the picture is taken as done

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const near = (a, b, by = 0.01) => Math.abs(a / b - 1) < by
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2)

// request(zoom): asks the phone. read(): the zoom it says it has.
// onStuck(wanted): the phone doesn't do what it's asked
export function createZoom({ request, read, onStuck = () => {} }) {
  let range = null, min = 1, max = MAX_ZOOM
  let goal = 1, shown = 1, field = 1, asked = 1
  let ramp = null, touched = -1e9, last = 0
  let waiting = null // { to, done, seen, at }: asked for and not finished yet
  let misses = 0, session = 0, held = false

  // A new camera. own: what the phone's zoom can do, or null. wide: how far out can be reached by any lens.
  function open(own, { wide = own?.min ?? 1, at = goal } = {}) {
    session++
    waiting = ramp = null
    misses = 0
    range = own
    field = asked = read()
    min = Math.min(1, wide)
    max = Math.max(MAX_ZOOM, Math.min(10, own?.max || 0))
    goal = clamp(at, min, max)
    shown = Math.max(goal, field)
  }
  function set(value, now, smooth = false) {
    const to = clamp(value, min, max)
    touched = now
    ramp = smooth ? { from: shown, to, at: now } : null
    if (!smooth) goal = to
  }
  function hold(on, now) { held = on; touched = now }
  // What the phone's zoom should be now
  function target(now) {
    if (!range) return asked
    if (!ramp && !held && now - touched >= SETTLE) return clamp(goal, range.min, range.max)
    if (goal >= asked * 0.999) return asked
    // Zooming out past what the lens shows: go wide enough that the crop can do the rest
    return clamp(goal >= 1 ? 1 : range.min, range.min, range.max)
  }
  async function send(to) {
    const mine = session
    asked = to
    waiting = { to, done: false, seen: false, at: 0 }
    try { await request(to) } catch { /* read() tells what became of it */ }
    if (mine === session) waiting.done = true
  }
  function finish() {
    const { to } = waiting
    waiting = null
    field = asked = read()
    if (near(field, to, 0.05)) { misses = 0; return }
    if (++misses < 2) return // once can be bad luck
    // It doesn't do what it's asked: work with what it does show
    const wanted = ramp?.to ?? goal
    range = ramp = null
    min = Math.min(1, field)
    goal = Math.max(goal, field)
    onStuck(wanted)
  }
  // Moves on to `now`. changed: this frame was seen to show the zoom that's being waited for.
  // Returns true while there's more to come.
  function step(now, changed = false) {
    const dt = clamp(now - last, 0, 100)
    last = now
    if (ramp) {
      const t = clamp((now - ramp.at) / RAMP, 0, 1)
      goal = t === 1 ? ramp.to : ramp.from * (ramp.to / ramp.from) ** ease(t)
      if (t === 1) { ramp = null; touched = now }
    }
    if (waiting) {
      if (changed && !waiting.seen) { waiting.seen = true; field = waiting.to }
      if (waiting.done) {
        waiting.at ||= now
        if (waiting.seen || now - waiting.at > LATE) finish()
      }
    }
    const to = Math.max(goal, field)
    shown = near(shown, to, 0.002) ? to : shown * (to / shown) ** (1 - Math.exp(-dt / FOLLOW))
    shown = Math.max(shown, field)
    if (!waiting) { const t = target(now); if (!near(t, asked)) send(t) }
    return Boolean(ramp || waiting || shown !== to || (range && !held && now - touched < SETTLE + 50))
  }
  return {
    open, set, hold, step,
    // Straight to the end, for people who don't want movement
    jump(value, now) { set(value, now); shown = Math.max(goal, field) },
    get shown() { return shown },
    get crop() { return Math.max(1, shown / field) },
    get goal() { return ramp?.to ?? goal },
    get min() { return min },
    get max() { return max },
    get field() { return field },
    get own() { return Boolean(range) },
    get ownMin() { return range ? range.min : field },
    // How much closer the next frames will be, while waiting for them
    get expecting() { return waiting && !waiting.seen ? waiting.to / field : null },
  }
}

// ---------- seeing a zoom in the picture ----------
// The phone says "done" a few frames before or after the picture changes. Taking the crop away at the wrong
// moment makes the picture jump, so small grey copies of the frames are compared: does the new one look like
// the old one, or like the old one zoomed by `ratio`?
export const LOOK_W = 64, LOOK_H = 36
function at(p, x, y) {
  const cx = clamp(x, 0, LOOK_W - 1.001), cy = clamp(y, 0, LOOK_H - 1.001)
  const i = Math.floor(cx), j = Math.floor(cy), fx = cx - i, fy = cy - j, o = j * LOOK_W + i
  return (p[o] * (1 - fx) + p[o + 1] * fx) * (1 - fy) + (p[o + LOOK_W] * (1 - fx) + p[o + LOOK_W + 1] * fx) * fy
}
export function zoomArrived(before, after, ratio) {
  const mx = (LOOK_W - 1) / 2, my = (LOOK_H - 1) / 2
  const share = Math.min(ratio, 1 / ratio)
  let same = 0, zoomed = 0
  for (let y = -my; y <= my; y++) for (let x = -mx; x <= mx; x++) {
    const small = [mx + x * share, my + y * share]
    const big = [mx + x, my + y]
    same += Math.abs(at(before, ...big) - at(after, ...big))
    zoomed += ratio > 1 ? Math.abs(at(before, ...small) - at(after, ...big)) : Math.abs(at(before, ...big) - at(after, ...small))
  }
  return zoomed < same
}
