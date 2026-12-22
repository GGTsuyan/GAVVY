// Which sections Home shows, and in what order. Everyone can have their own: it's saved on the phone.
// The day counter isn't in here, it's always first.
export const LAYOUT_KEY = 'gavvy-home-v1'
export const SECTIONS = [
  { id: 'special', name: 'Monthsary card', hint: 'On monthsaries and anniversaries' },
  { id: 'recap', name: 'Monthly recap', hint: 'In the first week of a month' },
  { id: 'locket', name: 'Locket and moods', hint: 'Their photo, both moods and nudges' },
  { id: 'question', name: 'Daily question' },
  { id: 'coming', name: 'Coming up', hint: 'Your next dates' },
  { id: 'extras', name: 'Where we are', hint: 'Also doodles, jar notes and capsules for you' },
  { id: 'here', name: 'You were here', hint: 'When you’re near the place of a memory' },
  { id: 'onthisday', name: 'On this day', hint: 'Memories from earlier years' },
]
export const DEFAULT_LAYOUT = { order: SECTIONS.map((s) => s.id), hidden: [] }

// Whatever was saved, made to fit today's sections: ones it doesn't know go after the section they normally follow
export function fitLayout(saved) {
  const known = new Set(DEFAULT_LAYOUT.order)
  const ids = (xs) => (Array.isArray(xs) ? [...new Set(xs)].filter((id) => known.has(id)) : [])
  const order = ids(saved?.order)
  DEFAULT_LAYOUT.order.forEach((id, i) => {
    if (order.includes(id)) return
    const before = DEFAULT_LAYOUT.order.slice(0, i).reverse().find((x) => order.includes(x))
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, id)
  })
  return { order, hidden: ids(saved?.hidden) }
}

export const isDefault = ({ order, hidden }) => !hidden.length && order.every((id, i) => id === DEFAULT_LAYOUT.order[i])
export const toggleSection = (l, id) => ({ ...l, hidden: l.hidden.includes(id) ? l.hidden.filter((x) => x !== id) : [...l.hidden, id] })
export function moveSection(l, id, by) {
  const from = l.order.indexOf(id), to = from + by
  if (from < 0 || to < 0 || to >= l.order.length) return l
  const order = [...l.order]
  order.splice(to, 0, ...order.splice(from, 1))
  return { ...l, order }
}

export function readLayout(storage = localStorage) {
  try { return fitLayout(JSON.parse(storage.getItem(LAYOUT_KEY))) } catch { return DEFAULT_LAYOUT }
}
// false when the phone couldn't save it
export function saveLayout(l, storage = localStorage) {
  try {
    if (isDefault(l)) storage.removeItem(LAYOUT_KEY)
    else storage.setItem(LAYOUT_KEY, JSON.stringify(l))
    return true
  } catch { return false }
}
