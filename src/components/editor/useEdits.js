// Reading and changing the settings in the history from a panel. Photos from before version 5 stay as they
// are until the first change, and then continue as version 5.
import { useSyncExternalStore } from 'react'
import { upgrade } from '../../lib/develop/model'

const made = new WeakMap()
export const editable = (edits) => {
  if (!made.has(edits)) made.set(edits, upgrade(edits))
  return made.get(edits)
}
// Only draws again when what `pick` gives is different, so it must give a number, text or yes/no
export const useEdits = (history, pick) => useSyncExternalStore(history.subscribe, () => pick(editable(history.get())))

// make: settings -> new settings. key: see editHistory.js
export function change(history, make, key) {
  const now = editable(history.get()), next = make(now)
  if (next !== now && JSON.stringify(next) !== JSON.stringify(now)) history.set(next, key)
}
