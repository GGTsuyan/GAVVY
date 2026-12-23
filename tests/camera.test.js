// The live camera's timing, maths and stream handling, without a browser
import test from 'node:test'
import assert from 'node:assert/strict'

let calls = [], hold = null
const track = (caps = {}) => ({
  readyState: 'live', sent: [], label: '',
  getCapabilities: () => caps, getSettings: () => ({}), getConstraints: () => ({ facingMode: 'environment' }),
  async applyConstraints(c) { this.sent.push(c) },
  stop() { this.readyState = 'ended' },
})
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: {
  getSupportedConstraints: () => ({ pointsOfInterest: true }),
  async getUserMedia({ video }) {
    const t = track(), s = { video, t, getVideoTracks: () => [t], getTracks: () => [t] }
    calls.push(s)
    if (hold) await hold
    return s
  },
} } })
const { applyCameraControls, canPoint, openCamera, pickLenses, setLamp, stopCamera } = await import('../src/lib/cameraSession.js')
const { LOOK_H, LOOK_W, createZoom, zoomArrived } = await import('../src/lib/cameraZoom.js')
const { averageLight, createExposure, meter } = await import('../src/lib/cameraExposure.js')
const settle = () => new Promise((r) => setTimeout(r, 0))

// A phone whose zoom follows the requests, and a clock of 16 ms a picture
function phone({ follows = true, start = 1 } = {}) {
  let real = start, stuck = null
  const asked = []
  const zoom = createZoom({ read: () => real, request: async (z) => { asked.push(z); if (follows) real = z }, onStuck: (z) => { stuck = z } })
  let now = 1000
  return {
    zoom, asked, get stuck() { return stuck }, get now() { return now },
    async run(ms, each) { for (const end = now + ms; now < end;) { now += 16; each?.(now); zoom.step(now); await settle() } },
  }
}

test('zoom: a pinch moves the crop at once and asks the phone only when it rests', async () => {
  const p = phone()
  p.zoom.open({ min: 0.5, max: 2 })
  p.zoom.hold(true, p.now)
  let z = 1
  await p.run(600, (now) => { z *= 1.02; p.zoom.set(z, now) })
  assert.equal(p.asked.length, 0)
  assert.ok(p.zoom.crop > 1.7)
  p.zoom.hold(false, p.now)
  await p.run(900)
  assert.equal(p.asked.length, 1)
  assert.ok(Math.abs(p.zoom.shown - z) < 0.02)
  assert.ok(Math.abs(p.zoom.field * p.zoom.crop - p.zoom.shown) < 0.02)
})

test('zoom: out past the lens widens it straight away, one request at a time', async () => {
  const p = phone()
  p.zoom.open({ min: 0.5, max: 2 })
  p.zoom.hold(true, p.now)
  p.zoom.set(0.8, p.now)
  await p.run(32)
  assert.deepEqual(p.asked, [0.5])
  await p.run(600)
  p.zoom.hold(false, p.now)
  await p.run(600)
  assert.ok(Math.abs(p.zoom.shown - 0.8) < 0.01)
  assert.ok(p.asked.length <= 2)
})

test('zoom: never shows less than the frames contain, and stays within its limits', async () => {
  const p = phone()
  p.zoom.open({ min: 0.5, max: 2 })
  await p.run(1200, (now) => { p.zoom.set(now % 200 < 100 ? 0.1 : 99, now); assert.ok(p.zoom.crop >= 1) })
  p.zoom.set(99, p.now)
  await p.run(900)
  assert.equal(p.zoom.goal, p.zoom.max)
  assert.equal(p.zoom.max, 5)
})

test('zoom: a phone that ignores it is found out, and only what it shows is shown', async () => {
  const p = phone({ follows: false })
  p.zoom.open({ min: 0.5, max: 2 })
  p.zoom.set(0.5, p.now, true)
  await p.run(2000)
  assert.equal(p.stuck, 0.5)
  assert.equal(p.zoom.min, 1)
  assert.equal(p.zoom.shown, 1)
  assert.equal(p.zoom.own, false)
  const n = p.asked.length
  p.zoom.set(2, p.now)
  await p.run(600)
  assert.equal(p.asked.length, n) // from here on it's only cropped
  assert.ok(Math.abs(p.zoom.crop - 2) < 0.02)
})

test('zoom: seeing the moment the picture changes', () => {
  const scene = (z) => Float32Array.from({ length: LOOK_W * LOOK_H }, (_, i) => {
    const x = (i % LOOK_W - (LOOK_W - 1) / 2) / z, y = (Math.floor(i / LOOK_W) - (LOOK_H - 1) / 2) / z
    return 128 + 60 * Math.sin(x * 0.5) * Math.cos(y * 0.4) + x
  })
  assert.equal(zoomArrived(scene(1), scene(1), 0.5), false)
  assert.equal(zoomArrived(scene(1), scene(0.5), 0.5), true)
  assert.equal(zoomArrived(scene(1), scene(1), 2), false)
  assert.equal(zoomArrived(scene(1), scene(2), 2), true)
})

test('metering: dark spots up, bright spots down, never all the way', () => {
  const flat = (v) => Uint8ClampedArray.from({ length: 64 }, (_, i) => (i % 4 === 3 ? 255 : v))
  assert.ok(Math.abs(averageLight(flat(255)) - 1) < 1e-4)
  assert.equal(meter(0.18), 0)
  assert.ok(meter(averageLight(flat(60))) > 0.4)
  assert.ok(meter(averageLight(flat(240))) < -0.4)
  assert.equal(meter(0), 1.5)
  assert.ok(meter(0.045) < 2) // two stops too dark, but only partly lifted
})

test('exposure: the camera takes what it can, the picture does the rest', async () => {
  const asked = []
  const e = createExposure({ request: async (v) => { asked.push(v); return v } })
  e.open(0, { min: -1, max: 1, step: 0.5 })
  let now = 1000
  const run = async (ms, f) => { for (const end = now + ms; now < end;) { now += 16; f?.(now); e.step(now); await settle() } }
  await run(300, (t) => e.set(1.7, t))
  assert.equal(asked.length, 0) // not while sliding
  await run(2000)
  assert.deepEqual(asked, [1])
  assert.ok(Math.abs(e.rest - 0.7) < 0.03)
  e.aim(1.5, now) // a tap: sliding goes two stops either way from there
  e.set(9, now)
  assert.equal(e.ev, 3)
  e.set(-9, now)
  assert.equal(e.ev, -0.5)
  e.open(0, null) // another camera starts even
  assert.equal(e.ev, 0)
  assert.equal(e.rest, 0)
})

const device = (deviceId, label, caps) => ({ deviceId, label, kind: 'videoinput', getCapabilities: caps && (() => caps) })
test('lenses: by what they can do, whatever the language of their names', () => {
  assert.deepEqual(pickLenses([
    device('a', 'Cámara frontal', { facingMode: ['user'], zoom: { min: 0.5, max: 4 } }),
    device('b', 'Cámara trasera', { facingMode: ['environment'], zoom: { min: 1, max: 4 } }),
    device('c', 'Cámara trasera con doble gran angular', { facingMode: ['environment'], zoom: { min: 0.5, max: 2 } }),
    device('d', 'Cámara trasera ultra gran angular', { facingMode: ['environment'], zoom: { min: 1, max: 4 } }),
  ]), { wide: 'c', ultra: 'd' })
  assert.deepEqual(pickLenses([device('a', '前面カメラ'), device('b', '背面カメラ'), device('c', '背面超広角カメラ')]), { wide: null, ultra: 'c' })
  assert.deepEqual(pickLenses([device('a', 'Front Ultra Wide Camera'), device('b', 'Back Camera')]), { wide: null, ultra: null })
  assert.deepEqual(pickLenses([device('a', 'Back Camera'), device('b', 'Back Dual Wide Camera'), device('c', 'Back Ultra Wide Camera')]), { wide: 'b', ultra: 'c' })
  assert.deepEqual(pickLenses([device('a', '')]), { wide: null, ultra: null })
})

test('settings: sent together and one after the other, a refused one is not kept', async () => {
  const t = track()
  let busy = 0, most = 0
  const plain = t.applyConstraints
  t.applyConstraints = async function (c) { most = Math.max(most, ++busy); await settle(); busy--; if (JSON.stringify(c).includes('bad')) throw new Error('no'); return plain.call(this, c) }
  await Promise.all([
    applyCameraControls(t, { zoom: 2 }), applyCameraControls(t, { focusMode: 'bad' }).catch(() => {}), applyCameraControls(t, { torch: true, exposureCompensation: 1 }),
  ])
  assert.equal(most, 1)
  assert.deepEqual(t.sent.at(-1), { facingMode: 'environment', advanced: [{ zoom: 2, torch: true }], exposureCompensation: { ideal: 1 } })
})

// How Safari does it: of the sets in `advanced` only the first one counts
const safari = (heeds = () => true) => {
  const now = { torch: false, zoom: 1 }, t = track({ torch: true })
  t.getSettings = () => ({ ...now })
  t.applyConstraints = async function (c) { this.sent.push(c); if (c.advanced[0] && heeds(c)) Object.assign(now, c.advanced[0]) }
  return t
}
test('flash: the lamp goes on and off in Safari, whatever was set before it', async () => {
  const t = safari()
  await applyCameraControls(t, { whiteBalanceMode: 'continuous' })
  await applyCameraControls(t, { zoom: 0.5, colorTemperature: undefined })
  await setLamp(t, true)
  assert.deepEqual(t.getSettings(), { torch: true, zoom: 0.5, whiteBalanceMode: 'continuous' })
  await setLamp(t, false)
  assert.equal(t.getSettings().torch, false)
  assert.equal(t.sent.length, 4)
})
test('flash: asked for on its own when the camera ignores it with the rest', async () => {
  const t = safari((c) => !('zoom' in c.advanced[0]))
  await applyCameraControls(t, { zoom: 9 })
  await setLamp(t, true)
  assert.equal(t.getSettings().torch, true)
  await setLamp(t, false)
  assert.equal(t.getSettings().torch, false)
})

test('focusing on a point: only where the camera has a focus or exposure mode', () => {
  assert.equal(canPoint(track({ zoom: { min: 0.5, max: 2 }, torch: true })), false)
  assert.equal(canPoint(track({ focusMode: ['continuous'] })), true)
})

test('stream: the newest request wins and no camera is left on', async () => {
  calls = []
  let go
  hold = new Promise((r) => { go = r })
  const a = openCamera({ facing: 'environment' })
  await settle()
  const b = openCamera({ facing: 'user' }), c = openCamera({ facing: 'environment' })
  go()
  hold = null
  assert.equal(await a, null)
  assert.equal(await b, null)
  const s = await c
  assert.deepEqual(calls.map((x) => x.t.readyState), ['ended', 'live'])
  assert.equal(await openCamera({ facing: 'environment' }), s) // the one that's on is used again
  stopCamera()
  assert.equal(s.t.readyState, 'ended')
  // closed while still opening
  calls = []
  hold = new Promise((r) => { go = r })
  const late = openCamera({ facing: 'user' })
  await settle()
  stopCamera()
  go()
  hold = null
  assert.equal(await late, null)
  assert.equal(calls[0].t.readyState, 'ended')
})

test('camera sizes are always asked for lying down', async () => {
  calls = []
  await openCamera({ facing: 'user', size: 1 })
  const { width, height } = calls[0].video
  assert.ok(width.ideal > height.ideal)
  stopCamera()
})
