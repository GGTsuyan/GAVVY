// Gavvy Cam videos. They stay on this phone, in their own IndexedDB: nothing here talks to a server.
//   videos: { id, by, at, date, type, bytes, w, h, dur, poster, mirror, track, edits, sound, from: 'camera' | 'import' }
//           open: a recording that never got finished (the app was closed), see tidyVideos
//   parts:  the file itself, exactly as it was recorded or picked, in pieces under [id, 0], [id, 1]...
//           Pieces are saved while recording, so a crash costs a second, and long videos never sit in memory.
//           Also under ['making-...', n]: a finished video on its way to the phone's Photos, see createDraft.
// `by` is who was signed in. Like everything else saved on the phone it stays after signing out,
// but only that person gets to see it.
import { useEffect, useState } from 'react'
import { DEVELOP_VERSION } from './develop/model.js'
import { renderCanvas, toBlob } from './retro.js'
import { trackAt, withLight } from './videoTrack.js'

let dbp = null
const open = () => {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('gavvy-videos', 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('videos', { keyPath: 'id' }); r.result.createObjectStore('parts') }
    r.onsuccess = () => { r.result.onclose = () => { dbp = null }; res(r.result) }
    r.onerror = () => rej(r.error)
  }).catch((e) => { dbp = null; throw e })
  return dbp
}
async function run(mode, fn, again = true) {
  const db = await open()
  let t
  try { t = db.transaction(['videos', 'parts'], mode) } catch (e) {
    dbp = null // phones drop the connection while the app is in the background
    if (again) return run(mode, fn, false)
    throw e
  }
  return new Promise((res, rej) => {
    const req = fn(t.objectStore('videos'), t.objectStore('parts'))
    t.oncomplete = () => res(req?.result)
    t.onabort = () => rej(t.error || new Error('Not saved'))
  })
}
const all = (id) => IDBKeyRange.bound([id], [id, []])

const listeners = new Set()
const changed = () => listeners.forEach((f) => f())

// Newest first, without the files
export const listVideos = async (by) => (await run('readonly', (v) => v.getAll())).filter((x) => !x.open && x.by === by).sort((a, b) => b.at - a.at)
export async function videoFile({ id, type }) {
  const parts = await run('readonly', (v, p) => p.getAll(all(id)))
  if (!parts.length) throw new Error('The file is gone')
  return new Blob(parts, { type })
}
export async function saveVideo(video) { await run('readwrite', (v) => v.put(video)); changed() }
export async function updateVideo(id, patch) {
  await run('readwrite', (v) => { const r = v.get(id); r.onsuccess = () => { if (r.result) v.put({ ...r.result, ...patch }) } })
  changed()
}
export async function removeVideo(id) {
  await run('readwrite', (v, p) => { v.delete(id); p.delete(all(id)) })
  changed()
}

export function useVideos(by) {
  const [videos, setVideos] = useState([])
  useEffect(() => {
    let alive = true
    const load = () => listVideos(by).then((xs) => { if (alive) setVideos(xs) }, () => {}) // no storage: nothing to show
    load()
    listeners.add(load)
    return () => { alive = false; listeners.delete(load) }
  }, [by])
  return videos
}

// Saves a file piece by piece. A piece that doesn't fit, and all after it, stay in memory so none are lost.
export function createFile(id, type) {
  let count = 0, bytes = 0, queue = Promise.resolve(), error = null
  const kept = []
  return {
    // video: saved along with it
    add(blob, video) {
      bytes += blob.size
      queue = queue.then(async () => {
        if (!error) {
          try {
            await run('readwrite', (v, p) => { p.put(blob, [id, count]); if (video) v.put(video) })
            count++
            return
          } catch (e) { error = e }
        }
        kept.push(blob)
      })
      return queue
    },
    async blob() {
      await queue
      return new Blob([...(count ? await run('readonly', (v, p) => p.getAll(all(id))) : []), ...kept], { type })
    },
    get bytes() { return bytes },
    get error() { return error },
  }
}

// A file in the making that may still go back to correct what it wrote (see videoExport.js)
const MAKING = 'making-'
export function createDraft() {
  const id = MAKING + crypto.randomUUID(), sizes = []
  let size = 0
  return {
    // data: bytes, at: where they belong. Resolves once they're saved
    async write(data, at) {
      if (at > size) throw new Error('A piece is missing')
      const till = at + data.length
      for (let i = 0, from = 0; i < sizes.length && from < till; from += sizes[i++]) {
        const a = Math.max(at, from), b = Math.min(till, from + sizes[i])
        if (a >= b) continue
        const part = new Uint8Array(await (await run('readonly', (v, p) => p.get([id, i]))).arrayBuffer())
        part.set(data.subarray(a - at, b - at), a - from)
        await run('readwrite', (v, p) => p.put(new Blob([part]), [id, i]))
      }
      if (till <= size) return
      const more = new Blob([data.subarray(size - at)])
      await run('readwrite', (v, p) => p.put(more, [id, sizes.length]))
      sizes.push(more.size)
      size = till
    },
    async blob(type) {
      const blob = new Blob(await run('readonly', (v, p) => p.getAll(all(id))), { type })
      if (blob.size !== size) throw new Error('A piece is missing')
      return blob
    },
    remove: () => run('readwrite', (v, p) => p.delete(all(id))),
  }
}

// ---------- space ----------
// Bytes this app may still use, or Infinity when the browser doesn't say
export async function freeSpace() {
  try { const { quota, usage } = await navigator.storage.estimate(); return Number.isFinite(quota) ? quota - usage : Infinity } catch { return Infinity }
}
// Ask the phone once not to clear them when it runs low
export async function keepVideos() {
  try {
    if (localStorage.getItem('gavvy-videos-kept') || await navigator.storage.persisted()) return
    localStorage.setItem('gavvy-videos-kept', '1')
    await navigator.storage.persist()
  } catch { /* not this browser */ }
}
export const sizeText = (bytes) => (bytes < 1e9 ? `${Math.max(1, Math.round(bytes / 1e6))} MB` : `${(bytes / 1e9).toFixed(1)} GB`)
export const storeError = (e) => (/quota|space|full/i.test(`${e?.name} ${e?.message}`) ? 'This phone’s storage is full' : 'This browser can’t keep videos (is it a private window?)')

// ---------- reading a video ----------
const once = (el, event, ms) => new Promise((res, rej) => {
  const done = (f, v) => { clearTimeout(timer); el.removeEventListener(event, yes); el.removeEventListener('error', no); f(v) }
  const yes = () => done(res), no = () => done(rej, new Error('This phone can’t play that video'))
  const timer = setTimeout(() => done(rej, new Error('The video took too long to open')), ms)
  el.addEventListener(event, yes)
  el.addEventListener('error', no)
})
// A <video> showing the first picture of a file. Recordings often don't say how long they are until they've
// been searched to the end.
// ms: how long it may take
export async function openVideo(url, video = document.createElement('video'), ms) {
  video.playsInline = true
  video.setAttribute('playsinline', '')
  video.preload = 'auto'
  const ready = once(video, 'loadedmetadata', ms || 15000)
  video.src = url
  video.load()
  await ready
  if (!video.videoWidth) throw new Error('This phone can’t play that video')
  if (!Number.isFinite(video.duration)) {
    video.currentTime = 1e7
    for (let i = 0; i < 40 && !Number.isFinite(video.duration); i++) await new Promise((r) => setTimeout(r, 50))
  }
  await seekTo(video, 0.001, ms) // iPhones only show a picture once something is asked for
  return video
}
export async function seekTo(video, seconds, ms = 8000) {
  if (video.currentTime === seconds && !video.seeking && video.readyState >= 2) return
  const there = once(video, 'seeked', ms)
  video.currentTime = seconds
  await there
}
export function closeVideo(video) {
  video.pause()
  video.removeAttribute('src')
  video.load() // lets go of the file and the decoder
}

// Its real size and length, and a small picture with the look on it
export async function readVideo(file, { edits, mirror, track, date }) {
  const url = URL.createObjectURL(file), video = document.createElement('video')
  video.muted = true
  try {
    await openVideo(url, video)
    const { duration, videoWidth: w, videoHeight: h, audioTracks } = video
    const out = { w, h, sound: audioTracks ? audioTracks.length > 0 : undefined, ...(Number.isFinite(duration) && { dur: duration }) }
    const at = Math.min(0.2, (out.dur || 0) / 2)
    try {
      await seekTo(video, at)
      const { crop, ev } = trackAt(track, at)
      out.poster = await toBlob(renderCanvas(video, withLight(edits, ev), new Date(date), 480, { mirror, zoom: crop }), 0.82)
    } catch { /* it can do without */ }
    return out
  } finally {
    closeVideo(video)
    URL.revokeObjectURL(url)
  }
}

async function complete(video) {
  const { sound, ...info } = await readVideo(await videoFile(video), video).catch(() => ({}))
  await updateVideo(video.id, info.poster ? info : { ...info, tries: (video.tries || 0) + 1 })
}
// Everything about a new recording is known and saved already; this adds the picture and the exact length
export const finishVideo = (video) => complete(video).catch(() => {})

const STALE = 10000
// Finishes what was cut short: recordings from when the app was closed, and missing pictures
export async function tidyVideos() {
  run('readwrite', (v, p) => p.delete(IDBKeyRange.bound([MAKING], [`${MAKING}~`]))).catch(() => {}) // drafts of last time
  const rows = await run('readonly', (v) => v.getAll()).catch(() => [])
  for (const row of rows) {
    try {
      if (row.open) {
        if (Date.now() - row.beat < STALE) continue // still being made
        const [part] = await run('readonly', (v, p) => p.getAllKeys(all(row.id), 1))
        if (!part) { await removeVideo(row.id); continue }
        delete row.open
        await saveVideo(row)
      }
      if (!row.poster && (row.tries || 0) < 3) await complete(row)
    } catch { /* next time */ }
  }
}

// ---------- from the library ----------
const PIECE = 16e6
export const isVideo = (file) => file.type.startsWith('video/') || (!file.type && /\.(mov|mp4|m4v|webm|3gp)$/i.test(file.name))

// Copies a picked video into this phone's own storage. onProgress(0..1). Returns the new video.
export async function importVideo(file, { by, edits, onProgress = () => {} }) {
  const date = file.lastModified || Date.now(), type = file.type || (/\.mov$/i.test(file.name) ? 'video/quicktime' : 'video/mp4')
  // The whole picture, whatever its shape
  const own = { ...edits, renderVersion: DEVELOP_VERSION, dev: { ...edits.dev, crop: { ar: 'orig' } } }
  const base = { id: crypto.randomUUID(), by, at: Date.now(), date, type, mirror: false, track: [], edits: own, from: 'import' }
  const { sound = true, ...info } = await readVideo(file, base)
  if (await freeSpace() < file.size * 1.05) throw new Error('This phone doesn’t have enough space for that video')
  const video = { ...base, sound, ...info, bytes: file.size }
  const out = createFile(video.id, type)
  try {
    for (let at = 0; at < file.size && !out.error; at += PIECE) {
      await out.add(file.slice(at, at + PIECE), { ...video, open: true, beat: Date.now() })
      onProgress(Math.min(1, (at + PIECE) / file.size))
    }
    if (out.error) throw out.error
    await saveVideo(video)
  } catch (e) {
    await removeVideo(video.id).catch(() => {})
    throw new Error(storeError(e))
  }
  keepVideos()
  return video
}
