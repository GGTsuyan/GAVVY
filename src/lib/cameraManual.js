// ISO, shutter speed and white balance set by hand: the scales, and who does what.
// The phone's camera does what the browser really lets us set. iPhones allow none of the three (only holding the
// white balance still), so there the picture engine does them, on the real frames of the camera:
//   ISO            amplifies the picture in linear light, with the noise that comes with it. 200 = as the phone has it.
//   shutter        adds up frames for that long (lib/frameStack.js), so what moves blurs. Only slower, never faster.
//   white balance  a real change of the colour temperature. 5500 K = as the phone sees it.
export const ISO_BASE = 200, WB_BASE = 5500
const ISOS = [50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600]
const FAST = [1 / 4000, 1 / 2000, 1 / 1000, 1 / 500, 1 / 250, 1 / 125, 1 / 60, 1 / 30]
const SLOW = [1 / 15, 1 / 8, 1 / 4, 1 / 2, 1, 2]
export const WB_MIN = 2500, WB_MAX = 10000, WB_STEP = 100

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const mired = (k) => 1e6 / k
export const AUTO = Object.freeze({ iso: null, time: null, wb: null })
export const isAuto = (m) => m.iso === null && m.time === null && m.wb === null

// hw: what this camera can do itself { iso, time (seconds), wb }: { min, max } each, or null
export const isoStops = (hw) => (hw?.iso ? ISOS.filter((v) => v >= hw.iso.min && v <= hw.iso.max) : ISOS)
// slow: frames can be added up here
export const timeStops = (hw, slow) => [...(hw?.time ? FAST.filter((t) => t >= hw.time.min * 0.99 && t <= hw.time.max * 1.01) : []), ...(slow ? SLOW : [])]

// What the camera is asked for (`ask`), and what's left for the picture: gain in stops, wb in mired, stack in seconds
export function plan(manual, hw, now = {}) {
  const { iso, time, wb } = manual, ask = {}
  let gain = 0, shift = 0
  const long = time !== null && time >= 1 / 16
  if (hw?.iso && hw.time && (iso !== null || (time !== null && !long))) {
    // By hand means both by hand: the one left on auto stays where the camera had it
    ask.exposureMode = 'manual'
    ask.iso = clamp(iso ?? now.iso ?? ISO_BASE, hw.iso.min, hw.iso.max)
    ask.exposureTime = clamp(time !== null && !long ? time : now.time ?? 1 / 60, hw.time.min, hw.time.max) * 1e4 // in 0.1 ms
  } else if (iso !== null) gain = Math.log2(iso / ISO_BASE)
  if (wb !== null) {
    const own = hw?.wb ? clamp(wb, hw.wb.min, hw.wb.max) : WB_BASE
    if (hw?.wb) ask.colorTemperature = own
    shift = mired(own) - mired(wb)
  }
  return { ask, gain, wb: shift + 0, stack: long ? time : 0 }
}

export const timeLabel = (t) => (t >= 1 ? `${t}s` : `1/${Math.round(1 / t)}`)
