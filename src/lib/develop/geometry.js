// Where every point of the finished picture comes from in the source. Pure maths, shared by the
// engine (as shader uniforms) and by anything that needs to place things on the picture.

// The part of a sw x sh source that a photo of shape `ar` shows (centred)
const centred = (sw, sh, ar) => {
  const w = sw / sh > ar ? sh * ar : sw, h = sw / sh > ar ? sh : sw / ar
  return { x: (sw - w) / 2, y: (sh - h) / 2, w, h }
}
const sizeFor = (long, ar) => {
  const r = (v) => Math.max(1, Math.round(v))
  return ar >= 1 ? { w: r(long), h: r(long / ar) } : { w: r(long * ar), h: r(long) }
}

// The picture after the quarter turns, before anything is cropped
export const frameSize = (rot, sw, sh) => (rot % 180 ? { w: sh, h: sw } : { w: sw, h: sh })

// Polaroid border, as a share of the whole picture's width
const BORDER = 0.055, BOTTOM = 0.2

const RATIO = { '1:1': 1, '4:5': 4 / 5, '5:4': 5 / 4, '3:4': 3 / 4, '4:3': 4 / 3, '16:9': 16 / 9, '9:16': 9 / 16 }

// Sizes for one drawing: { w, h } of the canvas, `inner` where the photo sits on it (whole pixels),
// `rect` which part of the frame it shows, and `natural`: the longest side at the source's own size.
export function layoutOf(p, sw, sh, long) {
  const frame = frameSize(p.geo.rot, sw, sh)
  const { crop } = p
  const chosen = crop.w < 1 || crop.h < 1
  let rect = null, ar = p.ratio
  if (chosen) rect = { x: crop.x * frame.w, y: crop.y * frame.h, w: crop.w * frame.w, h: crop.h * frame.h }
  else if (crop.ar) rect = centred(frame.w, frame.h, RATIO[crop.ar] || frame.w / frame.h)
  if (rect) ar = rect.w / rect.h
  let full = 1 // how much longer the canvas is than the photo on it
  let photoAr = ar
  if (p.frame) {
    // A crop the person drew is kept whole: the border grows around it instead of cutting into it
    if (rect) ar = 1 / ((1 - 2 * BORDER) / photoAr + BORDER + BOTTOM)
    else photoAr = (1 - 2 * BORDER) / (1 / ar - BORDER - BOTTOM)
    full = Math.max(1, 1 / ar) / ((1 - 2 * BORDER) * Math.max(1, 1 / photoAr))
  }
  rect ??= centred(frame.w, frame.h, photoAr)
  // Whole source pixels, so an untouched photo at its own size is copied exactly
  const w = Math.max(1, Math.round(rect.w)), h = Math.max(1, Math.round(rect.h))
  rect = { x: Math.min(frame.w - w, Math.max(0, Math.round(rect.x))), y: Math.min(frame.h - h, Math.max(0, Math.round(rect.y))), w, h }
  const natural = Math.round(Math.max(rect.w, rect.h) * full)
  if (!p.frame) {
    const size = long === natural ? { w, h } : sizeFor(long, ar)
    return { ...size, inner: { x: 0, y: 0, ...size }, rect, frame, natural }
  }
  const size = sizeFor(long, ar)
  const b = Math.round(BORDER * size.w)
  const inner = { x: b, y: b, w: Math.max(1, size.w - 2 * b), h: Math.max(1, size.h - b - Math.round(BOTTOM * size.w)) }
  return { ...size, inner, rect, frame, natural }
}

const mul = (a, b) => {
  const o = new Array(9)
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]
  return o
}

// The mapping, in three steps (rows first in every matrix):
//   h: photo point (0..1, top-left) -> lens plane, centred, half-diagonal = 1 (straighten, perspective, zoom)
//   dist: bend along the radius
//   s: lens plane -> source point, with the quarter turns and the flip, and what the camera itself did under all that:
//      its digital zoom and mirror. Those go about the middle of the source, so a crop or a turn made later sits on
//      top of what the camera showed.
// fit: false leaves out the zoom that hides empty corners, for the crop tool and its checks.
export function mappingOf(p, layout, { mirror = false, zoom = 1, fit = true } = {}) {
  const { geo, optics } = p
  const { rect, frame } = layout
  const half = Math.hypot(frame.w, frame.h) / 2
  const dx = frame.w / half, dy = frame.h / half
  const place = [
    rect.w / half, 0, (rect.x - frame.w / 2) / half,
    0, rect.h / half, (rect.y - frame.h / 2) / half,
    0, 0, 1,
  ]
  const t = geo.str * Math.PI / 180
  const turn = [Math.cos(t), Math.sin(t), 0, -Math.sin(t), Math.cos(t), 0, 0, 0, 1] // + = clockwise
  const persp = [1, 0, 0, 0, 1, 0, geo.h / 100 * 0.5, geo.v / 100 * 0.5, 1]
  const a = 2 ** (geo.aspect / 200) // + = taller
  const stretch = [a, 0, 0, 0, 1 / a, 0, 0, 0, 1]
  const shape = mul(stretch, mul(persp, turn))
  const at = (z) => {
    const move = [1 / z, 0, -geo.x / 100 * 0.2 * dx, 0, 1 / z, geo.y / 100 * 0.2 * dy, 0, 0, 1]
    return mul(shape, mul(move, place))
  }
  // + corrects a barrel lens (lines that bulge outwards)
  const dist = -optics.dist / 100 * 0.25
  const f = geo.flip ? -1 : 1
  const u = f / dx, v = 1 / dy
  const s = { 0: [u, 0, 0, v], 90: [0, v, -u, 0], 180: [-u, 0, 0, -v], 270: [0, -v, u, 0] }[geo.rot]
  const map = { h: at(1), dist, s }
  // Zoom in just enough that no corner of the picture falls outside the source
  const fits = (z) => { map.h = at(z); return covers(map) }
  let auto = 1
  if (fit && !fits(1)) {
    let lo = 1, hi = 10
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid }
    auto = hi
  }
  map.h = at(auto * geo.scale / 100)
  map.s = [s[0] * (mirror ? -1 : 1) / zoom, s[1] * (mirror ? -1 : 1) / zoom, s[2] / zoom, s[3] / zoom]
  map.auto = auto
  map.open = geo.scale < 100 || !fit // the only cases where the edge of the source may show
  return map
}

// Photo point (0..1 from the top-left) -> source point (0..1 from the top-left)
export function toSource({ h, dist, s }, x, y) {
  const z = h[6] * x + h[7] * y + h[8]
  if (z <= 0.02) return [-9, -9]
  let px = (h[0] * x + h[1] * y + h[2]) / z, py = (h[3] * x + h[4] * y + h[5]) / z
  const k = (1 + dist * (px * px + py * py)) / (1 + dist)
  px *= k; py *= k
  return [0.5 + s[0] * px + s[1] * py, 0.5 + s[2] * px + s[3] * py]
}

const EDGE = Array.from({ length: 17 }, (_, i) => i / 16)
// Whether every point of the picture has something of the source to show
export function covers(map) {
  const ok = (x, y) => { const [u, v] = toSource(map, x, y); return u > -1e-6 && v > -1e-6 && u < 1 + 1e-6 && v < 1 + 1e-6 }
  return EDGE.every((t) => ok(t, 0) && ok(t, 1) && ok(0, t) && ok(1, t))
}
