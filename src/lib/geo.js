// Free place search from OpenStreetMap (Nominatim). Returns { lat, lng } or null.
export async function geocode(q) {
  if (!q?.trim()) return null
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, { headers: { 'Accept-Language': 'en' } })
    const [hit] = await r.json()
    return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null
  } catch { return null }
}
