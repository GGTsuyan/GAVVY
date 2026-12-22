// Cropping, turning and mirroring, as plain maths on the saved settings.
// A crop is a rectangle on the straightened frame. Straightening and perspective can leave part of that
// frame empty; the engine then zooms in on its middle until the crop is filled. Seen from the picture
// that is the same as a smaller rectangle, so that's what cropBox gives and what the editor shows.
import { ratioById } from './fx.js'
import { covers, layoutOf, mappingOf } from './geometry.js'
import { lookById } from './looks.js'
import { get, resolve, set } from './model.js'

const KEYS = ['x', 'y', 'w', 'h']
// Photo shapes are named the way a phone is held, so a 4:3 photo is 3 wide and 4 high
const OF_RATIO = { '1:1': '1:1', '4:3': '3:4', '16:9': '9:16' }
const TURNED = { '4:5': '5:4', '5:4': '4:5', '3:4': '4:3', '4:3': '3:4', '16:9': '9:16', '9:16': '16:9' }

// The crop shape in use: '1:1', 'free'...
export const shapeOf = (edits) => get(edits.dev, 'crop').ar || OF_RATIO[ratioById(edits.ratio).id]

const place = (p, sw, sh) => {
  const { rect, frame } = layoutOf(p, sw, sh, 1000)
  const zoom = mappingOf(p, { rect, frame }).auto
  const at = (v, size) => 0.5 + (v / size - 0.5) / zoom
  return { box: { x: at(rect.x, frame.w), y: at(rect.y, frame.h), w: rect.w / frame.w / zoom, h: rect.h / frame.h / zoom }, frame }
}
// What the finished photo shows, as shares (0..1) of the straightened frame
export const cropBox = (edits, sw, sh) => place(resolve(edits), sw, sh).box

export function setShape(edits, ar, sw, sh) {
  const crop = ar === 'free' ? { ar, ...cropBox(edits, sw, sh) } : { ar }
  return { ...edits, dev: set(edits.dev, 'crop', crop) }
}

// Moving and resizing by hand. Nothing here can leave the picture, however it is tilted or bent.
// Everything is worked out from where the drag began, so going back and forth never drifts.
export function cropDrag(edits, sw, sh, min = 0.06) {
  // As if the photo were huge: finished crops are whole pixels, and that rounding must not add up drag after drag
  const p = resolve(edits), { box: from, frame } = place(p, sw * 1000, sh * 1000)
  const ar = shapeOf(edits), locked = ar !== 'free'
  const flat = { ...p, geo: { ...p.geo, scale: 100 } }
  const filled = (b) => covers(mappingOf(flat, { frame, rect: { x: b.x * frame.w, y: b.y * frame.h, w: b.w * frame.w, h: b.h * frame.h } }, { fit: false }))
  // As far from a towards b as the picture reaches
  const reach = (a, b) => {
    if (filled(b)) return b
    let lo = 0, hi = 1
    const mix = (t) => Object.fromEntries(KEYS.map((k) => [k, a[k] + (b[k] - a[k]) * t]))
    for (let i = 0; i < 14; i++) { const t = (lo + hi) / 2; if (filled(mix(t))) lo = t; else hi = t }
    return mix(lo)
  }
  const keep = (v, a, b) => Math.min(Math.max(a, b), Math.max(a, v))
  return {
    from,
    move(dx, dy) {
      const x = keep(from.x + dx, 0, 1 - from.w), y = keep(from.y + dy, 0, 1 - from.h)
      let b = reach(from, { ...from, x, y })
      if (b.x !== x) b = reach(b, { ...b, x }) // stopped by a slanted edge: slide along it
      if (b.y !== y) b = reach(b, { ...b, y })
      return b
    },
    // side: which edges move, 'nw', 'e'...
    resize(side, dx, dy) {
      const left = side.includes('w'), right = side.includes('e'), top = side.includes('n'), bottom = side.includes('s')
      const x1 = from.x + from.w, y1 = from.y + from.h
      if (!locked) {
        const a = left ? keep(from.x + dx, 0, x1 - min) : from.x, b = right ? keep(x1 + dx, from.x + min, 1) : x1
        const c = top ? keep(from.y + dy, 0, y1 - min) : from.y, d = bottom ? keep(y1 + dy, from.y + min, 1) : y1
        return reach(from, { x: a, y: c, w: b - a, h: d - c })
      }
      const wide = left || right ? 1 + (left ? -dx : dx) / from.w : 0, high = top || bottom ? 1 + (top ? -dy : dy) / from.h : 0
      // The point that stays put, as a share of the box, and the room around it
      const ax = left ? 1 : right ? 0 : 0.5, ay = top ? 1 : bottom ? 0 : 0.5
      const px = from.x + ax * from.w, py = from.y + ay * from.h
      const room = (at, share, size) => Math.min(share > 0 ? at / (share * size) : Infinity, share < 1 ? (1 - at) / ((1 - share) * size) : Infinity)
      const k = keep(Math.max(wide, high), Math.min(1, Math.max(min / from.w, min / from.h)), Math.min(room(px, ax, from.w), room(py, ay, from.h)))
      const w = from.w * k, h = from.h * k
      return reach(from, { x: px - ax * w, y: py - ay * h, w, h })
    },
    // The settings with this box in them
    apply: (e, box) => ({ ...e, dev: set(e.dev, 'crop', { ar, ...box }) }),
  }
}

const many = (dev, values) => Object.entries(values).reduce((d, [k, v]) => set(d, k, v), dev)

// A quarter turn clockwise of the whole finished picture, crop and perspective included
export function turn(edits) {
  let { dev } = edits
  const g = (k) => get(dev, `geo.${k}`)
  let crop = get(dev, 'crop')
  const own = lookById(edits.preset)?.frame ? null : OF_RATIO[ratioById(edits.ratio).id]
  if (crop.ar) crop = { ar: TURNED[crop.ar] || crop.ar, x: 1 - crop.y - crop.h, y: crop.x, w: crop.h, h: crop.w }
  else if (TURNED[own]) crop = { ar: TURNED[own], w: 1 }
  if (crop.w === 1 && crop.ar === own) crop = {} // back to the photo's own shape
  dev = many(dev, {
    'geo.rot': g('rot') + (g('flip') ? -90 : 90), 'geo.h': -g('v'), 'geo.v': g('h'),
    'geo.x': g('y'), 'geo.y': -g('x'), 'geo.aspect': -g('aspect'), crop: crop.ar ? crop : null,
  })
  return { ...edits, dev }
}

// Mirrors the finished picture left to right
export function mirror(edits) {
  let { dev } = edits
  const g = (k) => get(dev, `geo.${k}`), crop = get(dev, 'crop')
  dev = many(dev, { 'geo.flip': !g('flip'), 'geo.str': -g('str'), 'geo.h': -g('h'), 'geo.x': -g('x'), crop: crop.ar ? { ...crop, x: 1 - crop.x - crop.w } : null })
  return { ...edits, dev }
}

// Upright again, with the crop and the perspective turned along
export function upright(edits) {
  let e = edits
  while (get(e.dev, 'geo.rot')) e = turn(e)
  return get(e.dev, 'geo.flip') ? mirror(e) : e
}
