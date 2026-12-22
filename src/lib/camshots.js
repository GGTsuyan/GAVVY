// Gavvy Cam photos, shared between both phones.
// Each photo is an item (kind 'cam') holding:
//   photo: the original shot (so its look can be changed any time)
//   view:  a small copy with the look applied, for the gallery grid
//   edits, date (when it was taken), at (when it was added)
// The item's created_by says who took it.
// A video someone chose to share is a 'cam' item too, but without photo (older versions of the app skip those):
//   video: a smaller mp4 with the look in it, view: its picture for the grid
//   edits, date, at, dur, w, h, bytes, sound, local: the id of the original on its owner's phone (lib/camvideos.js)
import { useMemo } from 'react'
import { useStore } from './store'
import { photoUrl, uploadPhoto } from './photos'
import { blobToCanvas, deleteShot, listShots, renderCanvas, toBlob } from './retro'

const VIEW_SIZE = 720

export const toShot = (it) => ({
  id: it.id,
  at: it.data.at || Date.parse(it.created_at) || 0,
  date: it.data.date,
  edits: it.data.edits,
  photo: it.data.photo,
  view: it.data.view,
  by: it.created_by,
})

export function useShots() {
  const { list } = useStore()
  const items = list('cam')
  return useMemo(() => items.filter((it) => it.data?.photo).map(toShot).sort((a, b) => b.at - a.at), [items])
}

export function useSharedVideos() {
  const { list } = useStore()
  const items = list('cam')
  return useMemo(() => items.filter((it) => it.data?.video).map((it) => ({ ...it.data, id: it.id, by: it.created_by })), [items])
}

// a fresh "view" (the small copy with the look) after editing
export async function uploadView(source, edits, date) {
  const blob = await toBlob(renderCanvas(source, edits, date, VIEW_SIZE), 0.85)
  return uploadPhoto(blob, { maxSize: VIEW_SIZE, quality: 0.85 })
}

// item data for a new photo
export async function uploadShot(source, edits, date, at = Date.now()) {
  const original = await toBlob(source, 0.92)
  const [photo, view] = await Promise.all([
    uploadPhoto(original, { maxSize: 2560, quality: 0.9 }),
    uploadView(source, edits, date),
  ])
  return { photo, view, edits, date: date.getTime(), at }
}

// the original, decoded (a few kept around)
const cache = new Map()
export function sourceOf(shot) {
  const key = shot.photo
  if (cache.has(key)) return cache.get(key)
  const p = (async () => {
    const url = await photoUrl(key)
    if (!url) throw new Error('Photo not found')
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Couldn't download the photo (${res.status})`)
    return blobToCanvas(await res.blob())
  })()
  p.catch(() => cache.delete(key))
  cache.set(key, p)
  if (cache.size > 4) cache.delete(cache.keys().next().value)
  return p
}

// Photos taken before the gallery was shared lived only on that phone: move them in once.
let moving = null
export function moveLocalShots(add) {
  if (moving) return moving.then(() => 0) // already moving: only the first caller reports it
  moving = (async () => {
    const old = await listShots().catch(() => [])
    let n = 0
    for (const s of old.reverse()) {
      try {
        const source = await blobToCanvas(s.src)
        await add('cam', await uploadShot(source, s.edits, new Date(s.date), s.at))
        await deleteShot(s.id)
        n++
      } catch { /* leave it on the phone and try again next time */ }
    }
    moving = null
    return n
  })()
  return moving
}
