// Offline support + push notifications
//
// The app opens from what's saved on the phone (fast, and works with no signal):
// - every file of the app is saved when this worker installs (the build fills in ASSETS and VERSION)
// - opening the app uses the saved page right away; a new version installs in the background
//   and takes over on the next open (main.jsx reloads quietly when it can)
// - fonts are saved the first time they load
const VERSION = 'dev' // replaced at build time
const ASSETS = [] // replaced at build time
const CACHE = `gavvy-app-${VERSION}`
const FONTS = 'gavvy-fonts-v1'
const STATIC = ['/', '/icon.svg', '/icon-192.png', '/us.webp', '/manifest.webmanifest']
// Photos: kept on the phone so they show without signal. Stored by their path
// (the signed link's token changes, the photo never does).
const PHOTOS = 'gavvy-photos-v1'
const MAX_PHOTOS = 500

// a file that's gone gets the page instead: never save that as a script
const isFile = (r) => r.ok && !/html/.test(r.headers.get('content-type'))

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    // the page itself must be saved; a missing extra file shouldn't stop the install
    const page = await fetch('/', { cache: 'reload' })
    if (!page.ok) throw new Error('no page')
    await c.put('/', page)
    await Promise.all([...STATIC.slice(1), ...ASSETS].map(async (u) => {
      // a built file's name changes with what's in it: one the last version already saved isn't downloaded again
      const had = u.startsWith('/assets/') && await caches.match(u)
      const r = had && isFile(had) ? had : await fetch(u, { cache: 'reload' })
      if (isFile(r)) await c.put(u, r)
    }).map((p) => p.catch(() => {})))
  }))
})
self.addEventListener('activate', (e) => {
  const keep = new Set([CACHE, PHOTOS, FONTS, 'gavvy-badge'])
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !keep.has(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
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

// saved copy first; otherwise the internet (and save it for next time)
async function savedFirst(req, cacheName) {
  // ignoreVary: scripts are asked for with an Origin header, the saved copies were not
  const hit = await caches.match(req, { ignoreVary: true })
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(cacheName).then((c) => c.put(req, copy)).catch(() => {}) }
  return res
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.pathname.includes('/storage/v1/object/sign/photos/')) {
    // videos are played in pieces and would fill the phone: the browser gets those itself
    if (!url.pathname.endsWith('.mp4')) e.respondWith(photo(req, url))
    return
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') { e.respondWith(savedFirst(req, FONTS)); return }
  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (req.mode === 'navigate') {
    // the saved app opens instantly; only fall back to the internet if nothing is saved yet
    e.respondWith(caches.open(CACHE).then((c) => c.match('/')).then((hit) => hit || fetch(req).catch(() => caches.match('/'))))
    return
  }
  if (url.pathname.startsWith('/assets/') || STATIC.includes(url.pathname)) e.respondWith(savedFirst(req, CACHE))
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
