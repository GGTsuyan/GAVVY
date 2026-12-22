import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, isCloud, signedIn, COUPLE_EMAIL } from './supabase'
import { cancelPhotoDelete, deletePhoto, onPhotoRefused, onPhotosDue, removeDuePhotos } from './photos'
import { filesIn } from './deletions'
import { createPersist, itemId, replay } from './persist'

const disk = createPersist(localStorage, isCloud)
const ME_KEY = 'gavvy-me'
const LOCAL_AUTH_KEY = 'gavvy-local-auth'

const NO_TRASH = new Set(['trash', 'settings', 'push-sub'])
export const DEFAULT_SETTINGS = { name1: 'Gab', name2: 'Avi', startDate: '2025-07-09', cycleLength: 28, periodLength: 5 }

// A saved sign-in on this phone (Supabase keeps it in localStorage as sb-<project>-auth-token).
// With one, the app opens straight away from what's saved and checks the sign-in in the background,
// instead of waiting on the internet (an expired token needs a round trip; offline it would never come).
const hasSavedSession = () => { try { return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k) && localStorage.getItem(k)?.includes('refresh_token')) } catch { return false } }

// A failed request because of no / bad signal (worth retrying), not a real error
export const isNetErr = (e) => !navigator.onLine || (!e?.code && /fetch|network|load failed|timed? ?out|abort/i.test(`${e?.message || e}`))

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
// Three-way merge of one field: base = what this phone started from,
// mine = what it changed it to, theirs = what's on the server now.
function mergeField(theirs, base, mine) {
  if (same(base, theirs)) return mine // nobody else touched it
  if (isObj(mine) && isObj(theirs)) { // e.g. reactions { '1': '❤️', '2': '😂' }
    const out = { ...theirs }
    for (const k of new Set([...Object.keys(mine), ...Object.keys(base || {})])) {
      if (!same(mine[k], base?.[k])) { if (mine[k] === undefined) delete out[k]; else out[k] = mine[k] }
    }
    return out
  }
  if (Array.isArray(mine) && Array.isArray(theirs) && Array.isArray(base)) { // e.g. replies: keep both sides' additions
    const added = mine.filter((x) => !base.some((y) => same(x, y)))
    const removed = base.filter((x) => !mine.some((y) => same(x, y)))
    return [...theirs.filter((x) => !removed.some((y) => same(x, y))), ...added.filter((x) => !theirs.some((y) => same(x, y)))]
  }
  return mine
}
const mergeData = (server, base, patch) => {
  const out = { ...server }
  for (const [k, v] of Object.entries(patch)) out[k] = mergeField(server?.[k], base?.[k], v)
  return out
}

// newest first. Plain comparing is enough for dates like these, and far quicker than localeCompare
const sortItems = (xs) => [...xs].sort((a, b) => { const x = a.created_at || '', y = b.created_at || ''; return x < y ? 1 : x > y ? -1 : 0 })
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
const NONE = []

const StoreCtx = createContext(null)
export const useStore = () => useContext(StoreCtx)
// { syncing, pending } change with every sync, so they're apart: only what shows them renders again
const SyncCtx = createContext(null)
export const useSync = () => useContext(SyncCtx)

export function StoreProvider({ children, onError, onUndo }) {
  const [initialOutbox] = useState(disk.readOutbox)
  const [items, setItems] = useState(() => (isCloud ? sortItems(replay(disk.readItems(), initialOutbox)) : disk.readItems()))
  const [authed, setAuthed] = useState(isCloud ? (hasSavedSession() ? true : null) : localStorage.getItem(LOCAL_AUTH_KEY) === '1')
  const [meSlot, setMeState] = useState(() => { const v = localStorage.getItem(ME_KEY); return v === '1' || v === '2' ? v : null })
  const [syncing, setSyncing] = useState(false)
  const [lookedAt, setLookedAt] = useState(0) // last sync: everything renders again then, for a new day or “2h ago”
  const [online, setOnline] = useState(navigator.onLine)
  const [pending, setPending] = useState(initialOutbox.length) // changes not yet on the server
  const itemsRef = useRef(items)

  const fail = useCallback((msg, err) => { console.error(msg, err); onError?.(`${msg}${err?.message ? `: ${err.message}` : ''}`) }, [onError])
  useEffect(() => onPhotoRefused(fail), [fail])

  const commit = useCallback((updater) => {
    const next = sortItems(updater(itemsRef.current))
    if (sameList(next, itemsRef.current) && !disk.cacheLost()) return // a sync with nothing new
    itemsRef.current = next
    disk.saveItemsSoon(next, fail)
    setItems(next)
  }, [fail])

  // leaving the app: save what's still waiting
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') disk.flushItems() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', disk.flushItems)
    return () => { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', disk.flushItems) }
  }, [])

  // ---------- auth ----------
  useEffect(() => {
    if (!isCloud) return
    // Only a real sign-out (or no saved sign-in at all) shows the login screen; no signal keeps you in
    const settle = (session, event) => {
      if (session) setAuthed(true)
      else if (event === 'SIGNED_OUT' || !hasSavedSession()) setAuthed(false)
    }
    supabase.auth.getSession().then(({ data }) => settle(data.session)).catch(() => settle(null))
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => settle(session, event))
    return () => sub.subscription.unsubscribe()
  }, [])

  const signIn = useCallback(async (pin) => {
    if (!isCloud) { localStorage.setItem(LOCAL_AUTH_KEY, '1'); setAuthed(true); return }
    const { error } = await supabase.auth.signInWithPassword({ email: COUPLE_EMAIL, password: pin })
    if (error) throw new Error(error.message.includes('Invalid') ? 'Wrong PIN' : error.message)
  }, [])

  const signOut = useCallback(async () => {
    if (isCloud) {
      try {
        const { error } = await supabase.auth.signOut({ scope: 'local' })
        // Local sign-out can clear the session even if server revocation fails offline.
        if (error && hasSavedSession()) throw error
      } catch (error) {
        fail('Could not lock this phone', error)
        return
      }
    }
    localStorage.removeItem(LOCAL_AUTH_KEY)
    localStorage.removeItem(ME_KEY)
    setMeState(null)
    setAuthed(false)
  }, [fail])

  const setMe = useCallback((slot) => { localStorage.setItem(ME_KEY, slot); setMeState(slot) }, [])

  // ---------- outbox: every change is saved on the phone first ----------
  // Changes wait here until they reach the server, so nothing is lost
  // without signal; they're sent again when the connection comes back.
  const outbox = useRef(initialOutbox)
  const flushing = useRef(null)
  const inFlight = useRef(null)

  // Send one queued change. Returns 'ok', 'net' (try again later) or an error.
  const send = useCallback(async (op) => {
    if (op.op === 'insert') {
      const { error } = await supabase.from('items').upsert(op.row)
      return error ? (isNetErr(error) ? 'net' : error) : 'ok'
    }
    if (op.op === 'delete') {
      const { error } = await supabase.from('items').delete().eq('id', op.id)
      return error ? (isNetErr(error) ? 'net' : error) : 'ok'
    }
    // patch: merge with what's on the server now, so edits made at the same
    // time by the other phone are kept. Retries if the row changed meanwhile.
    for (let tries = 0; tries < 4; tries++) {
      const { data: cur, error } = await supabase.from('items').select('data, updated_at').eq('id', op.id).maybeSingle()
      if (error) return isNetErr(error) ? 'net' : error
      if (!cur) return 'ok' // deleted on the other phone
      const data = mergeData(cur.data, op.base, op.patch)
      const { data: done, error: e2 } = await supabase.from('items').update({ data }).eq('id', op.id).eq('updated_at', cur.updated_at).select('*')
      if (e2) return isNetErr(e2) ? 'net' : e2
      if (done?.length) {
        if (!outbox.current.some((queued) => queued !== op && itemId(queued) === op.id)) {
          commit((xs) => [done[0], ...xs.filter((x) => x.id !== op.id)]) // also when it's missing here (saved items were dropped)
        }
        return 'ok'
      }
    }
    return new Error('it kept changing on the other phone')
  }, [commit])

  const flush = useCallback(() => {
    if (!isCloud) return Promise.resolve()
    if (flushing.current) return flushing.current
    const run = async () => {
      let hardError = false
      while (outbox.current.length) {
        const op = outbox.current[0]
        inFlight.current = op
        const res = await send(op).catch((e) => (isNetErr(e) ? 'net' : e))
        inFlight.current = null
        if (res === 'net') break
        outbox.current = outbox.current.filter((queued) => queued !== op)
        disk.flushItems() // first: from here on the change is only in the items
        disk.saveOutbox(outbox.current, fail)
        if (res !== 'ok') { hardError = true; fail('Could not save', res) }
      }
      setPending(outbox.current.length)
      if (!outbox.current.length && disk.cacheLost()) commit((xs) => xs) // room again: save the items
      if (hardError) refresh({ full: true }) // put the screen back in line with the server
    }
    // cleared in .finally (always async), so a run that finishes instantly can't leave it stuck
    const job = run().finally(() => { flushing.current = null })
    flushing.current = job
    return job
  }, [send, fail, commit]) // eslint-disable-line react-hooks/exhaustive-deps

  const queue = useCallback((op) => {
    if (!isCloud) return Promise.resolve()
    const q = outbox.current
    const active = inFlight.current
    if (op.op === 'patch') {
      const ins = q.find((o) => o !== active && o.op === 'insert' && o.row.id === op.id)
      if (ins) ins.row = { ...ins.row, data: { ...ins.row.data, ...op.patch } }
      else q.push(op)
    } else if (op.op === 'delete') {
      // Even an unsent-looking insert may have reached the server before a connection failed.
      outbox.current = q.filter((o) => o === active || itemId(o) !== op.id)
      outbox.current.push(op)
    } else q.push(op)
    disk.saveOutbox(outbox.current, fail)
    setPending(outbox.current.length)
    return flush()
  }, [flush, fail])

  // ---------- load + realtime ----------
  // After the first load only what changed is fetched, plus the list of ids
  // (tiny) to notice anything deleted on the other phone.
  const refresh = useCallback(async (opts) => {
    setLookedAt(Date.now())
    if (!isCloud) return
    setSyncing(true)
    const wasSignedIn = signedIn()
    let complete = false // the items here match the server's
    try {
      const since = opts?.full === true ? null : disk.readSynced()
      const before = new Map(itemsRef.current.map((row) => [row.id, row]))
      const pendingBefore = outbox.current.map(itemId)
      const incremental = since && before.size > 0
      const pageAll = async (q) => {
        const out = []
        for (let from = 0; ; from += 1000) {
          const { data, error } = await q().range(from, from + 999)
          if (error) throw error
          out.push(...data)
          if (data.length < 1000) return out
        }
      }
      const rows = incremental
        ? await pageAll(() => supabase.from('items').select('*').gt('updated_at', since).order('updated_at').order('id'))
        : await pageAll(() => supabase.from('items').select('*').order('created_at', { ascending: false }).order('id'))
      const newest = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), since || '')
      const ids = new Set((incremental
        ? await pageAll(() => supabase.from('items').select('id').order('id'))
        : rows).map((r) => r.id))
      const changed = new Set(rows.map((r) => r.id))
      commit((xs) => {
        const current = new Map(xs.map((row) => [row.id, row]))
        const queued = new Set([...pendingBefore, ...outbox.current.map(itemId)])
        // Preserve local edits and newer realtime events that arrived during this fetch.
        const keepLocal = (id) => queued.has(id) || current.get(id) !== before.get(id)
        const kept = xs.filter((x) => keepLocal(x.id) || (ids.has(x.id) && !changed.has(x.id)))
        return [...kept, ...rows.filter((r) => ids.has(r.id) && !keepLocal(r.id))]
      })
      // a few seconds of overlap so nothing saved at the same moment is missed
      if (newest) disk.saveSynced(new Date(Date.parse(newest) - 5000).toISOString())
      const have = new Set([...pendingBefore, ...itemsRef.current.map((x) => x.id)])
      complete = [...ids].every((id) => have.has(id))
    } catch (error) {
      if (!isNetErr(error)) fail('Could not load your data', error)
    } finally {
      setSyncing(false)
    }
    // Remove deleted photos from the server, but only when it's certain nothing uses them:
    // the items are fresh, and no change is still unsent (one that fails brings the old photo back)
    flush().then(async () => {
      if (!complete || !(await wasSignedIn) || !(await signedIn()) || outbox.current.length) return
      removeDuePhotos((path) => JSON.stringify([itemsRef.current, outbox.current]).includes(path))
    })
  }, [commit, fail, flush])

  useEffect(() => {
    if (!isCloud || !authed) return
    refresh()
    const stopDue = onPhotosDue(() => refresh())
    const channel = supabase
      .channel('items-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, (p) => {
        const id = p.eventType === 'DELETE' ? p.old.id : p.new.id
        if (outbox.current.some((op) => itemId(op) === id)) return
        if (p.eventType === 'DELETE') commit((xs) => xs.filter((x) => x.id !== p.old.id))
        else commit((xs) => [p.new, ...xs.filter((x) => x.id !== p.new.id)])
      })
      .subscribe()
    const onFocus = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onFocus)
    // keep trying queued changes while the app is open
    const retry = setInterval(() => { if (outbox.current.length && navigator.onLine) flush() }, 20000)
    return () => { stopDue(); supabase.removeChannel(channel); document.removeEventListener('visibilitychange', onFocus); clearInterval(retry) }
  }, [authed, refresh, commit, flush])

  useEffect(() => {
    const up = () => { setOnline(true); refresh() }, down = () => setOnline(false)
    window.addEventListener('online', up); window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [refresh])

  // ---------- mutations (show right away, then saved through the outbox) ----------
  const add = useCallback(async (kind, data) => {
    const now = new Date().toISOString()
    const row = { id: crypto.randomUUID(), kind, data, created_by: localStorage.getItem(ME_KEY), created_at: now, updated_at: now }
    commit((xs) => [row, ...xs])
    await queue({ op: 'insert', row })
    return row
  }, [commit, queue])

  const update = useCallback(async (id, patch) => {
    const prev = itemsRef.current.find((x) => x.id === id)
    if (!prev) return
    const data = { ...prev.data, ...patch }
    commit((xs) => xs.map((x) => (x.id === id ? { ...x, data, updated_at: new Date().toISOString() } : x)))
    await queue({ op: 'patch', id, base: prev.data, patch })
  }, [commit, queue])

  // Deleting shows "Deleted · Undo". Deletes made together (a jar and its
  // entries, a trip and its items) come back together.
  const undoBatch = useRef(null)
  const restore = useCallback((rows) => {
    commit((xs) => [...rows, ...xs.filter((x) => !rows.some((r) => r.id === x.id))])
    for (const r of rows) {
      for (const path of filesIn(r.data)) cancelPhotoDelete(path)
      queue({ op: 'insert', row: r })
    }
  }, [commit, queue])
  // A deleted item is also copied to "Recently deleted" (kind 'trash') for
  // 30 days, with its photo kept. The daily job clears older ones.
  const dropTrash = useCallback((ids) => {
    if (!ids.length) return
    commit((xs) => xs.filter((x) => !ids.includes(x.id)))
    for (const id of ids) queue({ op: 'delete', id })
  }, [commit, queue])
  const remove = useCallback(async (id, { undo = true } = {}) => {
    const prev = itemsRef.current.find((x) => x.id === id)
    commit((xs) => xs.filter((x) => x.id !== id))
    if (undo && prev) {
      if (!undoBatch.current) {
        const batch = undoBatch.current = { rows: [], trash: [], group: crypto.randomUUID() }
        setTimeout(() => {
          undoBatch.current = null
          onUndo?.('Deleted', () => { restore(batch.rows); dropTrash(batch.trash) })
        }, 0)
      }
      const batch = undoBatch.current
      batch.rows.push(prev)
      if (!NO_TRASH.has(prev.kind)) {
        const now = new Date().toISOString()
        const t = { id: crypto.randomUUID(), kind: 'trash', data: { row: prev, group: batch.group, at: now, by: localStorage.getItem(ME_KEY) }, created_by: localStorage.getItem(ME_KEY), created_at: now, updated_at: now }
        batch.trash.push(t.id)
        commit((xs) => [t, ...xs])
        queue({ op: 'insert', row: t })
      }
    }
    await queue({ op: 'delete', id })
  }, [commit, queue, onUndo, restore, dropTrash])

  // Put a group of deleted things back (from Settings > Recently deleted)
  const putBack = useCallback((group) => {
    const trash = itemsRef.current.filter((x) => x.kind === 'trash' && x.data.group === group)
    const have = new Set(itemsRef.current.map((x) => x.id))
    const rows = trash.map((t) => t.data.row).filter((r) => r && !have.has(r.id))
    if (rows.length) restore(rows)
    dropTrash(trash.map((t) => t.id))
    return rows.length
  }, [restore, dropTrash])

  // Delete groups from "Recently deleted" for good, with photos nothing else still uses
  const purge = useCallback((groups) => {
    const want = new Set(groups)
    const trash = itemsRef.current.filter((x) => x.kind === 'trash' && want.has(x.data.group))
    if (!trash.length) return 0
    const ids = new Set(trash.map((t) => t.id))
    const photos = new Set(trash.flatMap((t) => filesIn(t.data.row?.data)))
    for (const r of itemsRef.current) if (!ids.has(r.id)) for (const ph of filesIn(r.data)) photos.delete(ph)
    dropTrash([...ids])
    for (const ph of photos) deletePhoto(ph)
    return new Set(trash.map((t) => t.data.group)).size
  }, [dropTrash])

  const importItems = useCallback(async (rows) => {
    if (isCloud) {
      const { error } = await supabase.from('items').upsert(rows)
      if (error) throw error
    }
    const restored = new Set(rows.map((r) => r.id))
    commit((xs) => [...rows, ...xs.filter((x) => !restored.has(x.id))])
  }, [commit])

  // ---------- derived ----------
  const lastKinds = useRef({})
  const byKind = useMemo(() => {
    const m = {}, last = lastKinds.current
    for (const it of items) (m[it.kind] ||= []).push(it)
    // a kind where nothing changed keeps the same list, so what's worked out from it is kept too
    for (const k in m) if (last[k] && sameList(last[k], m[k])) m[k] = last[k]
    return (lastKinds.current = m)
  }, [items])
  const list = useCallback((k) => byKind[k] || NONE, [byKind])

  const settingsItem = byKind.settings?.[0]
  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...(settingsItem?.data || {}) }), [settingsItem])
  const saveSettings = useCallback((patch) => (settingsItem ? update(settingsItem.id, patch) : add('settings', patch)), [settingsItem, update, add])

  const partnerSlot = meSlot ? (meSlot === '1' ? '2' : '1') : null
  const value = useMemo(() => {
    const nameOf = (slot) => (slot === '1' ? settings.name1 : slot === '2' ? settings.name2 : slot || 'Someone')
    return {
      items, byKind, list, add, update, remove, putBack, purge, importItems, refresh,
      settings, saveSettings, authed, signIn, signOut, me: meSlot ? nameOf(meSlot) : null, meSlot, setMe,
      partner: partnerSlot ? nameOf(partnerSlot) : null, partnerSlot, nameOf, online, lookedAt,
    }
  }, [items, byKind, list, add, update, remove, putBack, purge, importItems, refresh, settings, saveSettings, authed, signIn, signOut, meSlot, setMe, partnerSlot, online, lookedAt])
  const sync = useMemo(() => ({ syncing, pending }), [syncing, pending])
  return <StoreCtx.Provider value={value}><SyncCtx.Provider value={sync}>{children}</SyncCtx.Provider></StoreCtx.Provider>
}
