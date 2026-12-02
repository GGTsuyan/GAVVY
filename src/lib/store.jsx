import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, isCloud, COUPLE_EMAIL } from './supabase'

const CACHE_KEY = 'gavvy-items-v3'
const ME_KEY = 'gavvy-me'
const LOCAL_AUTH_KEY = 'gavvy-local-auth'

export const DEFAULT_SETTINGS = { name1: 'Gab', name2: 'Avi', startDate: '2025-07-09', cycleLength: 28, periodLength: 5 }

const readCache = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || [] } catch { return [] } }
const writeCache = (items) => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(items)) } catch { /* storage full */ } }
const sortItems = (xs) => [...xs].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))

const StoreCtx = createContext(null)
export const useStore = () => useContext(StoreCtx)

export function StoreProvider({ children, onError }) {
  const [items, setItems] = useState(readCache)
  const [authed, setAuthed] = useState(isCloud ? null : localStorage.getItem(LOCAL_AUTH_KEY) === '1')
  const [meSlot, setMeState] = useState(() => { const v = localStorage.getItem(ME_KEY); return v === '1' || v === '2' ? v : null })
  const [syncing, setSyncing] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const itemsRef = useRef(items)
  itemsRef.current = items

  const commit = useCallback((updater) => {
    setItems((prev) => { const next = sortItems(updater(prev)); writeCache(next); return next })
  }, [])

  const fail = useCallback((msg, err) => { console.error(msg, err); onError?.(`${msg}${err?.message ? `: ${err.message}` : ''}`) }, [onError])

  // ---------- auth ----------
  useEffect(() => {
    if (!isCloud) return
    supabase.auth.getSession().then(({ data }) => setAuthed(!!data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setAuthed(!!session))
    return () => sub.subscription.unsubscribe()
  }, [])

  const signIn = useCallback(async (pin) => {
    if (!isCloud) { localStorage.setItem(LOCAL_AUTH_KEY, '1'); setAuthed(true); return }
    const { error } = await supabase.auth.signInWithPassword({ email: COUPLE_EMAIL, password: pin })
    if (error) throw new Error(error.message.includes('Invalid') ? 'Wrong PIN' : error.message)
  }, [])

  const signOut = useCallback(async () => {
    if (isCloud) await supabase.auth.signOut()
    localStorage.removeItem(LOCAL_AUTH_KEY)
    localStorage.removeItem(ME_KEY)
    setMeState(null)
    setAuthed(false)
  }, [])

  const setMe = useCallback((slot) => { localStorage.setItem(ME_KEY, slot); setMeState(slot) }, [])

  // ---------- load + realtime ----------
  const refresh = useCallback(async () => {
    if (!isCloud) return
    setSyncing(true)
    const all = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('items').select('*').range(from, from + 999)
      if (error) { setSyncing(false); return fail('Could not load your data', error) }
      all.push(...data)
      if (data.length < 1000) break
    }
    commit(() => all)
    setSyncing(false)
  }, [commit, fail])

  useEffect(() => {
    if (!isCloud || !authed) return
    refresh()
    const channel = supabase
      .channel('items-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items' }, (p) => {
        if (p.eventType === 'DELETE') commit((xs) => xs.filter((x) => x.id !== p.old.id))
        else commit((xs) => [p.new, ...xs.filter((x) => x.id !== p.new.id)])
      })
      .subscribe()
    const onFocus = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onFocus)
    return () => { supabase.removeChannel(channel); document.removeEventListener('visibilitychange', onFocus) }
  }, [authed, refresh, commit])

  useEffect(() => {
    const up = () => { setOnline(true); refresh() }, down = () => setOnline(false)
    window.addEventListener('online', up); window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [refresh])

  // ---------- mutations (optimistic, one row at a time) ----------
  const add = useCallback(async (kind, data) => {
    const now = new Date().toISOString()
    const row = { id: crypto.randomUUID(), kind, data, created_by: localStorage.getItem(ME_KEY), created_at: now, updated_at: now }
    commit((xs) => [row, ...xs])
    if (isCloud) {
      const { error } = await supabase.from('items').insert(row)
      if (error) { commit((xs) => xs.filter((x) => x.id !== row.id)); fail('Could not save', error); return null }
    }
    return row
  }, [commit, fail])

  const update = useCallback(async (id, patch) => {
    const prev = itemsRef.current.find((x) => x.id === id)
    if (!prev) return
    const data = { ...prev.data, ...patch }
    commit((xs) => xs.map((x) => (x.id === id ? { ...x, data, updated_at: new Date().toISOString() } : x)))
    if (isCloud) {
      const { error } = await supabase.from('items').update({ data }).eq('id', id)
      if (error) { commit((xs) => xs.map((x) => (x.id === id ? prev : x))); fail('Could not update', error) }
    }
  }, [commit, fail])

  const remove = useCallback(async (id) => {
    const prev = itemsRef.current.find((x) => x.id === id)
    commit((xs) => xs.filter((x) => x.id !== id))
    if (isCloud) {
      const { error } = await supabase.from('items').delete().eq('id', id)
      if (error) { if (prev) commit((xs) => [prev, ...xs]); fail('Could not delete', error) }
    }
  }, [commit, fail])

  const importItems = useCallback(async (rows) => {
    commit((xs) => [...rows, ...xs.filter((x) => !rows.some((r) => r.id === x.id))])
    if (isCloud) {
      const { error } = await supabase.from('items').upsert(rows)
      if (error) fail('Import failed', error)
    }
  }, [commit, fail])

  // ---------- derived ----------
  const byKind = useMemo(() => {
    const m = {}
    for (const it of items) (m[it.kind] ||= []).push(it)
    return m
  }, [items])

  const settingsItem = byKind.settings?.[0]
  const settings = { ...DEFAULT_SETTINGS, ...(settingsItem?.data || {}) }
  const saveSettings = useCallback((patch) => (settingsItem ? update(settingsItem.id, patch) : add('settings', patch)), [settingsItem, update, add])

  const nameOf = (slot) => (slot === '1' ? settings.name1 : slot === '2' ? settings.name2 : slot || 'Someone')
  const partnerSlot = meSlot ? (meSlot === '1' ? '2' : '1') : null
  const me = meSlot ? nameOf(meSlot) : null
  const partner = partnerSlot ? nameOf(partnerSlot) : null

  const value = {
    items, byKind, list: (k) => byKind[k] || [], add, update, remove, importItems, refresh,
    settings, saveSettings, authed, signIn, signOut, me, meSlot, setMe, partner, partnerSlot, nameOf, syncing, online,
  }
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}
