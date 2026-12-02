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

const blobToDataURL = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob) })

// Returns a storage path (cloud) or a data: URL (local mode)
export async function uploadPhoto(file, { maxSize = 1600, quality = 0.82 } = {}) {
  const blob = await compressImage(file, maxSize, quality)
  if (!supabase) return blobToDataURL(await compressImage(file, 900, 0.7))
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) throw error
  return path
}

export async function deletePhoto(path) {
  if (!path || !supabase || path.startsWith('data:')) return
  await supabase.storage.from('photos').remove([path])
}

const cache = new Map()
export function usePhoto(path) {
  const cached = path && (path.startsWith('data:') || path.startsWith('http') ? path : cache.get(path))
  const [url, setUrl] = useState(cached || null)
  useEffect(() => {
    if (!path || cached || !supabase) { setUrl(cached || null); return }
    let alive = true
    supabase.storage.from('photos').createSignedUrl(path, 60 * 60 * 24 * 7).then(({ data }) => {
      if (data?.signedUrl) { cache.set(path, data.signedUrl); if (alive) setUrl(data.signedUrl) }
    })
    return () => { alive = false }
  }, [path, cached])
  return url
}
