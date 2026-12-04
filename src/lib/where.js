// Where each of you is: saved places, location pings and check-ins.
// Location only updates while the app is open (web apps can't track in the background).
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useStore } from './store'
import { currentSpot, distanceKm, isHomeScreenApp, locationPermission, noteLocation } from './geo'

const PING_EVERY = 10 * 60 * 1000
const KEEP = 30
const AUTO_DELAY = 2000
// Once an automatic request is refused, stop asking on our own for this visit.
// Safari remembers a refusal for the whole page, so extra automatic asks only make it worse.
let autoBlocked = false

const myPings = (list, slot) => list('ping').filter((p) => p.created_by === slot).sort((a, b) => b.created_at.localeCompare(a.created_at))

export async function recordLocationPing(spot, { list, add, remove, meSlot }) {
  if (!spot.manual) autoBlocked = false
  const existing = myPings(list, meSlot)
  await add('ping', spot)
  for (const old of existing.slice(KEEP - 1)) remove(old.id, { undo: false })
}

export function nearestPlace(places, pt) {
  if (!pt) return null
  let best = null
  for (const p of places) {
    const d = distanceKm(pt, p.data) * 1000
    if (d <= (p.data.radius || 150) && (!best || d < best.d)) best = { ...p.data, id: p.id, d }
  }
  return best
}

export function useWhere() {
  const { list, settings, meSlot, partnerSlot } = useStore()
  const places = list('place')
  const pings = list('ping')
  return useMemo(() => {
    const latest = (slot) => pings.filter((p) => p.created_by === slot).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] || null
    const at = (ping) => ping ? {
      ...ping.data,
      at: ping.created_at,
      place: ping.data.manual ? { name: ping.data.placeName } : nearestPlace(places, ping.data),
    } : null
    const me = at(latest(meSlot))
    const partner = at(latest(partnerSlot))
    const sharing = (slot) => !!settings[`shareLoc${slot}`]
    return {
      places, me, partner,
      meSharing: sharing(meSlot), partnerSharing: sharing(partnerSlot),
      km: me && partner ? distanceKm(me, partner) : null,
    }
  }, [places, pings, settings, meSlot, partnerSlot])
}

// Adds a ping when the app opens or comes back to the front, at most every 10 minutes
export function useLocationPinger() {
  const { list, add, remove, settings, meSlot, authed } = useStore()
  const on = authed && meSlot && settings[`shareLoc${meSlot}`]
  const ref = useRef(null)
  ref.current = { list, add, remove, meSlot, on }
  const busy = useRef(false)
  const ping = useCallback(async (force = false) => {
    if (busy.current) return null
    busy.current = true
    try { return await doPing(force === true, force === 'auto') } finally { busy.current = false }
  }, [meSlot]) // eslint-disable-line react-hooks/exhaustive-deps
  const doPing = async (force, auto = false) => {
    if (!ref.current.on) return null
    const mine = myPings(ref.current.list, meSlot)
    if (!force && mine[0] && Date.now() - new Date(mine[0].created_at).getTime() < PING_EVERY) return mine[0].data
    if (auto && autoBlocked) return null
    // Standalone WebKit can report "prompt" until the first request, even after the user granted access.
    if (auto && !isHomeScreenApp() && (await locationPermission()) !== 'granted') return null
    const spot = await currentSpot()
    noteLocation(spot, spot.error === 'denied' ? await locationPermission() : undefined)
    if (spot.error) { if (auto && spot.error === 'denied') autoBlocked = true; return null }
    const latest = ref.current
    if (!latest.on || latest.meSlot !== meSlot) return null
    await recordLocationPing(spot, latest)
    return spot
  }
  useEffect(() => {
    if (!on) return
    // Only ask in the background once the app is really in front, never the instant it opens or returns
    let t
    const later = () => {
      clearTimeout(t)
      t = setTimeout(() => {
        if (document.visibilityState === 'visible' && (isHomeScreenApp() || document.hasFocus())) ping('auto')
      }, AUTO_DELAY)
    }
    later()
    const onVis = () => (document.visibilityState === 'visible' ? later() : clearTimeout(t))
    document.addEventListener('visibilitychange', onVis)
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', onVis) }
  }, [on, ping])
  return ping
}
