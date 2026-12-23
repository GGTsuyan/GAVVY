// Saves a Gavvy Cam video as a new mp4 with everything on it: the look, the shape, the date, and the zoom and light
// from while it was recorded. One picture at a time is read, drawn by the same engine as the preview (always the full
// way, never the quick one), compressed by the phone and put in its storage, so long videos never sit in memory.
// The sound is copied as it is. The original is only read.
import { Conversion, Input, BlobSource, MATROSKA, MP4, Mp4OutputFormat, Output, QTFF, Quality, StreamTarget, WEBM, canEncodeAudio, getFirstEncodableVideoCodec } from 'mediabunny'
import { createDraft, freeSpace, sizeText, storeError } from './camvideos.js'
import { createStack } from './frameStack.js'
import { createEngine } from './develop/engine.js'
import { layoutOf } from './develop/geometry.js'
import { get, resolve, set } from './develop/model.js'
import { drawStamp } from './retro.js'
import { createLight, trackAt } from './videoTrack.js'

const FULL = { short: 1080, long: 1920 } // the biggest it gets
const SMALL = { short: 720, long: 1280 } // and for the shared gallery
const LEAST = 240 // phones can't compress very small pictures
const PIECE = 4 * 1024 * 1024
const AUDIO_RATE = 192000

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
// code: 'sound' = only possible without the sound, so ask first
const problem = (message, code = 'no') => Object.assign(new Error(message), { code })

// How big the saved video is: as sharp as the original, up to 1080p. The size a look has for photos doesn't count.
// long: what to ask the engine for. w, h: even, as video needs; an odd last row or column is left out
export function sizeOf(edits, w, h, most = FULL) {
  const p = resolve(edits), { natural } = layoutOf(p, w, h, 1000), own = layoutOf(p, w, h, natural)
  const short = Math.min(own.w, own.h), long = Math.max(own.w, own.h)
  const k = Math.min(Math.max(1, LEAST / short), most.short / short, most.long / long)
  const out = layoutOf(p, w, h, Math.round(natural * k))
  return { long: Math.round(natural * k), w: out.w - out.w % 2, h: out.h - out.h % 2 }
}
// Bits per second: about 16 million for 1080p at 30 pictures a second, like the iPhone itself. Moving grain needs
// half as much again, or it gets smeared
export function rateOf(edits, w, h, fps) {
  const { fx, film } = resolve(edits)
  return Math.round(Math.max(2e6, w * h * (fx.grain || film.noise ? 12 : 8) * Math.min(2, Math.max(1, fps / 30))))
}

const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
// Draws one picture of the video. Returns the canvas it's on.
function createFrames({ mirror, track, edits, date }, { long, w, h }, turned, start) {
  const canvas = document.createElement('canvas'), engine = createEngine(canvas, { keep: true })
  if (!engine) return null
  const light = createLight(), { stamp } = resolve(edits)
  // The engine turns it upright in the same go
  const own = turned ? { ...edits, dev: set(edits.dev, 'geo.rot', (get(edits.dev, 'geo.rot') + turned) % 360) } : edits
  let flat = null, over = null, copy = null
  const open = edits.cam?.time || 0 // recorded with a slow shutter: add the frames up, as the camera screen did
  let stack = open ? createStack() : null
  const flatten = (frame) => {
    copy ??= canvasOf(frame.displayWidth, frame.displayHeight)
    copy.getContext('2d').drawImage(frame, 0, 0)
    return copy
  }
  async function blurred(frame, seconds) {
    for (let tries = 0; tries < 30; tries++) {
      if (stack?.add(copy ? flatten(frame) : frame, open, seconds) || stack?.add(flatten(frame), open, seconds)) return stack.canvas
      stack?.dispose()
      await wait(100) // the graphics chip was taken away for a moment
      stack = createStack()
    }
    throw new Error('the slow shutter could not be drawn')
  }
  const paint = (source, seconds) => {
    const { crop, ev } = trackAt(track, seconds)
    return engine.draw(source, light(own, ev), { long, mirror, zoom: crop, time: seconds })
  }
  return {
    async draw(sample) {
      const seconds = start + sample.timestamp, frame = sample.toVideoFrame()
      try {
        const slow = open ? await blurred(frame, seconds) : null
        for (let tries = 0; ; tries++) {
          if (paint(slow || (copy ? flatten(frame) : frame), seconds)) break
          if (engine.error || tries > 30) throw engine.error || new Error('the picture could not be drawn')
          if (engine.lost) await wait(100) // phones may take the graphics chip away for a moment
          else flatten(frame) // no video frames to the graphics chip here
        }
      } finally { frame.close() }
      if (!stamp && canvas.width === w && canvas.height === h) return canvas
      flat ??= canvasOf(w, h)
      const ctx = flat.getContext('2d')
      ctx.drawImage(canvas, 0, 0)
      if (stamp && !over) {
        over = canvasOf(canvas.width, canvas.height)
        drawStamp(over.getContext('2d'), canvas.width, canvas.height, new Date(date))
      }
      if (over) ctx.drawImage(over, 0, 0)
      return flat
    },
    dispose() { engine.dispose(true); stack?.dispose() },
  }
}

// Keeps the screen on, also after the app was out of sight for a moment. Returns a function that ends it
export function stayAwake() {
  let lock = null, over = false
  const ask = () => { if (!document.hidden) try { navigator.wakeLock?.request('screen').then((l) => { if (over) l.release(); else lock = l }, () => {}) } catch { /* the screen may dim */ } }
  document.addEventListener('visibilitychange', ask)
  ask()
  return () => {
    over = true
    document.removeEventListener('visibilitychange', ask)
    lock?.release().catch(() => {})
  }
}

// file: the original. silent: without sound. onProgress(0..1). signal: stops it, nothing is left behind.
// rate: makes the small one for the shared gallery, with at most this many bits per second.
// While the app is out of sight it waits. Returns { blob, w, h, sound, remove() }; call remove() when the blob is done with.
export async function exportVideo(file, video, { silent = false, rate, onProgress = () => {}, signal }) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') throw problem('This phone can’t make videos with a look. It needs iOS 16.4 or newer.')
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF, WEBM, MATROSKA] })
  const draft = createDraft()
  let frames = null, conversion = null, canceling = null, pause = null, goOn = () => {}, hidden = false, full = null
  const onHidden = () => {
    if (document.hidden) { hidden = true; pause?.abort() } else goOn()
  }
  const onStop = () => { canceling = conversion?.cancel(); goOn() }
  document.addEventListener('visibilitychange', onHidden)
  signal.addEventListener('abort', onStop)
  const rest = stayAwake()
  try {
    const picture = await input.getPrimaryVideoTrack().catch(() => null), sound = picture && !silent ? await input.getPrimaryAudioTrack() : null
    if (!picture) throw problem('This phone can’t read that video.')
    const turned = await picture.getFlip() ? 0 : await picture.getRotation()
    const start = Math.max(0, await input.getFirstTimestamp([picture, sound].filter(Boolean)))
    const { averagePacketRate: fps } = await picture.computePacketStats(90)
    const size = sizeOf(video.edits, await picture.getDisplayWidth(), await picture.getDisplayHeight(), rate && SMALL)
    const bitrate = Math.min(rateOf(video.edits, size.w, size.h, fps), rate || Infinity), quality = new Quality({ bitrate })

    const need = ((await input.computeDuration()) - start) * (bitrate + AUDIO_RATE) / 8 + PIECE
    if (await freeSpace() < need) throw problem(`This phone needs about ${sizeText(need)} of free space for it.`)
    const codec = await getFirstEncodableVideoCodec(['avc', 'hevc'], { width: size.w, height: size.h, quality })
    frames = codec && createFrames(video, size, turned, start)
    if (!frames) throw problem('This phone can’t make videos with a look.')

    // Sound from an iPhone is AAC and just gets copied. Other kinds may not play in Photos.
    const other = sound && await sound.getCodec() !== 'aac' && await canEncodeAudio('aac', { numberOfChannels: await sound.getNumberOfChannels(), sampleRate: await sound.getSampleRate() })
    signal.throwIfAborted()
    conversion = await Conversion.init({
      input,
      output: new Output({
        format: new Mp4OutputFormat({ fastStart: rate ? 'in-memory' : false }), // the small one starts playing before all of it is there
        target: new StreamTarget(new WritableStream({ write: ({ data, position }) => draft.write(data, position).catch((e) => { full = e; throw e }) }), { chunked: true, chunkSize: PIECE }),
      }),
      tracks: 'primary',
      trim: { start },
      // rotate: undoes the file's own turn, which the engine does instead of an extra copy of every picture
      video: { codec, quality, forceTranscode: true, rotate: (360 - turned) % 360, process: frames.draw, processedWidth: size.w, processedHeight: size.h },
      audio: silent ? { discard: true } : other ? { codec: 'aac' } : {},
      tags: { creationTime: new Date(video.date) },
      showWarnings: false,
    })
    const left = conversion.discardedTracks.filter((t) => t.reason !== 'discarded_by_user').map((t) => t.track.type)
    if (left.includes('video')) throw problem('This phone can’t read that video.')
    if (left.includes('audio')) throw problem('This phone can’t copy the sound of this video.', 'sound')
    conversion.onProgress = onProgress
    while (conversion.state !== 'done') {
      signal.throwIfAborted()
      if (document.hidden) { await new Promise((r) => { goOn = r }); continue }
      pause = new AbortController()
      await conversion.execute({ pauseSignal: pause.signal })
    }
    return { blob: await draft.blob('video/mp4'), w: size.w, h: size.h, sound: Boolean(sound), remove: () => draft.remove().catch(() => {}) }
  } catch (e) {
    await canceling?.catch(() => {})
    await draft.remove().catch(() => {})
    if (signal.aborted || e.code === 'no' || e.code === 'sound') throw e
    console.warn('Gavvy Cam video:', e)
    if (full) throw problem(`${storeError(full)}.`)
    throw problem(hidden ? 'It stopped while the app was out of sight. Try again and keep Gavvy open.' : `Something went wrong: ${e?.message || e}`)
  } finally {
    document.removeEventListener('visibilitychange', onHidden)
    signal.removeEventListener('abort', onStop)
    rest()
    frames?.dispose()
    input.dispose()
  }
}
