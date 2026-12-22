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
const { createTrack, timeText, trackAt, withLight } = await import('../src/lib/videoTrack.js')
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
