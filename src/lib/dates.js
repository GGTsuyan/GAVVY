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

export function fmt(s, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
  const d = parseISO(s)
  return d ? d.toLocaleDateString(undefined, opts) : ''
}
export const fmtShort = (s) => fmt(s, { month: 'short', day: 'numeric' })

export function relDays(s) {
  const n = daysBetween(todayISO(), s)
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${-n} days ago`
}

// Next yearly occurrence of a date (on or after today)
export function nextAnnual(s, from = todayISO()) {
  const d = parseISO(s), f = parseISO(from)
  let next = new Date(f.getFullYear(), d.getMonth(), d.getDate())
  if (next < f) next = new Date(f.getFullYear() + 1, d.getMonth(), d.getDate())
  return toISO(next)
}

// Next monthly occurrence of the day-of-month (clamped to month length)
export function nextMonthly(s, from = todayISO()) {
  const day = parseISO(s).getDate(), f = parseISO(from)
  for (let i = 0; i < 3; i++) {
    const y = f.getFullYear(), m = f.getMonth() + i
    const last = new Date(y, m + 1, 0).getDate()
    const c = new Date(y, m, Math.min(day, last))
    if (c >= f) return toISO(c)
  }
}

// Whole months + leftover days between two dates
export function monthsAndDays(start, end = todayISO()) {
  const a = parseISO(start), b = parseISO(end)
  let months = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth())
  if (b.getDate() < a.getDate()) months--
  const anchor = new Date(a.getFullYear(), a.getMonth() + months, a.getDate())
  return { months, days: Math.round((b - anchor) / 86400000) }
}

export const timeAgo = (iso) => {
  const s = (Date.now() - new Date(iso)) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}
