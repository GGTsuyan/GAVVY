import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useStore } from '../lib/store'
import { fmt } from '../lib/dates'
import { geocode } from '../lib/geo'
import { PageHead, useToast } from '../components/ui'

const pin = L.divIcon({ className: 'heart-pin', html: '<span>♥</span>', iconSize: [30, 30], iconAnchor: [15, 28], popupAnchor: [0, -26] })

export default function MapPage() {
  const { list, update } = useStore()
  const toast = useToast()
  const el = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  const [busy, setBusy] = useState(false)
  const mems = list('memory')
  const pinned = mems.filter((m) => m.data.lat != null)
  const missing = mems.filter((m) => m.data.lat == null && m.data.location)

  useEffect(() => {
    map.current = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([12.88, 121.77], 5)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 19, subdomains: 'abcd',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
    }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => map.current.remove()
  }, [])

  useEffect(() => {
    layer.current.clearLayers()
    const pts = []
    for (const m of pinned) {
      const div = document.createElement('div')
      const b = document.createElement('b'); b.textContent = m.data.title
      const s = document.createElement('div'); s.textContent = `${m.data.location || ''}${m.data.location ? ', ' : ''}${fmt(m.data.date)}`
      div.append(b, s)
      L.marker([m.data.lat, m.data.lng], { icon: pin }).bindPopup(div).addTo(layer.current)
      pts.push([m.data.lat, m.data.lng])
    }
    if (pts.length === 1) map.current.setView(pts[0], 12)
    else if (pts.length > 1) map.current.fitBounds(pts, { padding: [40, 40], maxZoom: 13 })
  }, [pinned.length])

  const findAll = async () => {
    setBusy(true)
    let found = 0
    for (const m of missing) {
      const r = await geocode(m.data.location)
      if (r) { await update(m.id, r); found++ }
      await new Promise((res) => setTimeout(res, 1100)) // map service allows 1 request per second
    }
    setBusy(false)
    toast(found ? `Placed ${found} ${found === 1 ? 'memory' : 'memories'} on the map` : 'Could not find those places')
  }

  return (
    <>
      <PageHead title="Our map" sub={`${pinned.length} ${pinned.length === 1 ? 'place' : 'places'} we've been together`} />
      <div ref={el} className="map-box" />
      {missing.length > 0 && (
        <div className="panel section row" style={{ justifyContent: 'space-between' }}>
          <span className="small">{missing.length} {missing.length === 1 ? 'memory has' : 'memories have'} a place but no pin.</span>
          <button className="btn sm" onClick={findAll} disabled={busy}>{busy ? 'Finding…' : 'Find them'}</button>
        </div>
      )}
      <p className="tiny muted section">Add a place to a memory and it lands here automatically.</p>
    </>
  )
}
