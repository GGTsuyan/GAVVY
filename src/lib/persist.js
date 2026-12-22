// Saves the items and the unsent changes on the phone, and copes when its storage is full.
export const CACHE_KEY = 'gavvy-items-v3'
export const OUTBOX_KEY = 'gavvy-outbox-v1'
export const SYNC_KEY = 'gavvy-synced-at-v1'
export const URLS_KEY = 'gavvy-photo-urls-v1'
export const FULL_LOCAL = 'Not saved: this phone’s storage is full. Free up some space, then try again'
export const FULL_CLOUD = 'This phone’s storage is full. Keep GAVVY open until your changes have sent'

export const itemId = (op) => op.row?.id || op.id

// Put unsent changes back on top of the saved items, in case those are missing or older
export const replay = (items, ops) => ops.reduce((xs, op) => {
  const id = itemId(op)
  if (op.op === 'patch') return xs.map((x) => (x.id === id ? { ...x, data: { ...x.data, ...op.patch } } : x))
  const rest = xs.filter((x) => x.id !== id)
  return op.op === 'insert' ? [op.row, ...rest] : rest
}, items)

const SOON = 300

// storage: localStorage (or a fake one in tests). Nothing here throws.
// The save functions return whether it's saved; warn(msg) is called once each time saving starts to fail.
export function createPersist(storage, cloud) {
  let warned = false
  let cacheLost = false // the saved items are missing or out of date
  let waiting = null // [items, warn] still to be saved
  let timer = null
  const get = (key) => { try { return storage.getItem(key) } catch { return null } }
  const set = (key, text) => { try { storage.setItem(key, text); return true } catch { return false } }
  const drop = (key) => { try { storage.removeItem(key); return true } catch { return false } }
  const readList = (key) => { try { const v = JSON.parse(get(key)); return Array.isArray(v) ? v : [] } catch { return [] } }
  // photo links can be asked for again, so they make room first
  const setOrFree = (key, text) => set(key, text) || (get(URLS_KEY) !== null && drop(URLS_KEY) && set(key, text))
  const report = (ok, msg, warn) => {
    if (!ok && !warned) warn?.(msg)
    warned = !ok
    return ok
  }
  // without the sync marker the next launch downloads everything again
  const loseCache = () => { cacheLost = true; drop(SYNC_KEY) }

  const saveItems = (items, warn) => {
    clearTimeout(timer)
    timer = waiting = null
    const ok = setOrFree(CACHE_KEY, JSON.stringify(items))
    if (ok) cacheLost = false
    else loseCache()
    return cloud ? ok : report(ok, FULL_LOCAL, warn) // in cloud mode the server has a copy
  }

  // Writing all the items takes a while, so changes close together are written once, a moment later.
  // Only in cloud mode: there a change is already safe in the outbox. Call flushItems before
  // anything is saved that counts on the items (an outbox without that change, the sync marker).
  const flushItems = () => { if (waiting) saveItems(...waiting) }
  const saveItemsSoon = (items, warn) => {
    if (!cloud) return saveItems(items, warn)
    waiting = [items, warn]
    timer ??= setTimeout(flushItems, SOON)
  }

  const saveOutbox = (ops, warn) => {
    const text = JSON.stringify(ops)
    let ok = ops.length ? setOrFree(OUTBOX_KEY, text) : set(OUTBOX_KEY, text) || drop(OUTBOX_KEY)
    const cached = !ok && cloud ? get(CACHE_KEY) : null
    if (cached !== null) { // the items can be downloaded again, unsent changes can't
      loseCache()
      drop(CACHE_KEY)
      ok = set(OUTBOX_KEY, text)
      if (!ok) set(CACHE_KEY, cached) // didn't help, so keep them for offline
    }
    if (!ok) {
      // The older outbox stays, minus items with nothing left to send (they'd be sent twice)
      const ids = new Set(ops.map(itemId))
      const old = readList(OUTBOX_KEY)
      const left = old.filter((op) => ids.has(itemId(op)))
      if (left.length < old.length) set(OUTBOX_KEY, JSON.stringify(left))
      flushItems() // the only place left for that change
    }
    return report(ok, FULL_CLOUD, warn)
  }

  return {
    readItems: () => readList(CACHE_KEY),
    readOutbox: () => readList(OUTBOX_KEY),
    saveItems,
    saveItemsSoon,
    flushItems,
    saveOutbox,
    cacheLost: () => cacheLost,
    readSynced: () => get(SYNC_KEY),
    // only when the items it stands for are saved; if this fails, the older marker just fetches a bit more
    saveSynced: (at) => { flushItems(); if (!cacheLost) set(SYNC_KEY, at) },
  }
}
