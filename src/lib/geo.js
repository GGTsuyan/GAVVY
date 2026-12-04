// Free place search from OpenStreetMap (Nominatim). Returns { lat, lng } or null.
export async function geocode(q) {
  if (!q?.trim()) return null
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'en' } })
    const [hit] = await r.json()
    return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null
  } catch { return null }
}

// Readable place name for a point, e.g. "Session Road, Baguio". Returns '' when unknown.
export async function reverseGeocode(lat, lng) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=16&lat=${lat}&lon=${lng}`, { headers: { 'Accept-Language': 'en' } })
    const j = await r.json()
    const a = j.address || {}
    const spot = a.amenity || a.shop || a.tourism || a.leisure || a.road || a.neighbourhood || a.suburb
    const town = a.city || a.town || a.village || a.municipality || a.county
    return [spot, town].filter(Boolean).join(', ') || j.display_name?.split(',').slice(0, 2).join(',') || ''
  } catch { return '' }
}

// Distance in km between two { lat, lng } points
export function distanceKm(a, b) {
  const rad = (x) => (x * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

export const fmtKm = (km) => (km < 0.05 ? 'together' : km < 1 ? `${Math.round(km * 1000)} m away` : km < 100 ? `${km.toFixed(1)} km away` : `${Math.round(km).toLocaleString()} km away`)

// Current position as { lat, lng, acc }, or { error: 'denied' | 'timeout' | 'unavailable' }.
// Tries a quick wifi/cell fix first (plenty for places), then real GPS if that fails.
const ERR = { 1: 'denied', 2: 'unavailable', 3: 'timeout' }
function getSpot(opts) {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5), acc: Math.round(p.coords.accuracy) }),
      (e) => resolve({ error: ERR[e?.code] || 'unavailable', detail: e?.message || '' }),
      opts,
    )
  })
}
export async function currentSpot({ quick = false, fresh = false } = {}) {
  if (!navigator.geolocation) return { error: 'unavailable' }
  const first = await getSpot({ enableHighAccuracy: false, timeout: quick ? 6000 : 15000, maximumAge: fresh ? 0 : 300000 })
  if (!first.error || first.error === 'denied' || quick) return first
  return getSpot({ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 })
}

// The actual geolocation result is authoritative when WebKit's permission state disagrees.
export function locationError(err, perm) {
  if (err === 'denied' && perm === 'granted') return 'This browser blocked the location request. Open Settings → Location in Gavvy to retry or use Safari.'
  return err === 'denied'
    ? 'The iPhone refused location for Gavvy. Settings → Location in Gavvy shows how to fix it.'
    : "Couldn't find you just now. Try again, or near a window."
}

export const pageStuck = (spot, perm) => spot?.error === 'denied' && perm === 'granted'

// Opened from the Home Screen icon (it keeps its own location permission on iPhone, separate from Safari)
export const isHomeScreenApp = () => !!(navigator.standalone || window.matchMedia?.('(display-mode: standalone)')?.matches)

// Remembers that location keeps failing on this phone, so Home can point to the fix
const STUCK = 'gavvy-loc-stuck'
export function noteLocation(spot, perm) {
  try {
    if (spot && !spot.error) localStorage.removeItem(STUCK)
    else if (spot?.error === 'denied' && (isHomeScreenApp() || pageStuck(spot, perm))) localStorage.setItem(STUCK, '1')
  } catch { /* ignore */ }
}
export const locationStuck = () => { try { return localStorage.getItem(STUCK) === '1' } catch { return false } }

// Give WebKit a fresh page before another user-initiated location request.
export function retryAfterReload() {
  try { sessionStorage.setItem('gavvy-loc-retry', location.pathname + location.hash) } catch { /* ignore */ }
  location.reload()
}

// 'granted' | 'prompt' | 'denied' | 'unknown'
export async function locationPermission() {
  try { return (await navigator.permissions.query({ name: 'geolocation' })).state } catch { return 'unknown' }
}
