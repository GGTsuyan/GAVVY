import test from 'node:test'
import assert from 'node:assert/strict'
import { BAND_HUES, LUT, bake, bandsAt, whiteBalance, zonesAt } from '../src/lib/develop/bake.js'
import { cleanCurve, curveFn, isLinear, sampleCurve } from '../src/lib/develop/curves.js'
import { layoutOf, mappingOf, toSource } from '../src/lib/develop/geometry.js'
import { LOOKS, LOOKS_VERSION, lookById, lookOf } from '../src/lib/develop/looks.js'
import { LOOKS_BEFORE } from '../src/lib/develop/looksBefore.js'
import { BANDS, DEFAULTS, GROUPS, clean, controlOf, copyable, get, hashOf, isDefault, resetGroup, resolve, set, toLegacy, upgrade } from '../src/lib/develop/model.js'

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`)
const edits = (dev = {}, o = {}) => ({ renderVersion: 5, preset: 'none', strength: 1, ratio: '1:1', seed: 0.5, dev, ...o })
const controls = GROUPS.flatMap((g) => g.controls)

test('every control has a sane range and starts at its default', () => {
  assert.equal(new Set(controls.map((c) => c.key)).size, controls.length)
  for (const c of controls) {
    assert.equal(get({}, c.key), c.default)
    assert.equal(get(DEFAULTS, c.key), c.default)
    if (c.step) assert.ok(c.min <= c.default && c.default <= c.max, c.key)
  }
})

test('set keeps only what changed, in range, and leaves the old one alone', () => {
  const a = set({}, 'light.exp', 1.23)
  assert.deepEqual(a, { light: { exp: 1.25 } })
  const b = set(a, 'mix.red.sat', -250)
  assert.deepEqual(b, { light: { exp: 1.25 }, mix: { red: [0, -100, 0] } })
  assert.equal(get(b, 'mix.red.sat'), -100)
  assert.deepEqual(a, { light: { exp: 1.25 } })
  assert.deepEqual(set(b, 'mix.red.sat', 0), a)
  assert.deepEqual(set(a, 'light.exp', 0), {})
  assert.deepEqual(set({}, 'grade.hi.h', 40), { grade: { hi: { h: 40 } } })
  assert.deepEqual(set({}, 'geo.rot', -90), { geo: { rot: 270 } })
  assert.deepEqual(set({}, 'geo.flip', true), { geo: { flip: true } })
  assert.deepEqual(set({}, 'light.exp', NaN), {})
  assert.throws(() => set({}, 'light.nope', 1))
  for (const c of controls) for (const v of [c.min, c.max]) assert.equal(get(set({}, c.key, v), c.key), v, c.key)
})

test('resetGroup and isDefault', () => {
  const d = set(set({}, 'light.con', 20), 'color.vib', 5)
  assert.deepEqual(resetGroup(d, 'light'), { color: { vib: 5 } })
  assert.equal(isDefault(d), false)
  assert.equal(isDefault(d, 'light'), false)
  assert.equal(isDefault(d, 'fx'), true)
  assert.equal(isDefault(d, 'light.con'), false)
  assert.equal(isDefault(d, 'light.exp'), true)
  assert.equal(isDefault({ light: { con: 0 } }), true)
  const curved = set({}, 'curves.r', [[0, 0], [0.5, 0.6], [1, 1]])
  assert.equal(isDefault(curved, 'curves.r'), false)
  assert.equal(isDefault(curved, 'curves.g'), true)
})

test('saved data survives JSON', () => {
  let d = {}
  for (const c of controls) d = set(d, c.key, typeof c.default === 'boolean' ? true : c.max)
  d = set(d, 'curves.rgb', [[0, 0.1], [0.4, 0.5], [1, 0.9]])
  d = set(d, 'crop', { ar: '4:5', x: 0.1, y: 0.2, w: 0.5, h: 0.6 })
  assert.deepEqual(clean(JSON.parse(JSON.stringify(d))), d)
  assert.equal(hashOf(clean(JSON.parse(JSON.stringify(d)))), hashOf(d))
  assert.notEqual(hashOf(d), hashOf({}))
})

test('hostile saved data never gets through', () => {
  const evil = JSON.parse('{"__proto__":{"polluted":1},"constructor":1,"light":{"exp":"5","con":1e99,"hi":null,"sh":{"a":1}},"color":[1,2],"mix":{"red":"x","blue":[999,"1",-999],"pink":[1,2,3]},"grade":{"sh":{"h":-5,"s":1e9}},"fx":null,"curves":{"rgb":[[0,0],["a",1],[1]],"r":"no","g":[[1,0],[0,1],[0.5,9]]},"crop":{"ar":"7:3","x":-4,"y":9,"w":0,"h":0.5},"geo":{"rot":45,"flip":"yes"}}')
  assert.deepEqual(clean(evil), {
    light: { con: 100 }, mix: { blue: [100, 0, -100] }, grade: { sh: { s: 100 } }, geo: { rot: 90 },
    curves: { g: [[0, 1], [0.5, 1], [1, 0]] }, crop: { ar: 'free', x: 0, y: 0.5, w: 0.02, h: 0.5 },
  })
  assert.equal({}.polluted, undefined)
  for (const bad of [null, undefined, 5, 'x', [], [[]], () => 1]) assert.deepEqual(clean(bad), {})
  for (const bad of [null, undefined, 7, {}, { preset: '__proto__', strength: 'a', ratio: {}, seed: 'x', fx: { id: 'glow', amt: 'NaN' }, leak: { pos: 1 }, dev: 5 }, { fx: { id: 'leak' }, leak: { pos: [NaN, 1], col: [] } }]) {
    const p = resolve(bad)
    JSON.stringify(p, (k, v) => { if (typeof v === 'number') assert.ok(Number.isFinite(v), k); return v })
    const { matrix, table } = bake(p)
    assert.ok(matrix.every(Number.isFinite) && table.every(Number.isFinite))
    upgrade(bad)
  }
})

test('a look is a starting point: strength scales it, never the person\'s own changes', () => {
  const dev = { light: { con: 10 }, fx: { grain: 5 } }
  const look = lookOf({ preset: 'disposable' })
  const full = resolve(edits(dev, { preset: 'disposable' })), half = resolve(edits(dev, { preset: 'disposable', strength: 0.5 })), off = resolve(edits(dev, { preset: 'disposable', strength: 0 }))
  near(full.light.con, look.dev.light.con + 10)
  near(half.light.con, look.dev.light.con / 2 + 10)
  near(full.fx.gsize, look.dev.fx.gsize)
  near(off.light.con, 10)
  near(off.fx.grain, 5)
  assert.deepEqual(off.film, resolve(edits()).film)
  assert.equal(resolve(edits({ light: { con: 100 } }, { preset: 'disposable' })).light.con, 100)
  assert.equal(resolve(edits({}, { preset: 'polaroid' })).frame, true)
  assert.equal(resolve(edits({}, { preset: 'polaroid', strength: 0 })).frame, false)
})

test('raw keeps the framing and drops everything else', () => {
  const p = resolve(edits({ light: { exp: 2 }, geo: { str: 5 }, optics: { dist: 20, vig: 50 }, crop: { ar: '1:1' } }, { preset: 'gold', fx: { id: 'glow' } }), true)
  assert.equal(p.light.exp, 0)
  assert.equal(p.geo.str, 5)
  assert.equal(p.optics.dist, 20)
  assert.equal(p.optics.vig, 0)
  assert.equal(p.creative, null)
  assert.equal(p.crop.ar, '1:1')
})

test('copyable leaves the framing and the random parts behind', () => {
  const e = edits({ light: { exp: 1 }, geo: { str: 3 }, crop: { ar: '1:1' } }, { leak: { pos: [0, 0] }, fx: { id: 'leak', amt: 50 }, preset: 'gold' })
  assert.deepEqual(copyable(e), { renderVersion: 5, preset: 'gold', strength: 1, fx: { id: 'leak', amt: 50 }, dev: { light: { exp: 1 } } })
})

test('old edits move over', () => {
  const u = upgrade({ renderVersion: 4, preset: 'gold', ratio: '4:3', ev: 1, strength: 0.8, grain: null, vig: 0, warm: 0.5, leak: { pos: [0, 0], col: [1, 1, 1], size: 0.3, seed: 1 }, fx: null, stamp: true, seed: 0.25 })
  assert.equal(u.renderVersion, 5)
  assert.equal(u.dev.light.exp, 0.7)
  assert.ok(u.dev.color.temp > 0)
  assert.equal(u.dev.fx.vig, -lookOf({ preset: 'gold' }).dev.fx.vig)
  assert.equal(u.looks, undefined) // keeps the recipe it was made with
  assert.equal(u.dev.fx.grain, undefined)
  assert.deepEqual(u.fx, { id: 'leak' })
  assert.equal(resolve({ ...u, strength: 1 }).fx.vig, 0)
  assert.deepEqual([u.ratio, u.stamp, u.seed, u.strength], ['4:3', true, 0.25, 0.8])
  assert.equal(upgrade({ preset: '4s', ev: 1 }).dev.light.exp, 1)
  assert.deepEqual(upgrade(u), u)
  const back = toLegacy(u)
  near(back.ev, 1)
  assert.equal(back.preset, 'gold')
})

test('curves go through their points and never overshoot', () => {
  const pts = [[0, 0.05], [0.2, 0.1], [0.25, 0.7], [0.6, 0.72], [1, 0.95]]
  const f = curveFn(pts)
  for (const [x, y] of pts) near(f(x), y, 1e-9)
  let last = -1
  for (const y of sampleCurve(pts, 2000)) { assert.ok(y >= last - 1e-12); last = y }
  const bump = sampleCurve([[0, 0], [0.5, 0.8], [1, 0.2]], 999)
  assert.ok(Math.max(...bump) <= 0.8 + 1e-9 && Math.min(...bump) >= 0)
  assert.equal(curveFn([[0.2, 0.1], [0.8, 0.9]])(0), 0.1)
  for (const x of [0, 0.3, 1]) near(curveFn([[0, 0], [1, 1]])(x), x)
})

test('cleanCurve sorts, limits and drops the straight line', () => {
  assert.equal(cleanCurve([[0, 0], [1, 1]]), null)
  assert.equal(cleanCurve([[0, 0], [0.5, 0.5], [1, 1]]), null)
  assert.equal(cleanCurve([[0.5, 0.5]]), null)
  assert.deepEqual(cleanCurve([[1, 1], [0, 0.2], [0.5, 2]]), [[0, 0.2], [0.5, 1], [1, 1]])
  const many = cleanCurve(Array.from({ length: 40 }, (_, i) => [i / 39, (i / 39) ** 2]))
  assert.equal(many.length, 16)
  assert.deepEqual(many.at(-1), [1, 1])
  assert.equal(isLinear([[0.2, 0.2], [1, 1]]), false)
})

const tone = (dev, preset = 'none') => { const { table } = bake(resolve(edits(dev, { preset }))); return Array.from({ length: LUT }, (_, i) => table[i * 4 + 3]) }
test('tone controls always rise, at every setting', () => {
  for (const key of ['con', 'wh', 'bl']) for (let v = -100; v <= 100; v += 10) {
    if (!v) continue
    const t = tone({ light: { [key]: v } })
    for (let i = 1; i < LUT; i++) assert.ok(t[i] >= t[i - 1], `${key} ${v} at ${i}`)
    assert.ok(t.every((y) => y >= 0 && y <= 1))
  }
  const up = tone({ light: { con: 60 } }), down = tone({ light: { con: -60 } })
  near(up[Math.round(0.4614 * 1023)], 0.4614, 0.002) // middle grey stays
  near(down[Math.round(0.4614 * 1023)], 0.4614, 0.002)
  assert.ok(up[800] > 800 / 1023 && up[200] < 200 / 1023 && down[800] < 800 / 1023)
})

test('the mixer shares every hue between two neighbours, smoothly', () => {
  assert.deepEqual([...BAND_HUES].sort((a, b) => a - b), BAND_HUES)
  BANDS.forEach((_, n) => { const { i, j, t } = bandsAt(BAND_HUES[n]); near((i === n ? 1 - t : 0) + (j === n ? t : 0), 1) })
  let last = null
  for (let h = 0; h < 1; h += 1 / 2000) {
    const w = new Array(8).fill(0), { i, j, t } = bandsAt(h)
    w[i] += 1 - t; w[j] += t
    if (last) w.forEach((v, n) => assert.ok(Math.abs(v - last[n]) < 0.03))
    last = w
  }
})

test('grading zones add up to one and brightness never reverses', () => {
  for (const blend of [0, 50, 100]) for (const bal of [-100, 0, 100]) for (let x = 0; x <= 1; x += 0.01) {
    const w = zonesAt(x, blend, bal)
    near(w[0] + w[1] + w[2], 1)
    assert.ok(w.every((v) => v >= -1e-9))
  }
  for (const l of [[100, -100, 100], [-100, 100, -100], [100, 0, -100], [0, 0, -100]]) {
    const { table } = bake(resolve(edits({ grade: { sh: { l: l[0] }, mid: { l: l[1] }, hi: { l: l[2] } } })))
    for (let i = 1; i < LUT; i++) assert.ok(table[(2 * LUT + i) * 4 + 2] > table[(2 * LUT + i - 1) * 4 + 2], `${l} at ${i}`)
  }
})

test('white balance keeps grey equally bright', () => {
  for (const [t, n] of [[100, 0], [-100, 0], [0, 100], [0, -100]]) {
    const m = whiteBalance(t, n), g = [0, 3, 6].map((r) => m[r] + m[r + 1] + m[r + 2])
    near(0.2126 * g[0] + 0.7152 * g[1] + 0.0722 * g[2], 1, 0.003)
    if (t) assert.ok(t > 0 ? g[0] > 1 && g[2] < 1 : g[0] < 1 && g[2] > 1)
    if (n) assert.ok(n > 0 ? g[1] < 1 : g[1] > 1)
  }
})

test('no framing ever shows outside the photo', () => {
  const tries = [{ str: 45 }, { str: -10, x: 100, y: -100 }, { h: 100, v: 100 }, { h: -100, v: -100, str: 45 }, { aspect: -100, str: 20 }, { scale: 150, x: -100 }, { rot: 90, str: 12, flip: true }]
  for (const geo of tries) for (const dist of [-100, 0, 100]) for (const crop of [{ ar: 'orig' }, { ar: 'free', x: 0.6, y: 0, w: 0.4, h: 0.3 }]) {
    const p = resolve(edits({ geo, optics: { dist }, crop })), map = mappingOf(p, layoutOf(p, 1600, 1000, 800))
    for (let i = 0; i <= 40; i++) for (let j = 0; j <= 40; j++) {
      const [u, v] = toSource(map, i / 40, j / 40)
      assert.ok(u > -1e-3 && v > -1e-3 && u < 1.001 && v < 1.001, JSON.stringify([geo, dist, crop, u, v]))
    }
  }
})

test('sizes: ratios, crops, quarter turns and the polaroid border', () => {
  const size = (dev, o, long = 1000) => { const l = layoutOf(resolve(edits(dev, o)), 1600, 1200, long); return [l.w, l.h] }
  assert.deepEqual(size({}, { ratio: '1:1' }), [1000, 1000])
  assert.deepEqual(size({}, { ratio: '4:3' }), [750, 1000])
  assert.deepEqual(size({}, { ratio: '16:9' }), [563, 1000])
  assert.deepEqual(size({ crop: { ar: 'orig' } }), [1000, 750])
  assert.deepEqual(size({ crop: { ar: 'orig' }, geo: { rot: 90 } }), [750, 1000])
  assert.deepEqual(size({ crop: { ar: '16:9' } }), [1000, 563])
  assert.deepEqual(size({ crop: { ar: '4:5' } }), [800, 1000])
  assert.deepEqual(size({ crop: { ar: 'free', x: 0, y: 0, w: 0.5, h: 0.5 } }), [1000, 750])
  assert.deepEqual(size({}, { preset: 'polaroid' }), [1000, 1000])
  const l = layoutOf(resolve(edits({ crop: { ar: 'free', x: 0.1, y: 0.1, w: 0.5, h: 0.5 } }, { preset: 'polaroid' })), 1600, 1200, 1000)
  near(l.inner.w / l.inner.h, 4 / 3, 0.01) // the whole crop stays visible inside the border
  assert.deepEqual(l.rect, { x: 160, y: 120, w: 800, h: 600 })
})

test('all looks are there, valid and named as before', () => {
  const was = ['none', '4s', 'digicam', 'gold', 'disposable', 'flip', 'mono', 'polaroid', 'night', 'xs', 'vga', 'cyber', 'party', 'pastel', 'cine', 'green', 'expired']
  assert.deepEqual(LOOKS_BEFORE.map((l) => l.id), was)
  for (const id of was) assert.equal(lookById(id).name, LOOKS_BEFORE.find((l) => l.id === id).name)
  assert.deepEqual(LOOKS.map((l) => l.id).filter((id) => !was.includes(id)), ['six', 'compact08', 'early', 'dv', 'max400', 'portrait160', 'vivid100', 'slide100', 'monopush'])
  for (const l of LOOKS) if (!was.includes(l.id)) assert.ok(was.includes(l.near), `${l.id}: the old renderer needs a stand-in`)
  for (const l of LOOKS) {
    assert.deepEqual(clean(l.dev), l.dev, l.id)
    assert.ok(l.out >= 480 && l.q > 0 && l.q <= 1)
    assert.ok(bake(resolve(edits({}, { preset: l.id, looks: LOOKS_VERSION }))).table.every(Number.isFinite))
  }
  assert.equal(controlOf('light.exp').max, 5)
})
