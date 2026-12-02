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

// Returns a storage path (cloud) or a data: URL (local mode)
export async function uploadPhoto(file, { maxSize = 1600, quality = 0.82 } = {}) {
  const blob = await compressImage(file, maxSize, quality)
  if (!supabase) return blobToDataURL(await compressImage(file, 900, 0.7))
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw error
  // Small preview for grids. If it fails the grid just uses the full photo.
  const small = await compressImage(file, THUMB_SIZE, 0.78).catch(() => null)
  if (small) await supabase.storage.from('photos').upload(thumbOf(path), small, { contentType: 'image/jpeg', cacheControl: '31536000' }).catch(() => {})
  return path
}

export async function deletePhoto(path) {
  if (!path || !supabase || path.startsWith('data:')) return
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
  for (const [k, v] of Object.entries(saved)) if (v[1] - Date.now() > DAY) cache.set(k, v)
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
  const hit = cache.get(path)
  return hit && hit[1] - Date.now() > DAY ? hit[0] : null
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
    sign(key).then(async (u) => {
      if (!u && small) {
        u = await sign(path)
        if (u) { cache.set(small, cache.get(path)); save() }
      }
      if (alive && u) setUrl(u)
    })
    return () => { alive = false }
  }, [key, cached, path, small])
  return url
}
