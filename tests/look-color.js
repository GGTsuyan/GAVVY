// The colour part of the engine's develop shader for one flat patch, in plain JavaScript, so looks
// can be measured without a graphics chip. Keep in step with DEVELOP in shaders.js.
// Left out: everything that depends on the place in the picture (vignette, grain, glow, fog, detail, dehaze).
import { LUT, bake, okLab, toGamma, toLinear } from '../src/lib/develop/bake.js'
import { resolve } from '../src/lib/develop/model.js'

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const mix = (a, b, t) => a + (b - a) * t
const step = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const squeeze = (x, k) => x / (1 + Math.max(x, 0) ** 1.5 * k) ** (1 / 1.5)
const fromLab = ([L, a, b]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
}
const skinLike = (h, C) => Math.exp(-(((h - 53) / 24) ** 2)) * (1 - step(0.13, 0.2, C))
// Moves the strongest and weakest channel with f and keeps the middle one in proportion
const byEnds = (c, f) => { const lo = Math.min(...c), hi = Math.max(...c), a = f(lo), b = f(hi); return c.map((v) => a + (v - lo) * ((b - a) / Math.max(hi - lo, 1e-6))) }

// edits -> a function from [r, g, b] (0..255) to [r, g, b] (0..255)
export function developer(edits) {
  const p = resolve(edits), { table, matrix, squeeze: k, gain, master, channels, mixer, grading } = bake(p)
  const { light, film } = p
  const read = (x, row, ch) => { const at = clamp01(x) * (LUT - 1), i = Math.floor(at), j = Math.min(LUT - 1, i + 1); return mix(table[(row * LUT + i) * 4 + ch], table[(row * LUT + j) * 4 + ch], at - i) }
  const mixLight = (L, a, b) => {
    const C = Math.hypot(a, b), hue = (Math.atan2(b, a) / 2 / Math.PI + 1) % 1
    const lum = read(hue, 1, 2) * step(-0.02, 0.13, C) * step(0, 0.02, C)
    return lum * (lum > 0 ? 0.48 * (1 - L) : 0.4 * L)
  }
  const color = (rgb, spared) => {
    const lab = okLab(...rgb)
    let C = Math.hypot(lab[1], lab[2]), h = Math.atan2(lab[2], lab[1]), L = lab[0]
    const hue = (h / 2 / Math.PI + 1) % 1
    if (mixer) {
      const on = step(0.012, 0.06, C)
      L += mixLight(...lab) * (1 - film.mono)
      h += read(hue, 1, 0) * on
      C *= mix(1, read(hue, 1, 1), on)
    }
    const vib = p.color.vib / 100, skin = skinLike(hue * 360, C)
    if (vib) {
      const room = 1 / (1 + C * C * 60)
      C *= 1 + vib * (vib > 0 ? 1.25 * room * step(0, 0.025, C) : 0.45 + 0.4 * room) * (1 - 0.7 * skin)
    }
    C *= 1 + p.color.sat / 100
    let a = Math.cos(h) * C, b = Math.sin(h) * C
    if (grading) { a += read(L, 2, 0) - read(L, 3, 0) * spared; b += read(L, 2, 1) - read(L, 3, 1) * spared; L = read(L, 2, 2) }
    const fits = (t) => fromLab([L, a * t, b * t]).every((v) => v >= -1e-4 && v <= 1.0001)
    let lo = 0, hi = 1
    if (fits(1)) lo = 1
    else for (let i = 0; i < 8; i++) { const t = (lo + hi) / 2; if (fits(t)) lo = t; else hi = t }
    return fromLab([L, a * lo, b * lo]).map(clamp01)
  }
  const follow = (l) => toGamma(squeeze(toLinear(l) * gain, k))
  return (rgb) => {
    let c = rgb.map((v) => v / 255)
    const src = labOf(rgb), spared = film.skin * skinLike(src.h, src.C) * step(0.008, 0.024, src.C)
    const b = follow(luma(c)), lin = c.map(toLinear)
    c = [0, 3, 6].map((r) => Math.max(0, matrix[r] * lin[0] + matrix[r + 1] * lin[1] + matrix[r + 2] * lin[2]))
    if (film.mono) {
      let g = film.grey.reduce((n, w, i) => n + w * c[i], 0)
      if (mixer) { const [, x, y] = okLab(...c), L = Math.cbrt(g); g = (L + mixLight(L, x, y)) ** 3 }
      c = c.map((v) => mix(v, g, film.mono))
    }
    c = byEnds(c, (v) => squeeze(v, k)).map(toGamma)
    const sh = light.sh / 100, hi = light.hi / 100
    if (sh || hi) {
      const d = 1 - Math.min(1, b + (sh > 0 ? 0.6 * (Math.max(...c) - luma(c)) : 0))
      const lift = 1 + sh * (sh > 0 ? 1.6 : 0.85) * d ** 3 + (hi > 0 ? hi * 1.6 * b * b * (1 - b) : hi * 1.1 * b * b * (1.04 - b))
      c = c.map((v) => v * lift)
      if (sh > 0 && lift > 1) { const l = luma(c); c = c.map((v) => mix(l, v, lift ** -0.35)) }
      const m = Math.max(...c)
      if (m > 1) c = c.map((v) => mix(v / m, 1, 1 - 1 / m))
    }
    if (master) c = byEnds(c, (v) => read(v, 0, 3))
    if (channels) c = c.map((v, i) => read(v, 0, i))
    if (mixer || grading || p.color.vib || p.color.sat) c = color(c.map(toLinear), spared).map(toGamma)
    return c.map((v) => clamp01(v) * 255)
  }
}

export const labOf = (rgb) => { const [L, a, b] = okLab(...rgb.map((v) => toLinear(v / 255))); return { L, a, b, C: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 } }

// Skin from very light to very deep, each in weak, normal and strong light
export const SKIN = { 'very light': [244, 214, 196], light: [229, 188, 162], medium: [204, 153, 120], tan: [172, 121, 88], brown: [128, 84, 60], deep: [92, 58, 43], 'very deep': [62, 40, 32] }
export const atLight = (rgb, stops) => rgb.map((v) => { const x = toLinear(v / 255) * 2 ** stops; return Math.min(255, 255 * toGamma(squeeze(x, stops > 0 ? 1 - 2 ** (-1.5 * stops) : 0))) })
export const LIGHTS = [-1.3, 0, 0.7]
export const GREYS = Array.from({ length: 16 }, (_, i) => Array(3).fill(i * 17))
export const PRIMARIES = { red: [205, 45, 40], orange: [230, 130, 40], yellow: [235, 205, 60], green: [70, 150, 70], aqua: [70, 180, 185], blue: [45, 85, 175], purple: [115, 70, 160], magenta: [200, 75, 150] }
export const CHART = [...Object.values(SKIN).flatMap((c) => LIGHTS.map((s) => atLight(c, s))), ...GREYS, ...Object.values(PRIMARIES)]
