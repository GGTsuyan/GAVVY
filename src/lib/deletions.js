// Photos (and shared videos) waiting to be removed from the server. They're saved on the phone, so closing the app
// or losing signal doesn't leave files behind, and a photo that's still used is never removed.
// Paths of the photos and videos inside an item
export const filesIn = (data) => JSON.stringify(data || {}).match(/\d{4}\/[A-Za-z0-9._-]+\.(?:jpg|mp4)/g) || []

export const DELETES_KEY = 'gavvy-photo-deletes-v1'
export const DELETE_DELAY = 12000 // time to tap Undo
export const FIRST_RETRY = 30000
export const MAX_RETRY = 6e5

// storage: localStorage (or a fake one in tests). remove(path) deletes the files, and throws unless the server confirmed it.
// Nothing here deletes by itself: when photos are due it asks for up-to-date items (onDue), and those come back through run().
// Nothing here throws.
export function createDeletions({ storage, remove, now = () => Date.now(), setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (t) => clearTimeout(t) }) {
  const waiting = new Map() // path -> when it may go
  let listener = null
  let running = false
  let wait = FIRST_RETRY
  let askAt = 0 // not asking again before this
  let timer = null

  try {
    // never later than the normal delay, in case the phone's clock was changed
    for (const { path, at } of JSON.parse(storage.getItem(DELETES_KEY)) || []) if (path && typeof path === 'string') waiting.set(path, Math.min(Number(at) || 0, now() + DELETE_DELAY))
  } catch { /* nothing saved */ }

  // false when the phone's storage is full: then it's only remembered while the app is open
  const save = () => {
    try { storage.setItem(DELETES_KEY, JSON.stringify([...waiting].map(([path, at]) => ({ path, at })))); return true } catch { return false }
  }
  const forget = (path) => {
    if (!waiting.delete(path) || save()) return
    try { storage.removeItem(DELETES_KEY) } catch { /* run() still checks if it's used */ }
  }

  const plan = () => {
    clearTimer(timer)
    timer = null
    if (listener && waiting.size) timer = setTimer(ask, Math.max(0, Math.max(askAt, Math.min(...waiting.values())) - now()))
  }
  const later = () => { askAt = now() + wait; wait = Math.min(wait * 2, MAX_RETRY) }
  const ask = () => {
    later() // in case no answer comes
    plan()
    listener?.()
  }

  return {
    add: (path) => { waiting.set(path, now() + DELETE_DELAY); save(); askAt = 0; plan() },
    cancel: (path) => { forget(path); plan() },
    // fn() should get the items from the server and then call run(). It's not called right away: do that once yourself
    onDue: (fn) => {
      listener = fn
      wait = FIRST_RETRY
      later()
      plan()
      return () => { if (listener === fn) { listener = null; plan() } }
    },
    // Only call this with items that were just fetched. isUsed(path): does any of them still have this photo?
    run: async (isUsed) => {
      if (running) return
      running = true
      let path
      try {
        for (path of [...waiting.keys()]) {
          if (!(waiting.get(path) <= now())) continue // undone meanwhile, or not due yet
          if (!isUsed(path)) await remove(path)
          forget(path)
        }
        wait = FIRST_RETRY
        askAt = 0
      } catch {
        // try again later, after the others so it can't hold them up
        const at = waiting.get(path)
        if (at !== undefined) { waiting.delete(path); waiting.set(path, at) }
        if (askAt <= now()) later()
      } finally {
        running = false
        plan()
      }
    },
  }
}
