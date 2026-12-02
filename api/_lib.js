// Shared server helpers for Vercel functions (files starting with _ are not routes)
import webpush from 'web-push'

const URL_ = process.env.VITE_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

export async function sb(path, init = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  })
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`)
  return r.status === 204 ? null : r.json()
}

export const itemsOf = (kind) => sb(`items?kind=eq.${encodeURIComponent(kind)}&select=*`)

export async function getSettings() {
  const [s] = await itemsOf('settings')
  return { name1: 'Gab', name2: 'Avi', startDate: '2025-07-09', ...(s?.data || {}) }
}

export const nameOf = (settings, slot) => (slot === '1' ? settings.name1 : slot === '2' ? settings.name2 : 'Someone')
export const other = (slot) => (slot === '1' ? '2' : '1')

let configured = false
function setup() {
  if (configured) return
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://gavvy.vercel.app'
  webpush.setVapidDetails(site, process.env.VITE_VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY)
  configured = true
}

// Send to every device of a person, honoring their category preferences
export async function sendTo(slot, payload, category, subs) {
  setup()
  subs ||= await itemsOf('push-sub')
  const targets = subs.filter((s) => s.data.slot === slot && (!category || s.data.prefs?.[category] !== false))
  const results = await Promise.allSettled(targets.map((s) => webpush.sendNotification(s.data.sub, JSON.stringify(payload), { TTL: 60 * 60 * 24 })))
  // Clean up dead subscriptions (app removed, permission revoked)
  await Promise.all(results.map((r, i) => (r.status === 'rejected' && [404, 410].includes(r.reason?.statusCode)
    ? sb(`items?id=eq.${targets[i].id}`, { method: 'DELETE' }) : null)))
  return results.filter((r) => r.status === 'fulfilled').length
}

export function envMissing() {
  return ['VITE_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'VITE_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'].filter((k) => !process.env[k])
}
