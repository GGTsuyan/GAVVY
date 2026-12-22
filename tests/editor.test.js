import test from 'node:test'
import assert from 'node:assert/strict'
import { createHistory } from '../src/lib/editHistory.js'
import { applyCopied, copiedEdits, copyEdits, presetData, weaker } from '../src/lib/campresets.js'
import { cropBox, cropDrag, mirror, setShape, shapeOf, turn, upright } from '../src/lib/develop/crop.js'
import { covers, layoutOf, mappingOf, toSource } from '../src/lib/develop/geometry.js'
import { get, resolve, set } from '../src/lib/develop/model.js'

const near = (a, b, e = 1e-6, m = '') => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b} ${m}`)
const photo = (sets = {}, o = {}) => ({ renderVersion: 5, preset: 'none', strength: 1, ratio: '1:1', stamp: false, seed: 0.5, fx: null, leak: null, dev: Object.entries(sets).reduce((d, [k, v]) => set(d, k, v), {}), ...o })

// ---------- history ----------
test('one drag is one step, and undo and redo walk through the steps', () => {
  const h = createHistory({ a: 0 })
  assert.equal(h.canUndo(), false)
  for (let i = 1; i <= 50; i++) h.set({ a: i }, 'drag 1')
  assert.equal(h.dragging(), true)
  h.end()
  assert.equal(h.dragging(), false)
  h.set({ a: 60 }, 'drag 2'); h.set({ a: 70 }, 'drag 2'); h.end()
  h.set({ a: 80 })
  h.undo(); assert.deepEqual(h.get(), { a: 70 })
  h.undo(); assert.deepEqual(h.get(), { a: 50 })
  h.undo(); assert.deepEqual(h.get(), { a: 0 })
  assert.equal(h.canUndo(), false)
  assert.equal(h.changed(), false)
  h.undo(); assert.deepEqual(h.get(), { a: 0 })
  h.redo(); h.redo(); assert.deepEqual(h.get(), { a: 70 })
  h.set({ a: 1 })
  assert.equal(h.canRedo(), false)
  h.undo(); assert.deepEqual(h.get(), { a: 70 })
})

test('nothing that changes nothing becomes a step', () => {
  const h = createHistory({ a: 0 })
  h.set({ a: 0 })
  assert.equal(h.canUndo(), false)
  h.set({ a: 5 }, 'd'); h.set({ a: 0 }, 'd'); h.end()
  assert.equal(h.canUndo(), false)
  assert.equal(h.changed(), false)
})

test('undo in the middle of a drag ends it first; two drags with the same name stay apart', () => {
  const h = createHistory(0)
  h.set(1, 'k'); h.set(2, 'k'); h.undo()
  assert.equal(h.get(), 0)
  assert.equal(h.dragging(), false)
  h.set(3, 'k'); h.end(); h.set(4, 'k'); h.end()
  h.undo(); assert.equal(h.get(), 3)
})

test('the history has a limit but still knows where it began', () => {
  const h = createHistory(0, 10)
  for (let i = 1; i <= 40; i++) h.set(i)
  let n = 0
  while (h.canUndo()) { h.undo(); n++ }
  assert.equal(n, 9)
  assert.equal(h.get(), 31)
  assert.equal(h.changed(), true)
  assert.equal(h.first, 0)
})

test('listeners hear every change and can leave', () => {
  const h = createHistory(0)
  let n = 0
  const off = h.subscribe(() => n++)
  h.set(1, 'k'); h.set(2, 'k'); h.end(); h.undo(); h.redo()
  assert.equal(n, 5)
  off(); h.set(9)
  assert.equal(n, 5)
})

// ---------- presets and copied edits ----------
test('copied edits keep the other photo’s own framing', () => {
  const from = photo({ 'light.exp': 1, 'mix.red.sat': 40, 'geo.str': 5, crop: { ar: '4:5' } }, { preset: 'gold', strength: 0.6, stamp: true, seed: 0.9, fx: { id: 'leak', amt: 30 }, leak: { pos: [0, 0], col: [1, 1, 1], size: 0.3, seed: 1 } })
  const to = photo({ 'geo.v': 20, 'light.con': 50, crop: { ar: '16:9' } }, { ratio: '4:3', seed: 0.1 })
  const before = structuredClone(to)
  const data = presetData('  My   look  ', from)
  assert.equal(data.name, 'My look')
  assert.equal(data.edits.seed, undefined)
  assert.equal(data.edits.leak, undefined)
  const got = applyCopied(to, data.edits)
  assert.equal(got.preset, 'gold'); assert.equal(got.strength, 0.6); assert.equal(got.stamp, true)
  assert.equal(got.ratio, '4:3'); assert.equal(got.seed, 0.1)
  assert.deepEqual(got.fx, { id: 'leak', amt: 30 })
  assert.equal(got.leak.pos.length, 2)
  assert.deepEqual(got.dev, { light: { exp: 1 }, mix: { red: [0, 40, 0] }, geo: { v: 20 }, crop: { ar: '16:9' } })
  assert.deepEqual(to, before)
})

test('copied edits work on an old photo, from an old photo, and from damaged data', () => {
  const old = { renderVersion: 4, preset: 'mono', ratio: '1:1', ev: 1, strength: 0.5, seed: 0.2 }
  const got = applyCopied(old, presetData('x', photo({ 'light.con': 10 })).edits)
  assert.equal(got.renderVersion, 5); assert.equal(got.preset, 'none'); assert.deepEqual(got.dev, { light: { con: 10 } })
  assert.equal(applyCopied(photo(), presetData('x', old).edits).preset, 'mono')
  for (const bad of [null, {}, { dev: 'no', strength: 'x', fx: 5 }, { dev: { light: { exp: 1e9 } }, strength: 7 }]) {
    const e = applyCopied(photo(), bad)
    assert.ok(e.strength >= 0 && e.strength <= 1)
    resolve(e)
  }
})

test('a weaker preset shrinks amounts, not sizes', () => {
  const c = presetData('x', photo({ 'light.exp': 2, 'fx.grain': 60, 'fx.gsize': 80, 'grade.sh.h': 200, 'grade.sh.s': 50, 'curves.rgb': [[0, 0], [0.5, 0.7], [1, 1]] }, { preset: 'gold', strength: 0.8 })).edits
  assert.deepEqual(weaker(c, 1).dev, c.dev)
  const half = weaker(c, 0.5)
  assert.equal(half.strength, 0.4)
  assert.equal(get(half.dev, 'light.exp'), 1); assert.equal(get(half.dev, 'fx.grain'), 30); assert.equal(get(half.dev, 'fx.gsize'), 80)
  assert.equal(get(half.dev, 'grade.sh.h'), 200); assert.equal(get(half.dev, 'grade.sh.s'), 25)
  near(half.dev.curves.rgb[1][1], 0.6)
  assert.equal(weaker(c, 0).dev.curves, undefined)
})

test('copying works without storage', () => {
  assert.equal(copiedEdits(), null)
  copyEdits(photo({ 'light.exp': 1 }))
  assert.deepEqual(copiedEdits().dev, { light: { exp: 1 } })
})

// ---------- crop ----------
const sizes = [[1600, 1000], [900, 1600], [1000, 1000]]
const mapOf = (e, w, h) => { const p = resolve(e); return mappingOf(p, layoutOf(p, w, h, 1000)) }
let seed = 7
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647 }
const wild = () => photo({
  'geo.rot': Math.floor(rnd(0, 4)) * 90, 'geo.flip': rnd() > 0.5, 'geo.str': rnd(-45, 45), 'geo.h': rnd(-100, 100), 'geo.v': rnd(-100, 100),
  'geo.x': rnd(-100, 100), 'geo.y': rnd(-100, 100), 'geo.aspect': rnd(-100, 100), 'geo.scale': rnd(100, 150), 'optics.dist': rnd(-100, 100),
}, { ratio: ['1:1', '4:3', '16:9'][Math.floor(rnd(0, 3))] })

test('the box on screen is exactly what the finished photo shows', () => {
  for (let i = 0; i < 150; i++) {
    const [w, h] = sizes[i % 3]
    let e = wild()
    if (i % 2) e = { ...e, dev: set(e.dev, 'crop', { ar: 'free', x: rnd(0, 0.5), y: rnd(0, 0.5), w: rnd(0.1, 0.5), h: rnd(0.1, 0.5) }) }
    const p = resolve(e), layout = layoutOf(p, w, h, 1000), saved = mappingOf(p, layout), box = cropBox(e, w, h)
    const { frame } = layout, whole = mappingOf(p, { frame, rect: { x: 0, y: 0, ...{ w: frame.w, h: frame.h } } }, { fit: false })
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.3, 0.7]]) {
      const a = toSource(saved, x, y), b = toSource(whole, box.x + x * box.w, box.y + y * box.h)
      near(a[0], b[0], 2e-3); near(a[1], b[1], 2e-3)
      assert.ok(a.every((v) => v > -1e-3 && v < 1.001), `corner outside the photo: ${a}`)
    }
  }
})

test('dragging a crop never leaves the photo and the saved crop is the one dragged', () => {
  for (let i = 0; i < 120; i++) {
    const [w, h] = sizes[i % 3]
    let e = wild()
    e = setShape(e, ['free', '4:5', '1:1', 'orig'][i % 4], w, h)
    const d = cropDrag(e, w, h), side = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'][i % 8]
    let box = i % 3 ? d.resize(side, rnd(-1, 1), rnd(-1, 1)) : d.move(rnd(-1, 1), rnd(-1, 1))
    for (const v of [box.x, box.y, 1 - box.x - box.w, 1 - box.y - box.h]) assert.ok(v > -1e-6)
    if (i % 4) near(box.w / box.h, d.from.w / d.from.h, 1e-6)
    const next = d.apply(e, box), m = mapOf(next, w, h)
    near(m.auto, 1, 4e-3)
    const again = cropBox(next, w, h)
    for (const k of ['x', 'y', 'w', 'h']) near(again[k], box[k], 4e-3, k)
    // and once more, starting from the saved crop
    box = cropDrag(next, w, h).move(rnd(-0.2, 0.2), rnd(-0.2, 0.2))
    assert.ok(covers(mapOf(d.apply(next, box), w, h)))
  }
})

test('a plain crop moves and resizes the way the finger does', () => {
  let e = photo({ crop: { ar: 'free', x: 0.2, y: 0.2, w: 0.4, h: 0.4 } })
  let d = cropDrag(e, 1000, 1000)
  let b = d.move(0.1, -0.05); near(b.x, 0.3); near(b.y, 0.15); near(b.w, 0.4)
  b = d.move(9, 9); near(b.x, 0.6); near(b.y, 0.6)
  b = d.resize('se', 0.2, 0.1); near(b.x, 0.2); near(b.w, 0.6); near(b.h, 0.5)
  b = d.resize('w', 0.1, 0.5); near(b.x, 0.3); near(b.w, 0.3); near(b.h, 0.4)
  b = d.resize('nw', 9, 9); near(b.w, 0.06); near(b.x + b.w, 0.6)
  e = photo({ crop: { ar: '1:1', x: 0.2, y: 0.2, w: 0.4, h: 0.4 } })
  d = cropDrag(e, 1000, 1000)
  b = d.resize('se', 0.2, 0); near(b.w, 0.6); near(b.h, 0.6); near(b.x, 0.2)
  b = d.resize('se', 5, 5); near(b.w, 0.8)
  b = d.resize('e', 0.2, 0); near(b.w, 0.6); near(b.y, 0.1)
  assert.equal(get(d.apply(e, b).dev, 'crop').ar, '1:1')
})

test('shapes: the photo’s own ratio counts until a crop is chosen', () => {
  assert.equal(shapeOf(photo({}, { ratio: '4:3' })), '3:4')
  assert.equal(shapeOf(photo({}, { ratio: '16:9' })), '9:16')
  const e = setShape(photo({}, { ratio: '4:3' }), 'orig', 1600, 1000)
  assert.equal(shapeOf(e), 'orig')
  assert.equal(e.ratio, '4:3')
  assert.deepEqual(cropBox(e, 1600, 1000), { x: 0, y: 0, w: 1, h: 1 })
  // Freeform starts from the crop on screen
  const f = setShape(photo({}, { ratio: '1:1' }), 'free', 1600, 1000)
  near(cropBox(f, 1600, 1000).w, 0.625, 1e-3)
})

test('turning and mirroring turn the whole finished picture', () => {
  for (let i = 0; i < 60; i++) {
    const [w, h] = sizes[i % 3]
    let e = wild()
    if (i % 2) e = { ...e, dev: set(e.dev, 'crop', { ar: 'free', x: rnd(0, 0.5), y: rnd(0, 0.5), w: rnd(0.2, 0.5), h: rnd(0.2, 0.5) }) }
    const a = mapOf(e, w, h), t = mapOf(turn(e), w, h), m = mapOf(mirror(e), w, h)
    for (const [x, y] of [[0.1, 0.2], [0.9, 0.3], [0.5, 0.8]]) {
      const s = toSource(a, x, y), st = toSource(t, 1 - y, x), sm = toSource(m, 1 - x, y)
      near(s[0], st[0], 5e-3); near(s[1], st[1], 5e-3); near(s[0], sm[0], 5e-3); near(s[1], sm[1], 5e-3)
    }
    assert.deepEqual(turn(turn(turn(turn(e)))).dev.geo, e.dev.geo)
    assert.deepEqual(mirror(mirror(e)).dev.geo, e.dev.geo)
    const u = upright(e)
    assert.equal(get(u.dev, 'geo.rot'), 0); assert.equal(get(u.dev, 'geo.flip'), false)
  }
  assert.equal(shapeOf(turn(photo({ crop: { ar: '4:5' } }))), '5:4')
  assert.equal(shapeOf(turn(photo({}, { ratio: '16:9' }))), '16:9')
  assert.equal(turn(photo()).dev.crop, undefined)
  assert.equal(turn(photo({}, { preset: 'polaroid', ratio: '4:3' })).dev.crop, undefined)
})

test('moving a tilted crop back and forth never changes its size', () => {
  let e = setShape(photo({ 'geo.str': 9.4 }), 'free', 800, 1200)
  let d = cropDrag(e, 800, 1200)
  e = d.apply(e, d.resize('se', -0.24, -0.16))
  const { w, h } = cropBox(e, 800, 1200)
  for (let i = 0; i < 40; i++) { d = cropDrag(e, 800, 1200); e = d.apply(e, d.move(i % 2 ? -0.7 : 0.7, 0.3 * (i % 3 - 1))) }
  const b = cropBox(e, 800, 1200)
  assert.ok(Math.abs(b.w - w) < 2e-3 && Math.abs(b.h - h) < 2e-3, `${w} ${h} > ${b.w} ${b.h}`)
})
