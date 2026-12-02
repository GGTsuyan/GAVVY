// Offline support + push notifications
const CACHE = 'gavvy-v5'
// Photos: kept on the phone so they show without signal. Stored by their path
// (the signed link's token changes, the photo never does).
const PHOTOS = 'gavvy-photos-v1'
const MAX_PHOTOS = 500
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/icon.svg']))) })
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== PHOTOS && k !== 'gavvy-badge').map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
async function photo(req, url) {
  const key = url.origin + url.pathname.replace('/object/sign/', '/object/')
  const cache = await caches.open(PHOTOS)
  const hit = await cache.match(key)
  if (hit) return hit
  let res
  try { res = await fetch(url.href, { mode: 'cors', credentials: 'omit' }) } catch { return fetch(req) }
  if (res.ok) {
    cache.put(key, res.clone()).then(async () => {
      const keys = await cache.keys()
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX_PHOTOS))) await cache.delete(k)
    }).catch(() => {})
  }
  return res
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method === 'GET' && url.pathname.includes('/storage/v1/object/sign/photos/')) { e.respondWith(photo(e.request, url)); return }
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return r }).catch(() => caches.match('/')))
    return
  }
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r })))
  }
})

// One more on the home-screen icon for each notification while the app is closed
async function bumpBadge() {
  if (!self.navigator.setAppBadge) return
  const c = await caches.open('gavvy-badge')
  const n = (parseInt(await (await c.match('/badge'))?.text(), 10) || 0) + 1
  await c.put('/badge', new Response(String(n)))
  await self.navigator.setAppBadge(n)
}

self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data.json() } catch { d = { title: 'Gavvy', body: e.data?.text() } }
  e.waitUntil(bumpBadge().catch(() => {}))
  e.waitUntil(self.registration.showNotification(d.title || 'Gavvy', {
    body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: d.tag, renotify: !!d.tag, data: { url: d.url || '/' },
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = e.notification.data?.url || '/'
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
    const w = wins.find((c) => c.url.startsWith(self.location.origin))
    if (w) { w.navigate(url); return w.focus() }
    return self.clients.openWindow(url)
  }))
})
