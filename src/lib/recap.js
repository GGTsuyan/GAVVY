// Looking back on a month or a year: what's in it, and which photos show it best.
// Used by the page (pages/Review.jsx), the card on Home and the morning job (api/daily.js).
// The cycle tracker (kind 'cycle-day') and wellness are never read here.
import { addDays, parseISO, toISO } from './dates.js'

export const RECAP_KINDS = ['memory', 'snap', 'daily-photo', 'cam', 'mood', 'answer', 'list', 'trip', 'letter', 'nudge', 'jar-note']

// ---------- which days ----------
const dayIn = (y, m, day) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate())) // 29 February becomes the 28th
const anniversary = (start, n) => { const s = parseISO(start); return toISO(dayIn(s.getFullYear() + n, s.getMonth(), s.getDate())) }

// Year N runs from the Nth-1 anniversary to the day before the Nth
export const yearRange = (start, n) => ({ from: anniversary(start, n - 1), to: addDays(anniversary(start, n), -1) })
// The year you're in now, 0 before the start date
export function yearNow(start, today) {
  if (!start || start > today) return 0
  let n = 1
  while (anniversary(start, n) <= today) n++
  return n
}

// Months are 'YYYY-MM'
export const monthRange = (month) => { const [y, m] = month.split('-').map(Number); return { from: `${month}-01`, to: toISO(new Date(y, m, 0)) } }
export const addMonths = (month, n) => { const [y, m] = month.split('-').map(Number); return toISO(new Date(y, m - 1 + n, 1)).slice(0, 7) }
export const isMonth = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s || '')

// ---------- what's in it ----------
const localDay = (at) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? '' : toISO(d) }
// The day something belongs to
export function dayOf(it) {
  const d = it.data || {}
  if (it.kind === 'memory') return d.date || ''
  if (it.kind === 'daily-photo' || it.kind === 'answer') return d.date || localDay(it.created_at)
  if (it.kind === 'cam') return localDay(d.date || it.created_at)
  if (it.kind === 'trip') return d.start || localDay(it.created_at)
  if (it.kind === 'list') return localDay(it.updated_at) // when it was ticked off
  return localDay(it.created_at)
}

const PHOTO_KINDS = ['memory', 'snap', 'daily-photo', 'cam']
const liked = (d) => Object.values(d.react || {}).filter(Boolean).length * 3 + Math.min(3, d.replies?.length || 0) * 2
// The ones with hearts, replies or a story of their own, from as many different days as there are. Oldest first.
export function bestPhotos(items, most = 9) {
  const all = items.filter((it) => PHOTO_KINDS.includes(it.kind) && it.data.photo)
    .map((it) => ({ it, day: dayOf(it), score: liked(it.data) + (it.kind === 'memory' ? 4 : it.kind === 'cam' ? 0 : 1) }))
    .sort((a, b) => b.score - a.score || (a.day < b.day ? 1 : a.day > b.day ? -1 : 0))
  const days = new Set(), first = [], rest = []
  for (const x of all) { if (days.has(x.day)) rest.push(x); else { days.add(x.day); first.push(x) } }
  return [...first, ...rest].slice(0, most).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
    .map(({ it }) => ({ id: it.id, photo: it.kind === 'cam' ? it.data.view || it.data.photo : it.data.photo, title: it.data.title || it.data.caption || '' }))
}

// A question you both answered, so nobody reads an answer before giving their own
function bothAnswered(answers) {
  const byDay = {}
  for (const a of answers) if (a.data.text) (byDay[dayOf(a)] ||= {})[a.created_by] ||= a.data
  const pairs = Object.values(byDay).filter((d) => d['1'] && d['2'])
  const long = (d) => d['1'].text.length + d['2'].text.length
  const nice = pairs.filter((d) => d['1'].text.length <= 240 && d['2'].text.length <= 240)
  const best = (nice.length ? nice : pairs).sort((a, b) => long(b) - long(a))[0]
  return best ? { q: best['1'].q || best['2'].q || '', 1: best['1'].text, 2: best['2'].text } : null
}

const top = (names) => {
  const n = {}
  for (const x of names) if (x) n[x] = (n[x] || 0) + 1
  return Object.entries(n).sort((a, b) => b[1] - a[1])
}

// items: everything (or at least the RECAP_KINDS), { from, to }: days, both included
export function recapOf(items, { from, to }) {
  const by = Object.fromEntries(RECAP_KINDS.map((k) => [k, []]))
  for (const it of items) if (by[it.kind] && it.data) { const d = dayOf(it); if (d >= from && d <= to) by[it.kind].push(it) }
  const per = (k) => ({ 1: by[k].filter((x) => x.created_by === '1').length, 2: by[k].filter((x) => x.created_by === '2').length })
  const mems = [...by.memory].sort((a, b) => (a.data.date < b.data.date ? -1 : a.data.date > b.data.date ? 1 : 0))
  const taken = [...by.snap, ...by['daily-photo'], ...by.cam].filter((x) => x.data.photo)
  const out = {
    memories: mems.length,
    first: mems[0] || null,
    taken: taken.length,
    photos: bestPhotos([...mems, ...taken]),
    places: top(mems.map((m) => m.data.location?.trim())).slice(0, 5),
    mood: top(by.mood.map((m) => m.data.k))[0] || null,
    answers: new Set(by.answer.map(dayOf)).size,
    answer: bothAnswered(by.answer),
    dates: by.list.filter((i) => i.data.list === 'dates' && i.data.done),
    trips: by.trip.length,
    letters: per('letter'), nudges: per('nudge'), jar: per('jar-note'),
  }
  // Something to look back on: a month with only a few nudges isn't
  out.any = Boolean(out.memories || out.taken || out.mood || out.answers || out.dates.length || out.trips)
  return out
}

// "3 memories, 41 photos and 12 questions answered"
export function recapText(r) {
  const some = (n, one, many) => n && `${n} ${n === 1 ? one : many}`
  const parts = [some(r.memories, 'memory', 'memories'), some(r.taken, 'photo', 'photos'), some(r.answers, 'question answered', 'questions answered'), some(r.dates.length, 'date idea done', 'date ideas done')].filter(Boolean).slice(0, 3)
  if (!parts.length) return 'A quiet month, with a few things to look back on'
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

// Which month to look back on: last month, during the first week of a new one
export function monthToShow(today, start) {
  if (Number(today.slice(8, 10)) > 7) return null
  const month = addMonths(today.slice(0, 7), -1)
  return start && month < start.slice(0, 7) ? null : month
}
