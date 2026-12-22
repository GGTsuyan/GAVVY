// Exposure for the live camera, in stops: maths and timing only.
//   ev    the brightness asked for
//   base  what tapping the picture measured (0 = nothing measured); sliding moves ev around it
//   shown on its way to ev
// The camera's own compensation takes over what it can once the finger rests; the picture engine does the rest.
import { toLinear } from './develop/bake.js'

const EV_MAX = 3
export const SLIDE = 2 // stops the sun can be moved up or down
const SETTLE = 150
const GREY = 0.18
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => toLinear(i / 255))
// Average light of RGBA pixels, 0..1
export function averageLight(data) {
  let sum = 0
  for (let i = 0; i < data.length; i += 4) sum += 0.2126 * LINEAR[data[i]] + 0.7152 * LINEAR[data[i + 1]] + 0.0722 * LINEAR[data[i + 2]]
  return sum / (data.length / 4)
}
// Stops that bring this light towards middle grey. Not all the way: night stays dark and snow stays bright.
export const meter = (light) => clamp(0.6 * Math.log2(GREY / Math.max(light, 0.002)), -1.5, 1.5)

// request(ev): asks the camera, and resolves with what it says it has now
export function createExposure({ request }) {
  let range = null, ev = 0, base = 0, shown = 0, own = 0, asked = 0, ownShown = 0
  let pace = 20, touched = -1e9, last = 0, busy = false, session = 0
  const fit = (v) => { const s = range.step > 0 ? range.step : 0; return clamp(s ? range.min + Math.round((v - range.min) / s) * s : v, range.min, range.max) }
  return {
    // A new camera: starts even
    open(from, r) {
      session++
      range = r
      own = ownShown = asked = from
      ev = base = 0
      shown = from
      busy = false
      pace = 60
    },
    set(value, now) { ev = clamp(value, Math.max(-EV_MAX, base - SLIDE), Math.min(EV_MAX, base + SLIDE)); touched = now; pace = 20 },
    // What a tap measured. It eases in, like on a phone.
    aim(value, now) { ev = base = clamp(value, -EV_MAX, EV_MAX); touched = now; pace = 60 },
    jump() { shown = ev },
    step(now) {
      const dt = clamp(now - last, 0, 100)
      last = now
      shown = Math.abs(shown - ev) < 0.02 ? ev : ev + (shown - ev) * Math.exp(-dt / pace)
      // The camera needs a few frames to get brighter or darker, so the picture hands over gradually
      ownShown = Math.abs(ownShown - own) < 0.02 ? own : own + (ownShown - own) * Math.exp(-dt / 90)
      const to = range && now - touched >= SETTLE ? fit(ev) : asked
      if (!busy && Math.abs(to - asked) > 0.01) {
        const mine = session
        busy = true
        asked = to
        request(to).catch(() => own).then((got) => { if (mine === session) { own = got; busy = false } })
      }
      return busy || shown !== ev || ownShown !== own || (range !== null && now - touched < SETTLE + 50)
    },
    get ev() { return ev },
    get base() { return base },
    get shown() { return shown },
    get rest() { return shown - ownShown }, // for the picture engine
    get own() { return Boolean(range) },
    get applied() { return own },
  }
}
