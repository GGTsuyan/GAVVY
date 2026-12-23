import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { LOOKS } from '../src/lib/develop/looks.js'
import { LOOKS_BEFORE } from '../src/lib/develop/looksBefore.js'
import { CHART, GREYS, LIGHTS, PRIMARIES, SKIN, atLight, developer, labOf } from './look-color.js'

const edits = (preset, strength = 1, dev = {}) => ({ renderVersion: 5, looks: 2, preset, strength, dev })
// Film with colour, fitted to its data sheet
const TARGETS = JSON.parse(fs.readFileSync(new URL('./film-targets.json', import.meta.url)))
const color = LOOKS.filter((l) => l.id !== 'none' && !l.film.mono)
const apart = (a, b) => Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b)
const turn = (a, b) => (b.h - a.h + 540) % 360 - 180
const chart = (e) => { const f = developer(e); return CHART.map((c) => labOf(f(c))) }
const average = (a, b) => a.reduce((n, v, i) => n + apart(v, b[i]), 0) / a.length

test('film looks are what the data sheets say, and closer than before', () => {
  const off = (e, id) => { const f = developer(e), want = TARGETS[id].map(labOf); return average(TARGETS.phone.map((c) => labOf(f(c))), want) }
  for (const id of Object.keys(TARGETS)) {
    if (id === 'about' || id === 'phone') continue
    // Green 400 has extra on top: its maker's own sheet doesn't say enough, see looks.js
    const now = off(edits(id), id)
    assert.ok(now < (id === 'green' ? 0.03 : 0.017), `${id}: ${now}`)
    if (LOOKS_BEFORE.some((l) => l.id === id)) assert.ok(now < 0.6 * off({ renderVersion: 5, preset: id, strength: 1, dev: {} }, id), id)
  }
})

test('skin stays skin in every colour look, from very light to very deep', () => {
  for (const look of color) {
    if (look.id === 'expired') continue // its drift towards pink is the point
    const f = developer(edits(look.id))
    for (const name in SKIN) for (const light of LIGHTS) {
      const from = labOf(atLight(SKIN[name], light)), to = labOf(f(atLight(SKIN[name], light)))
      const what = `${look.id}, ${name} skin at ${light}`
      assert.ok(Math.abs(to.L - from.L) < 0.14, `${what}: brightness ${to.L - from.L}`)
      // Nearly white or black has no hue worth measuring
      if (to.C < 0.015 || to.L > 0.93) continue
      // The data sheets put stronger and redder skin on film than a phone does, most of all in weak light: up to 1.9 times
      const film = !!TARGETS[look.id]
      assert.ok(Math.abs(turn(from, to)) < (to.L < 0.3 ? 45 : 30) && (to.L < 0.3 || (to.h > 10 && to.h < 88)), `${what}: hue ${from.h} -> ${to.h}`)
      assert.ok(to.C < from.C * (film ? 1.9 : 1.5), `${what}: colour ${from.C} -> ${to.C}`)
      if (light === 0 && from.L < 0.85) assert.ok(to.C > from.C * (film ? 0.4 : 0.45) && Math.abs(turn(from, to)) < (film ? 25 : 16), `${what}: colour ${from.C} -> ${to.C}, hue ${from.h} -> ${to.h}`)
    }
  }
})

test('deep skin and dark greys keep their steps', () => {
  for (const look of LOOKS) {
    const f = developer(edits(look.id)), L = (c) => labOf(f(c)).L
    // Instant film holds only 3 to 3.5 stops and pushed film even less in the shadows: that's what they look like
    const short = ['polaroid', 'monopush'].includes(look.id)
    assert.ok(L(SKIN.deep) - L(SKIN['very deep']) > (short ? 0.025 : 0.045) && L(SKIN.brown) - L(SKIN.deep) > 0.07, look.id)
    const greys = GREYS.map(L)
    for (let i = 1; i < greys.length; i++) assert.ok(greys[i] >= greys[i - 1] - 1e-6, `${look.id} grey ${i}`)
    assert.ok(greys[4] - greys[1] > (short ? 0.045 : 0.08), `${look.id} shadows`)
  }
})

test('middle greys are hardly tinted', () => {
  for (const look of LOOKS) assert.ok(labOf(developer(edits(look.id))([119, 119, 119])).C < 0.028, look.id)
})

test('film eases into white, early digital cameras clip', () => {
  const grey = (id, v) => labOf(developer(edits(id))([v, v, v])).L
  for (const id of ['gold', 'pastel', 'cine', 'green', 'polaroid', 'mono']) assert.ok(grey(id, 255) - grey(id, 238) > 0.01 && grey(id, 255) < 0.99, id)
  for (const id of ['digicam', 'cyber', 'party', 'night', 'vga']) assert.ok(grey(id, 247) > 0.995, id)
})

test('no two looks are alike, even before grain, blur and vignette', () => {
  // Real cameras all aim for the same colours, and real films from one maker are close: much further apart would be made up
  const all = LOOKS.map((l) => [l.id, chart(edits(l.id))])
  all.forEach(([a, x], i) => all.slice(0, i).forEach(([b, y]) => assert.ok(average(x, y) > 0.013, `${a} and ${b}: ${average(x, y)}`)))
})

test('strength runs smoothly from the untouched picture to the full look', () => {
  const plain = CHART.map(labOf)
  for (const look of LOOKS.slice(1)) {
    const at = Array.from({ length: 11 }, (_, i) => chart(edits(look.id, i / 10)))
    assert.ok(average(at[0], plain) < 1e-3, look.id)
    const steps = at.slice(1).map((v, i) => average(v, at[i])), whole = steps.reduce((a, b) => a + b)
    assert.ok(Math.max(...steps) < whole * 0.25, `${look.id}: ${steps.map((v) => v.toFixed(4))}`)
  }
})

test('the color mix changes how colours turn out in black and white', () => {
  const plain = developer(edits('mono')), mixed = developer(edits('mono', 1, { mix: { red: [0, 0, 80], blue: [0, 0, -80] } }))
  assert.ok(mixed(PRIMARIES.red)[0] > plain(PRIMARIES.red)[0] + 20)
  assert.ok(mixed(PRIMARIES.blue)[0] < plain(PRIMARIES.blue)[0] - 15)
  assert.ok(Math.abs(mixed([128, 128, 128])[0] - plain([128, 128, 128])[0]) < 0.5)
  const [r, g, b] = mixed(PRIMARIES.red)
  assert.ok(Math.max(r, g, b) - Math.min(r, g, b) < 0.5)
})

test('a look keeps its own tints off skin, never your grading', () => {
  const grade = { grade: { glob: { h: 210, s: 60 } } } // the same on every tone, however bright the look makes it
  const moved = (id) => { const skin = SKIN.medium; return apart(labOf(developer(edits(id))(skin)), labOf(developer(edits(id, 1, grade))(skin))) }
  for (const id of ['gold', 'cine', 'disposable']) assert.ok(moved(id) > moved('none') * 0.8, `${id}: ${moved(id)} of ${moved('none')}`)
})
