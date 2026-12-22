import { useEffect, useState } from 'react'
import { supabase, server, signedIn } from './supabase'
import { createDeletions } from './deletions'
import { createUploads, isRefusal, isStored, refusedWhy } from './uploads'

// Shrink a photo in the browser before uploading (saves free storage).
export async function compressImage(file, maxSize = 1600, quality = 0.82) {
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) throw new Error('Could not read that image')
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality))
}

// Grid previews live next to the photo: 2026/abc.jpg -> 2026/abc.th.jpg
const THUMB_SIZE = 640
export const thumbOf = (path) => (path && /^\d{4}\/[^/]+(?<!\.th)\.jpg$/.test(path) ? path.replace(/\.jpg$/, '.th.jpg') : null)

const blobToDataURL = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob) })

// ---------- uploads: post instantly, upload in the background ----------
// The photo is shrunk and kept on the phone (IndexedDB) under its final
// storage path, so the post can be saved and shown right away. A background
// uploader sends it (small preview first, then the full photo) and keeps
// retrying on bad signal, even after the app is closed and reopened (uploads.js).
const DB_NAME = 'gavvy-photos'
let dbp = null
const idb = () => (dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open(DB_NAME, 1)
  r.onupgradeneeded = () => r.result.createObjectStore('uploads', { keyPath: 'path' })
  r.onsuccess = () => res(r.result)
  r.onerror = () => rej(r.error)
}))
const tx = async (mode, fn) => {
  const db = await idb()
  return new Promise((res, rej) => {
    const t = db.transaction('uploads', mode)
    const out = fn(t.objectStore('uploads'))
    t.oncomplete = () => res(out?.result)
    t.onerror = () => rej(t.error)
  })
}
const local = new Map() // path -> object URL of a photo still waiting to upload
const localReady = (async () => {
  try {
    const rows = await tx('readonly', (st) => st.getAll())
    for (const r of rows || []) { local.set(r.path, URL.createObjectURL(r.blob)); if (r.thumb) local.set(thumbOf(r.path), URL.createObjectURL(r.thumb)) }
    if (rows?.length) setTimeout(runUploads, 1500)
  } catch { /* private mode: uploads just happen while the app is open */ }
})()

async function put(path, blob) {
  const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (!error || isStored(error)) return
  // signed out, every photo gets a 403: that's the sign-in, not this photo
  const { data } = await supabase.auth.getSession()
  if (!data.session) error.status = 401
  throw error
}
const uploads = createUploads({
  list: () => tx('readonly', (st) => st.getAll()),
  put,
  remove: (path) => tx('readwrite', (st) => st.delete(path)),
  thumbOf,
})
const runUploads = () => { if (supabase) uploads.run() }
export const onPhotoRefused = uploads.onRefused // fn(msg), returns unsubscribe
if (typeof window !== 'undefined') window.addEventListener('online', () => { if (supabase) uploads.retryAll() })

// Returns a storage path (cloud) or a data: URL (local mode)
export async function uploadPhoto(file, { maxSize = 1600, quality = 0.82 } = {}) {
  if (!supabase) return blobToDataURL(await compressImage(file, 900, 0.7))
  const blob = await compressImage(file, maxSize, quality)
  const small = await compressImage(file, THUMB_SIZE, 0.78).catch(() => null)
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.jpg`
  local.set(path, URL.createObjectURL(blob))
  if (small) local.set(thumbOf(path), URL.createObjectURL(small))
  try {
    await tx('readwrite', (st) => st.put({ path, blob, thumb: small, at: Date.now() }))
    runUploads()
  } catch {
    // no IndexedDB (private mode): upload now, the old way
    if (small) await put(thumbOf(path), small).catch(() => {})
    await put(path, blob)
  }
  return path
}

// ---------- a Gavvy Cam video, once someone asked to share it ----------
// Sent while they wait, not in the background. Until keep() its path is on the list of files to remove (below), so a
// video that gets cancelled, or cut short because the app was closed, doesn't stay on the server.
const sharing = new Set()
export function createVideoUpload(blob) {
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.mp4`
  let sent = false
  sharing.add(path)
  deletions.add(path)
  return {
    path,
    // Can be called again after it failed, unless the server refused it (code 'refused')
    async send(options) {
      if (!sent) await sendVideo(path, blob, options)
      sent = true
    },
    // Call keep() once an item has it, or drop() to let it go
    keep() { if (sharing.delete(path)) deletions.cancel(path) },
    drop() { if (sharing.delete(path)) deletions.add(path) },
  }
}
// The same request supabase.storage makes, which can't say how far it is
async function sendVideo(path, blob, { signal, onProgress }) {
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error(navigator.onLine ? 'You’re signed out. Sign in and try again.' : 'There’s no internet right now.')
  signal.throwIfAborted()
  const body = new FormData()
  body.append('cacheControl', '31536000')
  body.append('', blob)
  const r = new XMLHttpRequest(), stop = () => r.abort()
  signal.addEventListener('abort', stop)
  try {
    await new Promise((res, rej) => {
      r.upload.onprogress = (e) => onProgress(e.loaded / e.total)
      r.onloadend = res
      r.onabort = rej
      r.open('POST', `${server.url}/storage/v1/object/photos/${path}`)
      r.setRequestHeader('apikey', server.key)
      r.setRequestHeader('Authorization', `Bearer ${data.session.access_token}`)
      r.setRequestHeader('x-upsert', 'false')
      r.send(body)
    })
  } finally { signal.removeEventListener('abort', stop) }
  if (r.status >= 200 && r.status < 300) return
  let error = { status: r.status }
  try { error = { ...JSON.parse(r.responseText), ...error } } catch { /* no signal, or not from the storage itself */ }
  if (isStored(error)) return
  if (isRefusal(error)) throw Object.assign(new Error(`The video couldn’t be sent: ${refusedWhy(error, 'file')}.`), { code: 'refused' })
  throw new Error(navigator.onLine ? 'It didn’t get through.' : 'There’s no internet right now.')
}

// Photos are removed 12s later, so Undo after deleting a post can keep them (deletions.js).
// The store gets fresh items when photos are due, and removes the ones nothing uses.
const deletions = createDeletions({ storage: localStorage, remove: reallyDelete })
export const cancelPhotoDelete = deletions.cancel
export const onPhotosDue = deletions.onDue // fn(), returns unsubscribe
export const removeDuePhotos = deletions.run // fn(isUsed)
export function deletePhoto(path) {
  if (!path || !supabase || direct(path)) return
  deletions.add(path)
}
async function reallyDelete(path) {
  if (sharing.has(path)) throw new Error('Still in use')
  local.delete(path); local.delete(thumbOf(path))
  uploads.forget(path)
  await tx('readwrite', (st) => st.delete(path)).catch(() => {})
  if (uploads.isSending(path)) throw new Error('Still uploading') // it would arrive after the delete
  const paths = [path, thumbOf(path)].filter(Boolean)
  const { data, error } = await supabase.storage.from('photos').remove(paths)
  if (error) throw error
  // The answer lists what was deleted. A file not in it was already gone, or the server
  // didn't allow it (it says nothing about that), so check that no link can be made for it.
  const left = paths.filter((p) => !data?.some((f) => f.name === p))
  if (!left.length) return
  const { data: links, error: e2 } = await supabase.storage.from('photos').createSignedUrls(left, 60)
  if (e2) throw e2
  if (links.some((l) => l.signedUrl) || !(await signedIn())) throw new Error('Not deleted')
}

// Signed links last 7 days. They're kept on the phone so the same link is
// reused across app launches, which lets the browser serve the photo from its
// cache instead of downloading it again. Links are asked for in batches.
const TTL = 60 * 60 * 24 * 7
const URLS_KEY = 'gavvy-photo-urls-v1'
const DAY = 864e5
const cache = new Map() // path -> [url, expiresAt]
try {
  const saved = JSON.parse(localStorage.getItem(URLS_KEY)) || {}
  for (const [k, v] of Object.entries(saved)) if (Date.now() - v[1] < 30 * DAY) cache.set(k, v) // expired ones still work offline
} catch { /* nothing saved */ }
let saveTimer = null
const save = () => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => { try { localStorage.setItem(URLS_KEY, JSON.stringify(Object.fromEntries(cache))) } catch { /* storage full */ } }, 500)
}
const direct = (path) => path.startsWith('data:') || path.startsWith('http') || path.startsWith('blob:')
const cachedUrl = (path) => {
  if (!path) return null
  if (direct(path)) return path
  if (local.has(path)) return local.get(path)
  const hit = cache.get(path)
  // offline, an old link is fine: the photo itself comes from the phone's cache
  return hit && (hit[1] - Date.now() > DAY || !navigator.onLine) ? hit[0] : null
}

let queue = new Map() // path -> [resolve]
let flushTimer = null
async function flush() {
  flushTimer = null
  const batch = queue
  queue = new Map()
  const paths = [...batch.keys()]
  for (let i = 0; i < paths.length; i += 100) {
    const chunk = paths.slice(i, i + 100)
    const { data } = await supabase.storage.from('photos').createSignedUrls(chunk, TTL).catch(() => ({ data: null }))
    chunk.forEach((path, j) => {
      const url = data?.[j]?.signedUrl
      if (url) cache.set(path, [url, Date.now() + TTL * 1000])
      for (const res of batch.get(path)) res(url || null)
    })
  }
  save()
}
function sign(path) {
  const hit = cachedUrl(path)
  if (hit || !supabase) return Promise.resolve(hit)
  return new Promise((res) => {
    if (!queue.has(path)) queue.set(path, [])
    queue.get(path).push(res)
    flushTimer ??= setTimeout(flush, 0)
  })
}

// A usable link for a photo path (cloud, waiting-to-upload, or data: URL). fresh: the last one didn't work
export async function photoUrl(path, fresh = false) {
  await localReady
  if (fresh && navigator.onLine) cache.delete(path)
  return sign(path)
}

// The file itself, for the backup. Not through a link: the service worker keeps those photos on the phone, and
// hundreds at once would push out the ones that are really looked at (public/sw.js).
export async function photoBlob(path) {
  await localReady
  const here = direct(path) ? path : local.get(path)
  if (here) return (await fetch(here)).blob()
  const { data, error } = await supabase.storage.from('photos').download(path)
  if (error) throw error
  return data
}
// One page of a folder in the storage
export async function listStored(prefix, options) {
  const { data, error } = await supabase.storage.from('photos').list(prefix, options)
  if (error) throw error
  return data
}

// Start downloading a photo before it's on screen
const prefetched = new Set()
export function prefetchPhoto(path) {
  if (!path || prefetched.has(path)) return
  prefetched.add(path)
  sign(path).then((url) => { if (url) { const img = new Image(); img.decoding = 'async'; img.src = url } })
}

// thumb: use the small preview when there is one. Photos from before previews
// existed have none, so the full photo's link is remembered under the
// preview's name and asked for only once.
export function usePhoto(path, thumb = false) {
  const small = thumb && supabase ? thumbOf(path) : null
  const key = small || path
  const cached = cachedUrl(key)
  const [url, setUrl] = useState(cached)
  useEffect(() => {
    if (!key || cached) { setUrl(cached); return }
    let alive = true
    let timer = null
    let tries = 0
    const attempt = async () => {
      await localReady
      if (!alive) return
      if (local.has(key)) { setUrl(local.get(key)); return }
      let u = await sign(key)
      if (!u && small) {
        u = await sign(path)
        if (u) { cache.set(small, cache.get(path)); save() }
      }
      if (!alive) return
      if (u) setUrl(u)
      // the other phone may still be uploading it: look again in a bit
      else if (tries++ < 6) timer = setTimeout(attempt, [3, 8, 20, 45, 90, 180][tries - 1] * 1000)
    }
    attempt()
    return () => { alive = false; clearTimeout(timer) }
  }, [key, cached, path, small])
  return url
}
