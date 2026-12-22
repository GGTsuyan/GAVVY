// Records the camera's own picture and sound. The look is not in the file: what the screen showed is kept
// next to it (videoTrack.js), so the video can get another look later without losing quality.
import { createFile, finishVideo, freeSpace, keepVideos, removeVideo, saveVideo, storeError } from './camvideos.js'
import { createTrack } from './videoTrack.js'

const PIECE_MS = 1000
const RATE = 11e6 // for 1080p
export const LOW_SPACE = 150e6 // about a minute and a half

const MP4 = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01E', 'video/mp4'], WEBM = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
// The first kind of file this browser can make
export function pickType(can, sound) {
  const with_ = (type, codec) => (sound && type.includes('codecs') ? `${type},${codec}` : type)
  return [...MP4.map((t) => with_(t, 'mp4a.40.2')), ...WEBM.map((t) => with_(t, 'opus'))].find((t) => can(t)) || ''
}
export const canRecord = () => typeof MediaRecorder !== 'undefined'

// A recording that couldn't be kept: { blob, date, id, why }. Held on to until it's saved to the phone or let go.
let unsaved = null
export const unsavedVideo = () => unsaved
export function dropUnsaved() {
  if (unsaved) removeVideo(unsaved.id).catch(() => {})
  unsaved = null
}

// Has to be called straight from the tap: some iPhones lose the microphone otherwise. Throws when it can't start.
// onEnd({ video, why, error }): it stopped, and is saved unless there's an error. why: 'done' or what stopped it
export function startRecording(cam, { by, edits, onEnd }) {
  const { stream, mirror, sound, width: w, height: h } = cam.feed
  const mimeType = pickType((t) => MediaRecorder.isTypeSupported(t), sound)
  const rec = new MediaRecorder(stream, {
    ...(mimeType && { mimeType }), videoBitsPerSecond: RATE, audioBitsPerSecond: 128000,
    videoKeyFrameIntervalDuration: PIECE_MS, // mp4 pieces only end at a key frame, and scrubbing is quicker too
  })
  rec.start(PIECE_MS)

  const started = performance.now(), date = Date.now(), track = createTrack()
  const type = (rec.mimeType || mimeType || 'video/mp4').split(';')[0]
  const id = crypto.randomUUID(), file = createFile(id, type)
  let why = null, awake = null
  const now = () => ({
    id, by, at: date, date, type, bytes: file.bytes, w, h, dur: track.seconds,
    mirror, track: track.list, edits, sound, from: 'camera',
  })
  const stop = (reason = 'done') => {
    if (why) return
    why = reason
    if (rec.state !== 'inactive') rec.stop()
  }
  const release = cam.follow({ frame: track.frame, stop })

  rec.ondataavailable = ({ data }) => {
    if (!data.size) return
    file.add(data, { ...now(), open: true, beat: Date.now() }).then(() => { if (file.error) stop('full') })
    freeSpace().then((left) => { if (left < LOW_SPACE / 3) stop('full') })
  }
  rec.onerror = () => stop('interrupted')
  rec.onstop = async () => {
    why ??= 'interrupted' // the camera was taken away
    const video = now()
    release()
    awake?.release().catch(() => {})
    try {
      const blob = await file.blob()
      if (!blob.size) throw Object.assign(new Error('Nothing was recorded'), { empty: true })
      if (file.error) throw file.error
      await saveVideo(video)
      keepVideos()
      onEnd({ video, why })
      finishVideo(video)
    } catch (e) {
      if (!e.empty) {
        const blob = await file.blob().catch(() => null)
        if (blob?.size) unsaved = { id, blob, date, why: storeError(e) }
      }
      onEnd({ why, error: e })
    }
  }
  try { navigator.wakeLock?.request('screen').then((lock) => { if (why) lock.release(); else awake = lock }, () => {}) } catch { /* the screen may dim */ }

  return { stop, get seconds() { return (performance.now() - started) / 1000 } }
}
