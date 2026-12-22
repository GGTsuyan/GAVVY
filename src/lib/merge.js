// Two phones changed the same thing: keep both changes.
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
  if (Array.isArray(mine) && Array.isArray(theirs) && (base == null || Array.isArray(base))) { // e.g. replies: keep both sides' additions
    base ||= [] // both added the first one
    const added = mine.filter((x) => !base.some((y) => same(x, y)))
    const removed = base.filter((x) => !mine.some((y) => same(x, y)))
    return [...theirs.filter((x) => !removed.some((y) => same(x, y))), ...added.filter((x) => !theirs.some((y) => same(x, y)))]
  }
  return mine
}
export const mergeData = (server, base, patch) => {
  const out = { ...server }
  for (const [k, v] of Object.entries(patch)) out[k] = mergeField(server?.[k], base?.[k], v)
  return out
}
