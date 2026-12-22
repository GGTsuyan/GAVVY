// Gavvy Cam videos: what gets remembered while recording, the kind of file, and the microphone
import test from 'node:test'
import assert from 'node:assert/strict'

let asked = [], refuse = null
const track = () => ({ readyState: 'live', getCapabilities: () => ({}), stop() { this.readyState = 'ended' } })
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: {
  async getUserMedia(c) {
    asked.push(c)
    if (refuse?.(c)) throw Object.assign(new Error('no'), { name: 'NotAllowedError' })
    const v = track()
    return { getVideoTracks: () => [v], getTracks: () => [v] }
  },
} } })
const { openCamera, stopCamera } = await import('../src/lib/cameraSession.js')
const { createLight, createTrack, timeText, trackAt, withLight } = await import('../src/lib/videoTrack.js')
const { pickType } = await import('../src/lib/videoRecorder.js')

test('only changes are remembered, timed from the first frame', () => {
  const t = createTrack()
  for (let i = 0; i < 90; i++) t.frame(500 + i / 30, i < 30 ? 1 : 2, i < 60 ? 0 : 0.5)
  assert.deepEqual(t.list, [[0, 1, 0], [1, 2, 0], [2, 2, 0.5]])
  assert.ok(Math.abs(t.seconds - 89 / 30) < 1e-9)
})

test('every frame plays back with the zoom and light it was shown with', () => {
  const t = createTrack(), shown = []
  for (let i = 0; i < 300; i++) {
    const at = i / 30, crop = 1 + Math.abs(Math.sin(i / 20)) * 3, ev = Math.round(Math.cos(i / 30) * 20) / 20
    t.frame(at, crop, ev)
    shown.push([at, crop, ev])
  }
  for (const [at, crop, ev] of shown) for (const off of [-0.004, 0, 0.004]) { // files round their times
    const s = trackAt(t.list, at + off)
    assert.ok(Math.abs(s.crop - crop) < 0.001 && Math.abs(s.ev - ev) < 0.001, `at ${at}`)
  }
  assert.deepEqual(trackAt(t.list, 999), { crop: t.list.at(-1)[1], ev: t.list.at(-1)[2] })
})

test('a video without a track plays as it is', () => {
  assert.deepEqual(trackAt([], 3), { crop: 1, ev: 0 })
  const edits = { dev: {} }
  assert.equal(withLight(edits, 0), edits)
})

test('light while recording adds to the exposure and leaves the edits alone', () => {
  const edits = { preset: 'gold', dev: { light: { exp: 0.5 } } }
  assert.equal(withLight(edits, 1).dev.light.exp, 1.5)
  assert.equal(edits.dev.light.exp, 0.5)
})

test('times', () => {
  assert.deepEqual([0, 9.9, 61, 3600 + 125].map(timeText), ['0:00', '0:09', '1:01', '1:02:05'])
  assert.equal(timeText(undefined), '0:00')
})

test('mp4 first, then webm, then whatever the browser picks', () => {
  assert.equal(pickType(() => true, true), 'video/mp4;codecs=avc1.640028,mp4a.40.2')
  assert.equal(pickType(() => true, false), 'video/mp4;codecs=avc1.640028')
  assert.equal(pickType((t) => t === 'video/mp4', true), 'video/mp4')
  assert.equal(pickType((t) => t.includes('webm'), true), 'video/webm;codecs=vp9,opus')
  assert.equal(pickType(() => false, true), '')
})

test('the microphone is only asked for with sound, together with the camera', async () => {
  asked = []
  await openCamera({ facing: 'user' })
  await openCamera({ facing: 'user', size: 2, video: true, sound: true })
  assert.equal(asked.length, 2)
  assert.equal(asked[0].audio, false)
  assert.ok(asked[1].audio && asked[1].video.width.ideal === 1920)
  stopCamera()
})

test('microphone refused: the camera opens without it', async () => {
  asked = []
  refuse = (c) => c.audio
  assert.ok(await openCamera({ facing: 'user', size: 2, video: true, sound: true }))
  assert.deepEqual(asked.map((c) => Boolean(c.audio)), [true, false])
  refuse = null
  stopCamera()
})

test('a crop or a turn made later sits on top of the zoom and the mirror of the camera', async () => {
  const { layoutOf, mappingOf, toSource } = await import('../src/lib/develop/geometry.js')
  const { resolve } = await import('../src/lib/develop/model.js')
  for (const dev of [{}, { crop: { ar: 'free', x: 0.1, y: 0.05, w: 0.4, h: 0.3 } }, { geo: { rot: 90, str: 7, v: 20 }, optics: { dist: 30 }, crop: { ar: 'free', x: 0.5, y: 0.3, w: 0.3, h: 0.6 } }, { geo: { flip: true, rot: 270 }, crop: { ar: '4:5' } }]) {
    const p = resolve({ renderVersion: 5, preset: 'none', dev }), layout = layoutOf(p, 1080, 1920, 800)
    const plain = mappingOf(p, layout), filmed = mappingOf(p, layout, { mirror: true, zoom: 2.5 })
    for (const [x, y] of [[0, 0], [1, 0], [0.3, 0.8], [1, 1]]) {
      const a = toSource(plain, x, y), b = toSource(filmed, x, y)
      assert.ok(Math.abs(b[0] - (0.5 - (a[0] - 0.5) / 2.5)) < 1e-9 && Math.abs(b[1] - (0.5 + (a[1] - 0.5) / 2.5)) < 1e-9)
    }
  }
})

test('the light of a moment gives the same settings back until it changes', () => {
  const light = createLight(), e = { dev: {} }, a = light(e, 0.5)
  assert.equal(light(e, 0.5), a)
  assert.notEqual(light(e, 0.55), a)
  assert.equal(light(e, 0), e)
})

test('a saved video is as sharp as the original, up to 1080p, and always even', async () => {
  const { rateOf, sizeOf } = await import('../src/lib/videoExport.js')
  const size = (dev, w, h, o) => { const s = sizeOf({ renderVersion: 5, preset: 'none', ratio: '1:1', dev, ...o }, w, h); return `${s.w}x${s.h}` }
  const orig = { crop: { ar: 'orig' } }
  assert.equal(size(orig, 1080, 1920), '1080x1920')
  assert.equal(size(orig, 1920, 1080, { preset: 'vga' }), '1920x1080') // a look's own size is for photos
  assert.equal(size(orig, 3840, 2160), '1920x1080')
  assert.equal(size(orig, 640, 360), '640x360')
  assert.equal(size({}, 1080, 1920), '1080x1080')
  assert.equal(size({ ...orig, geo: { rot: 90 } }, 1080, 1920), '1920x1080')
  for (let i = 0; i < 300; i++) {
    const w = 0.06 + (i * 37 % 94) / 100, h = 0.06 + (i * 53 % 94) / 100
    const s = sizeOf({ renderVersion: 5, preset: i % 5 ? 'none' : 'polaroid', dev: { crop: { ar: 'free', x: 0, y: 0, w, h } } }, 1080, 1920)
    assert.ok(s.w % 2 === 0 && s.h % 2 === 0 && Math.min(s.w, s.h) <= 1080 && Math.max(s.w, s.h) <= 1920 && Math.min(s.w, s.h) > 60, JSON.stringify(s))
  }
  assert.equal(rateOf({ preset: 'none', dev: {} }, 1080, 1920, 30), 16588800)
  assert.ok(rateOf({ preset: 'mono', dev: {} }, 1080, 1920, 60) > 45e6)
})
