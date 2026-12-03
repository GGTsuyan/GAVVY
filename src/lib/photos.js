import { useEffect, useState } from 'react'
import { supabase } from './supabase'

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
// retrying on bad signal, even after the app is closed and reopened.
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

let uploading = false
let uploadAgain = false
let retryIn = 2000
let retryTimer = null
async function put(path, blob) {
  const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error && !/exist|duplicate/i.test(`${error.message} ${error.statusCode || ''} ${error.error || ''}`) && `${error.statusCode}` !== '409') throw error
}
async function runUploads() {
  if (!supabase) return
  if (uploading) {
    uploadAgain = true
    return
  }
  uploading = true
  clearTimeout(retryTimer)
  try {
    do {
      uploadAgain = false
      const rows = (await tx('readonly', (st) => st.getAll())) || []
      for (const r of rows) {
        if (r.thumb) await put(thumbOf(r.path), r.thumb)
        await put(r.path, r.blob)
        await tx('readwrite', (st) => st.delete(r.path))
      }
    } while (uploadAgain)
    retryIn = 2000
  } catch {
    // no signal or a hiccup: try again a bit later
    retryTimer = setTimeout(runUploads, retryIn)
    retryIn = Math.min(retryIn * 2, 60000)
  } finally {
    uploading = false
  }
}
if (typeof window !== 'undefined') window.addEventListener('online', () => { retryIn = 2000; runUploads() })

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

// Photos are removed 12s later, so Undo after deleting a post can keep them
const PHOTO_DELETE_DELAY = 12000
const deleting = new Map() // path -> timer
export function cancelPhotoDelete(path) { clearTimeout(deleting.get(path)); deleting.delete(path) }
export function deletePhoto(path) {
  if (!path || !supabase || path.startsWith('data:')) return
  cancelPhotoDelete(path)
  deleting.set(path, setTimeout(() => { deleting.delete(path); reallyDelete(path) }, PHOTO_DELETE_DELAY))
}
async function reallyDelete(path) {
  local.delete(path); local.delete(thumbOf(path))
  await tx('readwrite', (st) => st.delete(path)).catch(() => {})
  await supabase.storage.from('photos').remove([path, thumbOf(path)].filter(Boolean))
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

// A usable link for a photo path (cloud, waiting-to-upload, or data: URL)
export async function photoUrl(path) {
  await localReady
  return sign(path)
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
