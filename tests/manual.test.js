import test from 'node:test'
import assert from 'node:assert/strict'
import { AUTO, isoStops, plan, timeStops } from '../src/lib/cameraManual.js'
import { camOf, copyable, resolve, toLegacy, upgrade } from '../src/lib/develop/model.js'
import { whiteBalance } from '../src/lib/develop/bake.js'
import { defaultEdits } from '../src/lib/retro.js'
import { developer, labOf } from './look-color.js'

const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)
const HW = { iso: { min: 100, max: 3200 }, time: { min: 1 / 8000, max: 1 / 4 }, wb: { min: 2850, max: 7000 } }

test('auto changes nothing and asks the camera for nothing', () => {
  for (const hw of [null, HW]) assert.deepEqual(plan(AUTO, hw), { ask: {}, gain: 0, wb: 0, stack: 0 })
})

test('without a camera that can be set, the picture does ISO and white balance in real units', () => {
  assert.equal(plan({ ...AUTO, iso: 800 }, null).gain, 2)
  assert.equal(plan({ ...AUTO, iso: 100 }, null).gain, -1)
  assert.equal(plan({ ...AUTO, iso: 200 }, null).gain, 0)
  assert.ok(plan({ ...AUTO, wb: 3200 }, null).wb < 0 && plan({ ...AUTO, wb: 8000 }, null).wb > 0)
  near(plan({ ...AUTO, wb: 5500 }, null).wb, 0)
  // Everything on the scales fits in what's saved
  for (const iso of isoStops(null)) { const p = plan({ ...AUTO, iso }, null); near(camOf({ cam: p }).gain, p.gain) }
  for (const wb of [2500, 10000]) { const p = plan({ ...AUTO, wb }, null); near(camOf({ cam: p }).wb, p.wb) }
})

test('a slow shutter adds up frames and only offers what is really possible', () => {
  assert.deepEqual(plan({ ...AUTO, time: 0.5 }, null), { ask: {}, gain: 0, wb: 0, stack: 0.5 })
  assert.ok(timeStops(null, true).every((t) => t >= 1 / 16))
  assert.deepEqual(timeStops(null, false), [])
  assert.ok(timeStops(HW, false).every((t) => t < 1 / 16) && timeStops(HW, true).includes(2))
})

test('a camera that can be set does the work itself', () => {
  const p = plan({ iso: 800, time: 1 / 500, wb: 3200 }, HW)
  assert.deepEqual([p.gain, p.wb, p.stack], [0, 0, 0])
  assert.equal(p.ask.exposureMode, 'manual')
  assert.equal(p.ask.iso, 800)
  near(p.ask.exposureTime, 20)
  assert.equal(p.ask.colorTemperature, 3200)
  const wide = plan({ ...AUTO, wb: 10000 }, HW) // further than the camera goes: the rest in the picture
  assert.equal(wide.ask.colorTemperature, 7000)
  assert.ok(wide.wb > 0 && wide.wb < plan({ ...AUTO, wb: 10000 }, null).wb)
  assert.equal(plan({ ...AUTO, iso: 400 }, HW, { iso: 50, time: 1 / 100 }).ask.exposureTime, 100) // the shutter stays where it was
})

test('ISO is stops of light, with more noise the higher it goes', () => {
  const grey = (gain) => { const v = developer({ ...defaultEdits({ preset: 'none' }), cam: { gain } })([60, 60, 60])[1] / 255; return ((v + 0.055) / 1.055) ** 2.4 }
  near(Math.log2(grey(1) / grey(0)), 1, 0.12)
  near(Math.log2(grey(-1) / grey(0)), -1, 0.02)
  const noise = [-2, -1, 0, 1, 2, 3].map((gain) => resolve({ ...defaultEdits({ preset: 'digicam' }), cam: { gain } }).film.noise)
  for (let i = 1; i < noise.length; i++) assert.ok(noise[i] > noise[i - 1])
  assert.equal(resolve({ ...defaultEdits({ preset: 'gold' }), cam: { gain: 2 } }, true).cam.gain, 0) // the original stays the original
})

test('white balance: white paper goes blue or orange along daylight, never green or pink', () => {
  const white = (k) => labOf(developer({ ...defaultEdits({ preset: 'none' }), cam: { wb: plan({ ...AUTO, wb: k }, null).wb } })([128, 128, 128]))
  assert.ok(white(3200).b < -0.03 && white(8000).b > 0.02)
  near(white(5500).C, 0, 1e-3)
  let last = -1
  for (const k of [2500, 3000, 4000, 5500, 7000, 10000]) { const w = white(k); assert.ok(w.b > last, `${k}`); last = w.b }
  near(white(3200).L, white(5500).L, 0.035)
  assert.ok(whiteBalance(0, 0, 0).length)
})

test('settings by hand are kept with the photo, not copied to others', () => {
  const e = { ...defaultEdits({ preset: 'gold' }), cam: { gain: 1, wb: -80 } }
  assert.deepEqual(upgrade(e).cam, e.cam)
  assert.equal(copyable(e).cam, undefined)
  assert.ok(toLegacy(e).ev > 1 && toLegacy(e).warm < 0)
  assert.deepEqual(camOf({ cam: { gain: 'x', wb: Infinity } }), { gain: 0, wb: 0 })
})
