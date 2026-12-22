// "New from your partner" dots. Each page remembers when you last looked at it;
// anything your partner added after that counts as new until you open it.
import { useMemo, useSyncExternalStore } from 'react'
import { useStore } from './store'
import { todayISO } from './dates'

// page -> the kinds of things that show up there
export const PAGE_KINDS = {
  '/memories': ['memory'],
  '/lists': ['list'],
  '/calendar': ['event'],
  '/locket': ['snap', 'daily-photo'],
  '/tattoos': ['tattoo'],
  '/doodle': ['doodle'],
  '/music': ['song'],
  '/trips': ['trip', 'trip-item'],
  '/wishlist': ['wish'],
  '/goals': ['goal'],
  '/places': ['place'],
  '/money': ['bill', 'savings'],
}
// Explore holds everything that isn't on its own tab
const TAB_PAGES = ['/', '/memories', '/lists', '/calendar', '/more']
export const EXPLORE_PAGES = [...Object.keys(PAGE_KINDS).filter((p) => !TAB_PAGES.includes(p)), '/letters', '/jar']

const KEY = 'gavvy-seen-v1'
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
let seen = read()
if (!seen) { // first time: start fresh instead of marking everything ever made as new
  const now = new Date().toISOString()
  seen = Object.fromEntries(Object.keys(PAGE_KINDS).map((p) => [p, now]))
  try { localStorage.setItem(KEY, JSON.stringify(seen)) } catch { /* storage full */ }
}
const listeners = new Set()
export function markSeen(path) {
  if (!PAGE_KINDS[path]) return
  seen = { ...seen, [path]: new Date().toISOString() }
  try { localStorage.setItem(KEY, JSON.stringify(seen)) } catch { /* storage full */ }
  for (const l of listeners) l()
}
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l) }

// { '/memories': 2, '/locket': 1, ... } counts of new things per page
export function useUnseen() {
  const { byKind, partnerSlot, meSlot } = useStore()
  const marks = useSyncExternalStore(subscribe, () => seen)
  const today = todayISO()
  return useMemo(() => {
    const out = {}
    for (const [path, kinds] of Object.entries(PAGE_KINDS)) {
      const since = marks[path] || ''
      let n = 0
      for (const k of kinds) for (const it of byKind[k] || []) if (it.created_by === partnerSlot && it.created_at > since) n++
      if (n) out[path] = n
    }
    // letters and love-jar notes already track "unread" themselves
    const letters = (byKind.letter || []).filter((l) => l.data.to === meSlot && !l.data.read && (!l.data.unlockAt || l.data.unlockAt <= today)).length
    const jar = (byKind['jar-note'] || []).filter((n) => n.data.to === meSlot && !n.data.opened).length
    if (letters) out['/letters'] = letters
    if (jar) out['/jar'] = jar
    out['/more'] = EXPLORE_PAGES.reduce((s, p) => s + (out[p] || 0), 0) || undefined
    return out
  }, [byKind, partnerSlot, meSlot, marks, today])
}

// Home-screen icon number (iPhone: when Gavvy is added to the home screen).
// The count is also kept where the service worker can see it, so a
// notification that arrives while the app is closed can add one.
export function setIconBadge(n) {
  try { if (n) navigator.setAppBadge?.(n).catch(() => {}); else navigator.clearAppBadge?.().catch(() => {}) } catch { /* not supported */ }
  try { caches?.open('gavvy-badge').then((c) => c.put('/badge', new Response(String(n)))).catch(() => {}) } catch { /* no cache storage */ }
}
