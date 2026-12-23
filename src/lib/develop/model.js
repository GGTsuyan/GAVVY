// Every adjustment a photo or video can have, as plain data: no DOM, no WebGL.
// `dev` holds only what the person changed, so it stays small and a look can be swapped underneath it.
import { cleanCurve } from './curves.js'
import { effectById, fxOf, fxVal, makeLeak, ratioById } from './fx.js'
import { lookById, lookOf } from './looks.js'

export const DEVELOP_VERSION = 5
export const BANDS = ['red', 'orange', 'yellow', 'green', 'aqua', 'blue', 'purple', 'magenta']
export const ZONES = ['sh', 'mid', 'hi', 'glob']
export const CHANNELS = ['rgb', 'r', 'g', 'b']
export const CROP_RATIOS = ['orig', '1:1', '4:5', '5:4', '3:4', '4:3', '16:9', '9:16', 'free']

const c = (key, label, min, max, def = 0, step = 1, shape = false) => ({ key, label, min, max, step, default: def, shape })
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const ZONE_NAMES = { sh: 'Shadows', mid: 'Midtones', hi: 'Highlights', glob: 'Global' }

// `shape` marks settings that say how an effect looks rather than how much of it there is
// (size, feather...). A look's strength scales amounts, never shapes.
export const GROUPS = [
  { id: 'light', label: 'Light', controls: [
    c('light.exp', 'Exposure', -5, 5, 0, 0.05), c('light.con', 'Contrast', -100, 100), c('light.hi', 'Highlights', -100, 100),
    c('light.sh', 'Shadows', -100, 100), c('light.wh', 'Whites', -100, 100), c('light.bl', 'Blacks', -100, 100),
  ] },
  { id: 'color', label: 'Color', controls: [
    c('color.temp', 'Temperature', -100, 100), c('color.tint', 'Tint', -100, 100), c('color.vib', 'Vibrance', -100, 100), c('color.sat', 'Saturation', -100, 100),
  ] },
  { id: 'mix', label: 'Color Mix', controls: BANDS.flatMap((b) => [
    c(`mix.${b}.hue`, `${cap(b)} hue`, -100, 100), c(`mix.${b}.sat`, `${cap(b)} saturation`, -100, 100), c(`mix.${b}.lum`, `${cap(b)} luminance`, -100, 100),
  ]) },
  { id: 'grade', label: 'Color Grading', controls: [
    ...ZONES.flatMap((z) => [
      c(`grade.${z}.h`, `${ZONE_NAMES[z]} hue`, 0, 360, 0, 1, true), c(`grade.${z}.s`, `${ZONE_NAMES[z]} saturation`, 0, 100), c(`grade.${z}.l`, `${ZONE_NAMES[z]} luminance`, -100, 100),
    ]),
    c('grade.blend', 'Blending', 0, 100, 50, 1, true), c('grade.bal', 'Balance', -100, 100, 0, 1, true),
  ] },
  { id: 'fx', label: 'Effects', controls: [
    c('fx.tex', 'Texture', -100, 100), c('fx.cla', 'Clarity', -100, 100), c('fx.deh', 'Dehaze', -100, 100),
    c('fx.vig', 'Vignette', -100, 100), c('fx.vigMid', 'Vignette midpoint', 0, 100, 50, 1, true), c('fx.vigFeather', 'Vignette feather', 0, 100, 50, 1, true),
    c('fx.grain', 'Grain', 0, 100), c('fx.gsize', 'Grain size', 0, 100, 25, 1, true), c('fx.grough', 'Grain roughness', 0, 100, 50, 1, true),
    c('fx.fade', 'Fade', 0, 100), c('fx.bloom', 'Bloom', 0, 100), c('fx.bloomSize', 'Bloom size', 0, 100, 50, 1, true),
    c('fx.hal', 'Halation', 0, 100), c('fx.ca', 'Color fringe', 0, 100),
  ] },
  { id: 'detail', label: 'Detail', controls: [
    c('detail.sharp', 'Sharpening', 0, 150), c('detail.radius', 'Radius', 0.5, 3, 1, 0.1, true), c('detail.detail', 'Detail', 0, 100, 25, 1, true), c('detail.mask', 'Masking', 0, 100, 0, 1, true),
    c('detail.nr', 'Noise reduction', 0, 100), c('detail.cnr', 'Color noise reduction', 0, 100),
  ] },
  { id: 'optics', label: 'Optics', controls: [
    c('optics.ca', 'Chromatic aberration', -100, 100), c('optics.dist', 'Distortion', -100, 100), c('optics.vig', 'Lens vignetting', 0, 100),
  ] },
  { id: 'geo', label: 'Geometry', controls: [
    c('geo.rot', 'Rotate', 0, 270, 0, 90), c('geo.flip', 'Flip', false, true, false, null), c('geo.str', 'Straighten', -45, 45, 0, 0.1),
    c('geo.h', 'Horizontal', -100, 100), c('geo.v', 'Vertical', -100, 100), c('geo.scale', 'Scale', 50, 150, 100),
    c('geo.x', 'Offset X', -100, 100), c('geo.y', 'Offset Y', -100, 100), c('geo.aspect', 'Aspect', -100, 100),
  ] },
  { id: 'curves', label: 'Curves', controls: [] },
  { id: 'crop', label: 'Crop', controls: [] },
]
const CONTROLS = GROUPS.flatMap((g) => g.controls)
const byKey = new Map(CONTROLS.map((x) => [x.key, x]))
export const controlOf = (key) => byKey.get(key) || null

const MIX_INDEX = { hue: 0, sat: 1, lum: 2 }
const own = (o, k) => (o !== null && typeof o === 'object' && Object.hasOwn(o, k) ? o[k] : undefined)
// The value stored at 'light.exp', 'mix.red.sat' (kept as [hue, sat, lum]) or 'grade.sh.h'
const read = (dev, key) => {
  const [g, a, b] = key.split('.')
  const v = own(own(dev, g), a)
  return b === undefined ? v : own(v, g === 'mix' ? MIX_INDEX[b] : b)
}
const write = (out, key, value) => {
  const [g, a, b] = key.split('.')
  const group = (out[g] ??= {})
  if (b === undefined) group[a] = value
  else if (g === 'mix') (group[a] ??= [0, 0, 0])[MIX_INDEX[b]] = value
  else (group[a] ??= {})[b] = value
}

// A value the control can hold: right type, in range, on a step. undefined = not usable.
function fit(ctl, v) {
  if (typeof ctl.default === 'boolean') return typeof v === 'boolean' ? v : undefined
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined
  if (ctl.key === 'geo.rot') return ((Math.round(v / 90) * 90) % 360 + 360) % 360
  const n = Math.min(ctl.max, Math.max(ctl.min, v))
  return Number((Math.round(n / ctl.step) * ctl.step).toFixed(3)) + 0 // + 0 turns -0 into 0
}

// crop { ar, x, y, w, h }: the rectangle is a share of the straightened frame.
// Without a rectangle the shape alone counts: the biggest one that fits, centred.
function cleanCrop(v) {
  if (v === null || typeof v !== 'object') return null
  const out = {}
  const ar = own(v, 'ar')
  if (CROP_RATIOS.includes(ar)) out.ar = ar
  const r = ['x', 'y', 'w', 'h'].map((k) => own(v, k))
  if (r.every(Number.isFinite)) {
    const five = (n) => Math.round(n * 1e5) / 1e5
    const w = Math.min(1, Math.max(0.02, r[2])), h = Math.min(1, Math.max(0.02, r[3]))
    if (w < 0.9999 || h < 0.9999) {
      Object.assign(out, { x: five(Math.min(1 - w, Math.max(0, r[0]))), y: five(Math.min(1 - h, Math.max(0, r[1]))), w: five(w), h: five(h) })
      out.ar ??= 'free'
    }
  }
  return Object.keys(out).length ? out : null
}

// Saved data -> a safe sparse dev: known settings only, in range, defaults left out
export function clean(dev) {
  const out = {}
  for (const ctl of CONTROLS) {
    const v = fit(ctl, read(dev, ctl.key))
    if (v !== undefined && v !== ctl.default) write(out, ctl.key, v)
  }
  // A hue without any saturation still matters to the editor's colour wheel, so it's kept
  for (const ch of CHANNELS) {
    const pts = cleanCurve(own(own(dev, 'curves'), ch))
    if (pts) (out.curves ??= {})[ch] = pts
  }
  const crop = cleanCrop(own(dev, 'crop'))
  if (crop) out.crop = crop
  return out
}

function defaults() {
  const out = {}
  for (const ctl of CONTROLS) write(out, ctl.key, ctl.default)
  out.curves = { rgb: [[0, 0], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] }
  out.crop = { ar: null, x: 0, y: 0, w: 1, h: 1 } // ar null = the photo's own `ratio` decides
  return out
}
const freeze = (o) => { Object.values(o).forEach((v) => { if (v && typeof v === 'object') freeze(v) }); return Object.freeze(o) }
export const DEFAULTS = freeze(defaults())

// get(dev, 'light.exp'), get(dev, 'mix.red.sat'), get(dev, 'curves.rgb'), get(dev, 'crop')
export function get(dev, key) {
  const ctl = byKey.get(key)
  if (ctl) return fit(ctl, read(dev, key)) ?? ctl.default
  if (key === 'crop') return { ...DEFAULTS.crop, ...cleanCrop(own(dev, 'crop')) }
  const ch = key.startsWith('curves.') && key.slice(7)
  if (CHANNELS.includes(ch)) return cleanCurve(own(own(dev, 'curves'), ch)) || DEFAULTS.curves[ch]
  throw new Error(`Unknown setting: ${key}`)
}

// A new dev with one setting changed. Values equal to the default are dropped.
export function set(dev, key, value) {
  const next = structuredClone(clean(dev))
  if (key === 'crop') { delete next.crop; return clean({ ...next, crop: value }) }
  if (key.startsWith('curves.') && CHANNELS.includes(key.slice(7))) return clean({ ...next, curves: { ...next.curves, [key.slice(7)]: value } })
  const ctl = byKey.get(key)
  if (!ctl) throw new Error(`Unknown setting: ${key}`)
  const v = fit(ctl, value)
  if (v === undefined) return next
  write(next, key, v)
  return clean(next)
}

export function resetGroup(dev, id) {
  const next = clean(dev)
  delete next[id]
  return next
}

// Nothing changed at all, in one group ('light') or for one setting ('light.exp')
export function isDefault(dev, key) {
  const d = clean(dev)
  if (!key) return !Object.keys(d).length
  if (!key.includes('.')) return d[key] === undefined
  const ctl = byKey.get(key)
  return ctl ? get(d, key) === ctl.default : own(own(d, 'curves'), key.slice(7)) === undefined
}

// ---------- a look and the person's own changes, put together ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const number = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1]
const NO_TINT = [0, 0, 0]

// The camera or film's own character, eased towards "nothing" as strength drops
function resolveFilm(film = {}, k) {
  const mat = film.mat || IDENTITY
  return {
    mat: IDENTITY.map((v, i) => v + (mat[i] - v) * k),
    mono: film.mono ? k : 0,
    grey: film.mono || [0.2126, 0.7152, 0.0722],
    sh: (film.sh || NO_TINT).map((v) => v * k || 0),
    hi: (film.hi || NO_TINT).map((v) => v * k || 0),
    shoulder: (film.shoulder || 0) * k,
    skin: (film.skin || 0) * k,
    soft: (film.soft || 0) * k,
    corner: (film.corner || 0) * k,
    uneven: (film.uneven || NO_TINT).map((v) => v * k),
    noise: (film.noise || 0) * k,
    levels: film.levels || 0,
    levelsMix: film.levels ? k : 0,
    grid: film.grid || 0,
    gridMix: film.grid ? 0.75 * k : 0,
    grain: film.grain || 1,
    bleed: (film.bleed || 0) * k,
  }
}

// Two tints on the same zone add like arrows on the colour wheel
function addTints(a, b) {
  const rad = Math.PI / 180
  const x = a.s * Math.cos(a.h * rad) + b.s * Math.cos(b.h * rad), y = a.s * Math.sin(a.h * rad) + b.s * Math.sin(b.h * rad)
  return { h: (Math.atan2(y, x) / rad + 360) % 360, s: Math.min(100, Math.hypot(x, y)) }
}

// Saved effects can hold anything too
function cleanFx(edits) {
  const fx = fxOf(edits)
  const def = effectById(fx?.id)
  if (!def) return null
  const out = { id: def.id }
  for (const p of def.params) out[p.k] = clamp(number(fxVal(fx, p.k), p.d), 0, 100)
  return out
}
function cleanLeak(leak, seed) {
  const list = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite)
  if (!list(leak?.pos, 2) || !list(leak?.col, 3)) return makeLeak(seed)
  return { pos: leak.pos, col: leak.col, size: clamp(number(leak.size, 0.3), 0.05, 1), seed: number(leak.seed, 0) }
}

// ---------- what the camera was set to ----------
// cam { gain, wb }: the part of ISO and white balance that the phone's camera couldn't do itself.
//   gain: stops of amplification, with the noise that comes with it. wb: colour temperature, in mired (+ = warmer)
export const GAIN = [-2, 3], WB = [-250, 90]
export function camOf(edits) {
  const v = own(edits, 'cam')
  return { gain: clamp(number(own(v, 'gain'), 0), ...GAIN), wb: clamp(number(own(v, 'wb'), 0), ...WB) }
}
// Amplifying twice as much shows about twice the noise; less amplification calms what the look has
const gainNoise = (noise, gain) => (gain > 0 ? Math.hypot(noise, 0.03 * (2 ** gain - 1) ** 0.75) : noise * 2 ** (gain / 2))

// edits -> every value the engine needs. raw = the original with the same geometry and crop.
export function resolve(edits, raw = false) {
  const e = edits && typeof edits === 'object' ? edits : {}
  const look = raw ? lookById('none') : lookOf(e), cam = camOf(raw ? null : e)
  const k = raw ? 0 : clamp(number(e.strength, 1), 0, 1)
  const user = clean(e.dev)
  if (raw) for (const g of Object.keys(user)) if (!['geo', 'crop', 'optics'].includes(g)) delete user[g]
  if (raw && user.optics) user.optics = { dist: user.optics.dist || 0 }
  const out = {}
  for (const ctl of CONTROLS) {
    const mine = read(user, ctl.key) ?? ctl.default
    const from = read(look.dev, ctl.key)
    if (from === undefined || typeof mine === 'boolean') { write(out, ctl.key, mine); continue }
    const base = ctl.shape ? from : ctl.default + (from - ctl.default) * k
    write(out, ctl.key, clamp(base + mine - ctl.default, ctl.min, ctl.max))
  }
  const lookTints = {} // the look's own share of the grading: skin can be kept out of these
  for (const z of ZONES) {
    const a = own(own(look.dev, 'grade'), z)
    lookTints[z] = { h: a?.h || 0, s: (a?.s || 0) * k }
    if (!a?.s) continue
    Object.assign(out.grade[z], addTints(lookTints[z], { h: get(user, `grade.${z}.h`), s: get(user, `grade.${z}.s`) }))
  }
  const seed = number(e.seed, 0.5)
  const fx = raw ? null : cleanFx(e)
  const film = resolveFilm(look.film, k)
  film.noise = gainNoise(film.noise, cam.gain)
  return {
    ...out,
    cam,
    lookTints,
    curves: { look: look.dev?.curves || {}, user: user.curves || {} },
    crop: { ...DEFAULTS.crop, ...user.crop },
    ratio: ratioById(e.ratio).ar,
    film,
    strength: k,
    frame: Boolean(look.frame) && k > 0,
    out: look.out,
    q: look.q,
    creative: fx,
    leak: fx?.id === 'leak' ? cleanLeak(e.leak, seed) : null,
    stamp: Boolean(e.stamp),
    seed,
    raw,
  }
}

// What "copy settings" takes along: everything except this photo's framing and its random parts
export function copyable(edits) {
  const dev = clean(edits?.dev)
  delete dev.crop
  delete dev.geo
  const { crop, geo, seed, leak, ratio, cam, ...rest } = edits || {}
  return structuredClone({ ...rest, dev })
}

// ---------- old edits ----------
// How the old numbers map onto the new sliders (measured against the old shader)
export const OLD_GRAIN = 420 // old grain 0.1 = 42
export const OLD_VIG = -115 // old vignette 0.4 = -46
export const OLD_WARM = 52 // old warmth 1 = temperature 52

// Edits from the old renderer (version 1..4) as version 5 edits
export function upgrade(edits) {
  const e = edits && typeof edits === 'object' ? edits : {}
  if (e.renderVersion === DEVELOP_VERSION) return { ...e, dev: clean(e.dev) }
  const look = lookOf({ preset: e.preset }) // the first set of looks: what these photos were measured against
  const old = e.renderVersion >= 2 ? 0.7 : 1 // version 1 used whole stops
  let dev = {}
  if (number(e.ev, 0)) dev = set(dev, 'light.exp', e.ev * old)
  if (number(e.warm, 0)) dev = set(dev, 'color.temp', e.warm * OLD_WARM)
  // These replaced the look's own amount, so what's left is the difference
  if (Number.isFinite(e.grain)) dev = set(dev, 'fx.grain', e.grain * OLD_GRAIN - (look.dev?.fx?.grain || 0))
  if (Number.isFinite(e.vig)) dev = set(dev, 'fx.vig', e.vig * OLD_VIG - (look.dev?.fx?.vig || 0))
  const fx = fxOf(e)
  return {
    renderVersion: DEVELOP_VERSION,
    preset: look.id,
    strength: clamp(number(e.strength, 1), 0, 1),
    ratio: typeof e.ratio === 'string' ? e.ratio : '1:1',
    stamp: Boolean(e.stamp),
    seed: number(e.seed, 0.5),
    fx: fx ? { ...fx } : null,
    leak: fx?.id === 'leak' && e.leak ? structuredClone(e.leak) : null,
    dev,
  }
}

// The nearest old edits, for phones without WebGL 2: the look and basic light survive, the rest can't
export function toLegacy(edits) {
  const p = resolve({ ...edits, preset: 'none' })
  const look = lookOf(edits)
  return {
    renderVersion: 4, preset: look.near || look.id, ratio: edits?.ratio, strength: clamp(number(edits?.strength, 1), 0, 1),
    ev: (p.light.exp + p.cam.gain) / 0.7, warm: clamp((p.color.temp + p.cam.wb / 1.1) / OLD_WARM, -1, 1), grain: null, vig: null,
    fx: p.creative, leak: p.leak, stamp: p.stamp, seed: p.seed,
  }
}

// The whole frame for the crop tool: nothing cut off, and without what follows the finished photo's own edges
export const wholeOf = (p) => ({
  ...p, crop: { ...DEFAULTS.crop, ar: 'orig' }, frame: false, leak: null,
  creative: p.creative?.id === 'fish' || p.creative?.id === 'leak' ? null : p.creative,
  fx: { ...p.fx, vig: 0 }, film: { ...p.film, corner: 0, uneven: NO_TINT },
})

// ---------- caching ----------
// Short key for any JSON data (FNV-1a), e.g. to tell whether a thumbnail is still current
export function hashOf(value) {
  const s = JSON.stringify(value) ?? ''
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}
// What each cached pass of the engine depends on, besides the pass before it
export const geometryKey = (p) => JSON.stringify([p.geo, p.crop, p.ratio, p.optics, p.fx.ca, p.frame, p.creative?.id === 'fish' ? p.creative.amt : 0])
export const detailKey = (p) => JSON.stringify([p.detail, p.fx.tex, p.film.soft, p.film.corner, p.film.gridMix, p.film.grid, p.film.bleed])
