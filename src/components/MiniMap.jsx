// Small Leaflet map with a few colored pins. Loaded lazily so Home stays light.
import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const dot = (cls, label) => L.divIcon({ className: `who-pin ${cls}`, html: `<span>${label}</span>`, iconSize: [30, 30], iconAnchor: [15, 15] })

export default function MiniMap({ points, height = 170, still = false }) {
  const el = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  useEffect(() => {
    map.current = L.map(el.current, { zoomControl: false, attributionControl: false, dragging: !still, touchZoom: !still, doubleClickZoom: !still, boxZoom: !still, keyboard: !still, scrollWheelZoom: false })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => map.current.remove()
  }, [])
  const key = points.map((p) => `${p.lat},${p.lng},${p.cls}`).join('|')
  useEffect(() => {
    layer.current.clearLayers()
    const pts = points.map((p) => { L.marker([p.lat, p.lng], { icon: dot(p.cls, p.label) }).addTo(layer.current); return [p.lat, p.lng] })
    if (pts.length === 1) map.current.setView(pts[0], 14)
    else if (pts.length > 1) map.current.fitBounds(pts, { padding: still ? [22, 22] : [36, 36], maxZoom: 15 })
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={el} className="map-box mini-map" style={{ height, pointerEvents: still ? 'none' : undefined }} aria-label="Map of where you both are" />
}
