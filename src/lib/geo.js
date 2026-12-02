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

// Current position as { lat, lng, acc }, or null when denied or unavailable
export function currentSpot(timeout = 10000) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5), acc: Math.round(p.coords.accuracy) }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 60000 },
    )
  })
}
