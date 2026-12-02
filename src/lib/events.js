import { daysBetween, monthsAndDays, nextAnnual, nextMonthly, todayISO, parseISO } from './dates.js'

// Expand an event's date for repeating events
export function occurrence(ev, from = todayISO()) {
  if (ev.repeat === 'yearly') return nextAnnual(ev.date, from)
  if (ev.repeat === 'monthly') return nextMonthly(ev.date, from)
  return ev.date
}

// Does the event fall on a given day?
export function occursOn(ev, iso) {
  if (!ev.date || iso < ev.date) return false
  if (ev.repeat === 'yearly') return ev.date.slice(5) === iso.slice(5)
  if (ev.repeat === 'monthly') return ev.date.slice(8) === iso.slice(8)
  return ev.date === iso
}

export function upcoming(settings, events, limit = 8) {
  const today = todayISO()
  const out = []
  if (settings.startDate) {
    const anniv = nextAnnual(settings.startDate)
    const years = parseISO(anniv).getFullYear() - parseISO(settings.startDate).getFullYear()
    if (years > 0) out.push({ id: 'anniv', emoji: '💍', title: `${years}${ord(years)} anniversary`, date: anniv })
    const mon = nextMonthly(settings.startDate)
    const { months } = monthsAndDays(settings.startDate, mon)
    if (months % 12 !== 0) out.push({ id: 'mon', emoji: '🌹', title: `${months} months together`, date: mon })
  }
  if (settings.nextMeet && settings.nextMeet >= today) out.push({ id: 'meet', emoji: '🫂', title: 'Together again', date: settings.nextMeet })
  for (const it of events) {
    const d = occurrence(it.data)
    if (d && d >= today) out.push({ id: it.id, emoji: it.data.emoji || '📅', title: it.data.title, date: d, item: it })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, limit).map((e) => ({ ...e, days: daysBetween(today, e.date) }))
}

export function ord(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100
  return s[(v - 20) % 10] || s[v] || s[0]
}
