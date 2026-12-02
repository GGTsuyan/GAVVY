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

// ---------- weekly backups ----------
// A copy of every item is saved once a week into the photos bucket under
// backups/ (signed-in users can already read it, so Settings can list and
// restore them). The last 8 are kept.
export const BACKUP_DIR = 'backups'
const KEEP_BACKUPS = 8
const storage = (path, init = {}) => fetch(`${URL_}/storage/v1/${path}`, {
  ...init,
  headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
})
export async function weeklyBackup(today) {
  const r = await storage('object/list/photos', { method: 'POST', body: JSON.stringify({ prefix: `${BACKUP_DIR}/`, limit: 100, sortBy: { column: 'name', order: 'desc' } }) })
  if (!r.ok) throw new Error(`list backups ${r.status}`)
  const files = (await r.json()).filter((f) => f.name.endsWith('.json')).map((f) => f.name).sort().reverse()
  const last = files[0]?.slice(0, 10)
  if (last && (Date.parse(today) - Date.parse(last)) / 864e5 < 7) return { skipped: `last backup ${last}` }
  const items = []
  for (let from = 0; ; from += 1000) {
    const page = await sb(`items?select=*&kind=neq.push-sub&order=created_at.asc,id.asc&offset=${from}&limit=1000`)
    items.push(...page)
    if (page.length < 1000) break
  }
  const name = `${today}.json`
  const up = await storage(`object/photos/${BACKUP_DIR}/${name}`, {
    method: 'POST',
    headers: { 'x-upsert': 'true' },
    body: JSON.stringify({ app: 'gavvy', version: 3, exportedAt: new Date().toISOString(), auto: true, items }),
  })
  if (!up.ok) throw new Error(`save backup ${up.status}: ${await up.text()}`)
  const old = [name, ...files.filter((f) => f !== name)].slice(KEEP_BACKUPS)
  if (old.length) await storage('object/photos', { method: 'DELETE', body: JSON.stringify({ prefixes: old.map((f) => `${BACKUP_DIR}/${f}`) }) })
  return { saved: name, items: items.length, removed: old.length }
}

// ---------- recently deleted ----------
// Deleted things wait 30 days as kind 'trash' (with their photos), then the
// daily job removes them and any photo nothing else uses.
const PHOTO_RE = /\d{4}\/[A-Za-z0-9._-]+\.jpg/g
export async function purgeTrash(now = Date.now()) {
  const trash = await sb('items?kind=eq.trash&select=id,data')
  const old = trash.filter((t) => now - Date.parse(t.data?.at || 0) > 30 * 864e5)
  if (!old.length) return { purged: 0 }
  const oldIds = new Set(old.map((t) => t.id))
  const photos = new Set(old.flatMap((t) => JSON.stringify(t.data?.row?.data || {}).match(PHOTO_RE) || []))
  if (photos.size) {
    // keep any photo still used by something else (or by a newer deleted item)
    for (let from = 0; ; from += 1000) {
      const page = await sb(`items?select=id,data&order=id&offset=${from}&limit=1000`)
      for (const r of page) if (!oldIds.has(r.id)) for (const p of JSON.stringify(r.data).match(PHOTO_RE) || []) photos.delete(p)
      if (page.length < 1000) break
    }
  }
  const paths = [...photos].flatMap((p) => (p.endsWith('.th.jpg') ? [p] : [p, p.replace(/\.jpg$/, '.th.jpg')]))
  if (paths.length) await storage('object/photos', { method: 'DELETE', body: JSON.stringify({ prefixes: paths }) })
  await sb(`items?id=in.(${[...oldIds].join(',')})`, { method: 'DELETE' })
  return { purged: old.length, photos: photos.size }
}
