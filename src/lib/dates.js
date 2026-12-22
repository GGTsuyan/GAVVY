// All dates are handled as local 'YYYY-MM-DD' strings to avoid timezone bugs.
const pad = (n) => String(n).padStart(2, '0')

export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseISO = (s) => {
  if (!s) return null
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const todayISO = () => toISO(new Date())
export const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return toISO(d) }
export const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 86400000)

// toLocaleDateString sets itself up again on every call, which is slow in a long list, so each format is kept.
// In UTC on both sides: a kept format would stay in the old time zone after a flight.
const formats = new Map()
export function fmt(s, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
  if (!s) return ''
  const key = JSON.stringify(opts)
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(undefined, { ...opts, timeZone: 'UTC' }))
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  const at = Date.UTC(y, m - 1, d)
  return Number.isNaN(at) ? 'Invalid Date' : formats.get(key).format(at)
}
export const fmtShort = (s) => fmt(s, { month: 'short', day: 'numeric' })

export function relDays(s) {
  const n = daysBetween(todayISO(), s)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${-n} days ago`
}

// That day of the month, or the month's last day when it is shorter
const dayIn = (y, m, day) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()))

// Next yearly occurrence of a date (on or after `from`, never before the date itself)
export function nextAnnual(s, from = todayISO()) {
  const d = parseISO(s), f = parseISO(from)
  if (f < d) return toISO(d)
  let next = dayIn(f.getFullYear(), d.getMonth(), d.getDate())
  if (next < f) next = dayIn(f.getFullYear() + 1, d.getMonth(), d.getDate())
  return toISO(next)
}

// Next monthly occurrence of the day-of-month (same rules)
export function nextMonthly(s, from = todayISO()) {
  const d = parseISO(s), f = parseISO(from)
  if (f < d) return toISO(d)
  for (let i = 0; i < 2; i++) {
    const c = dayIn(f.getFullYear(), f.getMonth() + i, d.getDate())
    if (c >= f) return toISO(c)
  }
}

// Whole months + leftover days between two dates (Jan 31 to Feb 28 is a whole month)
export function monthsAndDays(start, end = todayISO()) {
  const a = parseISO(start), b = parseISO(end)
  const at = (n) => dayIn(a.getFullYear(), a.getMonth() + n, a.getDate())
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth())
  if (b < at(months)) months--
  return { months, days: Math.round((b - at(months)) / 86400000) }
}

export const timeAgo = (iso) => {
  const s = (Date.now() - new Date(iso)) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}
