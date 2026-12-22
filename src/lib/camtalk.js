// Hearts and replies on Gavvy Cam photos and shared videos: what a gallery tile shows, and which are new.
// Nobody gets a notification for these, so the dot on the tile is how you find out.
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useStore } from './store'

export const byTime = (replies) => (Array.isArray(replies) ? [...replies].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)) : [])

// The last time someone else than `me` reacted or replied, '' if never
export const lastFrom = (data, me) => [
  ...byTime(data.replies).filter((r) => r.by !== me).map((r) => r.at),
  ...Object.entries(data.reactAt || {}).filter(([slot, at]) => slot !== me && at && data.react?.[slot]).map(([, at]) => at),
].sort().at(-1) || ''

// null when there's nothing. seen: { since, [item id]: time of the last thing that was seen }
export function talkOf(item, me, seen, nameOf) {
  const replies = byTime(item.data.replies).length, hearts = Object.entries(item.data.react || {}).filter(([, e]) => e)
  if (!replies && !hearts.length) return null
  const last = lastFrom(item.data, me)
  const isNew = Boolean(last) && last > (seen[item.id] || seen.since || '')
  const said = [...hearts.map(([slot, e]) => `${nameOf(slot)} reacted ${e}`), replies && `${replies} ${replies === 1 ? 'reply' : 'replies'}`, isNew && 'new'].filter(Boolean)
  return { replies, emoji: hearts.map(([, e]) => e).join(''), isNew, text: said.join(', ') }
}

const KEY = 'gavvy-cam-talk-v1'
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(seen)) } catch { /* storage full */ } }
let seen = null
const load = () => {
  if (seen) return seen
  seen = read()
  if (!seen?.since) { seen = { since: new Date().toISOString() }; save() } // a phone that's new here: not everything is new
  return seen
}
const listeners = new Set()
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l) }
export function markTalkSeen(item) {
  const me = (() => { try { return localStorage.getItem('gavvy-me') } catch { return null } })()
  const last = lastFrom(item.data, me)
  if (!last || last <= (load()[item.id] || seen.since)) return
  seen = { ...seen, [item.id]: last }
  save()
  for (const l of listeners) l()
}

// (id of the item) -> what its tile shows
export function useCamTalk() {
  const { list, meSlot, nameOf } = useStore()
  const items = list('cam')
  const marks = useSyncExternalStore(subscribe, load)
  const byId = useMemo(() => new Map(items.map((it) => [it.id, it])), [items])
  return useCallback((id) => (byId.has(id) ? talkOf(byId.get(id), meSlot, marks, nameOf) : null), [byId, meSlot, marks, nameOf])
}
