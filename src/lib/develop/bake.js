// Turns slider values into what the shader reads: one colour matrix and a small lookup table.
// Everything here is worked out once per change, so the shader has less to do for each pixel.
import { curveFn, isLinear } from './curves.js'
import { BANDS, CHANNELS } from './model.js'

const clamp01 = (v) => Math.min(1, Math.max(0, v))
export const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
export const toGamma = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)

// linear sRGB -> OKLab (a colour space where equal steps look equal)
export function okLab(r, g, b) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}

// ---------- white balance, exposure and film colours: one matrix ----------
const mul = (a, b) => a.map((_, i) => { const r = i - i % 3, c = i % 3; return a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6] })
const RGB_XYZ = [0.4124564, 0.3575761, 0.1804375, 0.2126729, 0.7151522, 0.072175, 0.0193339, 0.119192, 0.9503041]
const XYZ_RGB = [3.2404542, -1.5371385, -0.4985314, -0.969266, 1.8760108, 0.041556, 0.0556434, -0.2040259, 1.0572252]
const BRADFORD = [0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296]
const BRADFORD_INV = [0.9869929, -0.1470543, 0.1599627, 0.4323053, 0.5183603, 0.0492912, -0.0085287, 0.0400428, 0.9684867]

// The colour of a glowing body at a temperature (Kang et al. 2002), in CIE 1960 u, v
function glowing(mired) {
  const t = 1e6 / mired
  const x = t < 4000
    ? -0.2661239e9 / t ** 3 - 0.2343589e6 / t ** 2 + 0.8776956e3 / t + 0.17991
    : -3.0258469e9 / t ** 3 + 2.1070379e6 / t ** 2 + 0.2226347e3 / t + 0.24039
  const y = t < 4000
    ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867
    : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483
  const d = -2 * x + 12 * y + 3
  return [4 * x / d, 6 * y / d]
}
// ...moved square to that line, towards green (+) or magenta (-), as XYZ
function whiteAt(mired, green) {
  const [u0, v0] = glowing(mired), [u1, v1] = glowing(mired + 5)
  const len = Math.hypot(u1 - u0, v1 - v0)
  const u = u0 - (v1 - v0) / len * green, v = v0 + (u1 - u0) / len * green
  const e = 2 * u - 8 * v + 4
  const x = 3 * u / e, y = 2 * v / e
  return [x / y, 1, (1 - x - y) / y]
}
const DAY = 1e6 / 6504
// Bradford adaptation: the same thing camera software does when you change the white balance
// mired: how much warmer (+) or cooler (-) the camera was set by hand, on top of the slider
export function whiteBalance(temp, tint, mired = 0) {
  const set = mired ? shiftedWhite(mired) : null
  if (set && !temp && !tint) return set
  if (!temp && !tint) return [1, 0, 0, 0, 1, 0, 0, 0, 1]
  const cone = (w) => [0, 3, 6].map((i) => BRADFORD[i] * w[0] + BRADFORD[i + 1] * w[1] + BRADFORD[i + 2] * w[2])
  const from = cone(whiteAt(DAY, 0)), to = cone(whiteAt(DAY + temp / 100 * (temp > 0 ? 120 : 85), -tint / 100 * 0.02))
  const scale = [to[0] / from[0], 0, 0, 0, to[1] / from[1], 0, 0, 0, to[2] / from[2]]
  const own = mul(XYZ_RGB, mul(BRADFORD_INV, mul(scale, mul(BRADFORD, RGB_XYZ))))
  return set ? mul(own, set) : own
}
// Set for warm light = the picture gets cooler, by as much as that light is warmer than daylight. And the other way round.
function shiftedWhite(mired) {
  const cone = (w) => [0, 3, 6].map((i) => BRADFORD[i] * w[0] + BRADFORD[i + 1] * w[1] + BRADFORD[i + 2] * w[2])
  const day = cone(whiteAt(DAY, 0)), lamp = cone(whiteAt(DAY + Math.abs(mired), 0))
  const [from, to] = mired > 0 ? [day, lamp] : [lamp, day]
  return mul(XYZ_RGB, mul(BRADFORD_INV, mul([to[0] / from[0], 0, 0, 0, to[1] / from[1], 0, 0, 0, to[2] / from[2]], mul(BRADFORD, RGB_XYZ))))
}

// ---------- tone ----------
export const SHOULDER = 1.5
// Eases 0..peak into 0..1: untouched near black, smooth towards white. peak 1 = no change.
const ease = (x, peak, n) => x / (1 + x ** n * (1 - peak ** -n)) ** (1 / n)
const PIVOT = toGamma(0.18) // middle grey stays put when contrast changes

function contrast(x, c) {
  if (c > 0) {
    const g = 1 + 0.8 * c
    return x < PIVOT ? PIVOT * (x / PIVOT) ** g : 1 - (1 - PIVOT) * ((1 - x) / (1 - PIVOT)) ** g
  }
  return x + c * 1.9 * x * (1 - x) * (x - PIVOT)
}
// Whites moves the bright end and blacks the dark end. Both ease in, so detail is squeezed, not cut off.
const whites = (x, w) => (w > 0 ? ease(x + 0.35 * w * x ** 4, 1 + 0.35 * w, 6) : x + 0.2 * w * x ** 3)
const blacks = (x, b) => (b < 0 ? 1 - ease(1 - x - 0.35 * b * (1 - x) ** 4, 1 - 0.35 * b, 6) : x + b * (1 - x) ** 6 * (0.05 + 1.2 * x))
const fade = (x, f) => x + 0.25 * f * (1 - x) ** 2
const lerpFn = (points, k) => { const f = curveFn(points); return k >= 1 ? f : (x) => x + (f(x) - x) * k }

// ---------- colour mixer ----------
const NAMED = { red: [1, 0, 0], orange: [1, 0.5, 0], yellow: [1, 1, 0], green: [0, 1, 0], aqua: [0, 1, 1], blue: [0, 0, 1], purple: [0.5, 0, 1], magenta: [1, 0, 1] }
const hueOf = ([, a, b]) => ((Math.atan2(b, a) / (2 * Math.PI)) + 1) % 1
export const BAND_HUES = BANDS.map((b) => hueOf(okLab(...NAMED[b].map(toLinear)))) // 0..1, rising from red to magenta
const smooth = (t) => t * t * (3 - 2 * t)

// Which two bands a hue belongs to, and how much to the second one. The two shares always sum to 1.
export function bandsAt(hue) {
  const n = BAND_HUES.length
  let i = n - 1
  for (let j = 0; j < n; j++) if (hue >= BAND_HUES[j]) i = j
  if (hue < BAND_HUES[0]) i = n - 1
  const j = (i + 1) % n
  const gap = (BAND_HUES[j] - BAND_HUES[i] + 1) % 1
  return { i, j, t: smooth(clamp01(((hue - BAND_HUES[i] + 1) % 1) / gap)), gap }
}
const gapAfter = (i) => (BAND_HUES[(i + 1) % 8] - BAND_HUES[i] + 1) % 1
// Full hue slider = most of the way to the neighbouring colour
const hueShift = (i, v) => (v > 0 ? v * gapAfter(i) : v * gapAfter((i + 7) % 8)) * 0.6

// Brightness is what the eye notices first: its bands overlap more, so two nearly equal hues
// in one face never end up far apart. (Averages the row over 12 degrees each way, three times.)
function soften(table) {
  const span = Math.round(LUT * 12 / 360), row = new Float32Array(LUT)
  for (let round = 0; round < 3; round++) {
    let sum = 0
    for (let i = -span; i <= span; i++) sum += table[(LUT + (i + LUT) % LUT) * 4 + 2]
    for (let i = 0; i < LUT; i++) {
      row[i] = sum / (2 * span + 1)
      sum += table[(LUT + (i + span + 1) % LUT) * 4 + 2] - table[(LUT + (i - span + LUT) % LUT) * 4 + 2]
    }
    for (let i = 0; i < LUT; i++) table[(LUT + i) * 4 + 2] = row[i]
  }
}

// ---------- colour grading ----------
// The colour wheel's hue as a direction in OKLab
function tintOf({ h, s }) {
  const at = (n) => { const k = (n + h / 60) % 6; return 1 - Math.max(0, Math.min(k, 4 - k, 1)) }
  const [, a, b] = okLab(toLinear(at(5)), toLinear(at(3)), toLinear(at(1)))
  const len = Math.hypot(a, b) || 1
  const k = s / 100 * 0.13 / len
  return [a * k, b * k]
}
const step = (a, b, x) => smooth(clamp01((x - a) / (b - a)))
// How much a tone (0 black .. 1 white) belongs to shadows, midtones and highlights: sums to 1
export function zonesAt(x, blend, bal) {
  const t = clamp01(x) ** (2 ** (-bal / 100)) // balance + = more of the picture counts as highlights
  const w = 0.05 + 0.28 * blend / 100
  const sh = 1 - step(0.33 - w, 0.33 + w, t), hi = step(0.67 - w, 0.67 + w, t)
  return [sh, 1 - sh - hi, hi]
}

// ---------- the table ----------
// Four rows of RGBA: 0 tone (r, g, b curves + the shared curve), 1 mixer by hue
// (turn, saturation x, luminance), 2 grading by lightness (a, b, new lightness), 3 the look's part of that grading
// (four rows keep every row's centre on an exact number, so rows never bleed into each other).
export const LUT = 1024
export function bake(p, table = new Float32Array(LUT * 4 * 4)) {
  const { light, film, strength } = p
  const last = LUT - 1

  // Order: whites, blacks, contrast, the look's curves, then the person's own
  const look = {}, user = {}
  for (const ch of CHANNELS) {
    look[ch] = p.curves.look[ch] && !isLinear(p.curves.look[ch]) && strength > 0 ? lerpFn(p.curves.look[ch], strength) : null
    user[ch] = isLinear(p.curves.user[ch]) ? null : curveFn(p.curves.user[ch])
  }
  const toned = film.sh.some(Boolean) || film.hi.some(Boolean) || film.shoulder > 0
  const master = Boolean(light.wh || light.bl || light.con || p.fx.fade || look.rgb || user.rgb)
  const channels = Boolean(toned || ['r', 'g', 'b'].some((ch) => look[ch] || user[ch]))
  if (master || channels) for (let i = 0; i < LUT; i++) {
    const x = i / last
    let v = x
    if (light.wh) v = whites(v, light.wh / 100)
    if (light.bl) v = blacks(v, light.bl / 100)
    if (light.con) v = contrast(clamp01(v), light.con / 100)
    if (look.rgb) v = look.rgb(clamp01(v))
    if (user.rgb) v = user.rgb(clamp01(v))
    if (p.fx.fade) v = fade(clamp01(v), p.fx.fade / 100)
    table[i * 4 + 3] = clamp01(v)
    for (let n = 0; n < 3; n++) {
      const ch = 'rgb'[n]
      let y = x
      if (toned) {
        const over = Math.max(0, x - 0.66)
        y = Math.min(x, 0.66) + over / (1 + over * film.shoulder)
        y += film.sh[n] * (1 - x) ** 2 + film.hi[n] * x * x
      }
      if (look[ch]) y = look[ch](clamp01(y))
      if (user[ch]) y = user[ch](clamp01(y))
      table[i * 4 + n] = clamp01(y)
    }
  }

  const mixer = BANDS.some((b) => p.mix[b].some(Boolean))
  if (mixer) for (let i = 0; i < LUT; i++) {
    const { i: a, j: b, t } = bandsAt((i / last) % 1)
    const m = p.mix[BANDS[a]], n = p.mix[BANDS[b]], o = (LUT + i) * 4
    table[o] = (hueShift(a, m[0] / 100) * (1 - t) + hueShift(b, n[0] / 100) * t) * 2 * Math.PI
    table[o + 1] = 1 + (m[1] * (1 - t) + n[1] * t) / 100
    table[o + 2] = (m[2] * (1 - t) + n[2] * t) / 100
  }
  if (mixer) soften(table)

  const { sh, mid, hi, glob, blend, bal } = p.grade
  const grading = [sh, mid, hi, glob].some((z) => z.s || z.l)
  if (grading) {
    const tints = [sh, mid, hi].map(tintOf), all = tintOf(glob)
    const looks = ['sh', 'mid', 'hi', 'glob'].map((z) => tintOf(p.lookTints[z]))
    const change = new Float32Array(LUT)
    let steepest = 0
    for (let i = 0; i < LUT; i++) {
      const L = i / last, x = toGamma(L ** 3), o = (LUT * 2 + i) * 4
      const w = zonesAt(x, blend, bal)
      table[o] = tints[0][0] * w[0] + tints[1][0] * w[1] + tints[2][0] * w[2] + all[0]
      table[o + 1] = tints[0][1] * w[0] + tints[1][1] * w[1] + tints[2][1] * w[2] + all[1]
      for (let n = 0; n < 2; n++) table[o + LUT * 4 + n] = looks[0][n] * w[0] + looks[1][n] * w[1] + looks[2][n] * w[2] + looks[3][n]
      // Brightness always blends as widely as it can, or edges between zones would show
      const s = zonesAt(x, 100, bal)
      const lum = (sh.l * s[0] + mid.l * s[1] + hi.l * s[2] + glob.l) / 100
      change[i] = lum * (lum > 0 ? 0.3 * (1 - L) : 0.36 * L)
      if (i) steepest = Math.max(steepest, (change[i - 1] - change[i]) * last)
    }
    // Opposite zones can fight: hold back rather than let tones merge or swap places
    const k = Math.min(1, 0.72 / (steepest || 1))
    for (let i = 0; i < LUT; i++) table[(LUT * 2 + i) * 4 + 2] = clamp01(i / last + change[i] * k)
  }

  const matrix = mul(film.mat, whiteBalance(p.color.temp, p.color.tint, p.cam?.wb)).map((v) => v * 2 ** (light.exp + (p.cam?.gain || 0)))
  const peak = Math.max(1, ...[0, 3, 6].map((r) => matrix[r] + matrix[r + 1] + matrix[r + 2]))
  // what a neutral grey gains, so tone maps made from the source can follow along
  const gain = [0.2126, 0.7152, 0.0722].reduce((n, k, r) => n + k * (matrix[r * 3] + matrix[r * 3 + 1] + matrix[r * 3 + 2]), 0)
  return { table, matrix, squeeze: peak > 1.0001 ? 1 - peak ** -SHOULDER : 0, gain, master, channels, mixer, grading }
}
