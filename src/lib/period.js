import { addDays, daysBetween, todayISO } from './dates'

const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length

// entries: [{ start: 'YYYY-MM-DD', end?: 'YYYY-MM-DD' }]
export function cycleStats(entries, fallbackCycle = 28, fallbackLength = 5) {
  const sorted = [...entries].filter((e) => e.start).sort((a, b) => a.start.localeCompare(b.start))
  const gaps = []
  for (let i = 1; i < sorted.length; i++) {
    const g = daysBetween(sorted[i - 1].start, sorted[i].start)
    if (g >= 15 && g <= 60) gaps.push(g) // ignore obviously wrong logs
  }
  const recentGaps = gaps.slice(-6)
  const lengths = sorted.filter((e) => e.end).map((e) => daysBetween(e.start, e.end) + 1).filter((n) => n > 0 && n < 15).slice(-6)
  const cycle = recentGaps.length ? Math.round(avg(recentGaps)) : fallbackCycle
  const length = lengths.length ? Math.round(avg(lengths)) : fallbackLength
  const last = sorted[sorted.length - 1] || null

  let nextStart = null, ovulation = null, fertileStart = null, fertileEnd = null, cycleDay = null, phase = null
  if (last) {
    nextStart = addDays(last.start, cycle)
    const today = todayISO()
    while (daysBetween(today, nextStart) < -length) nextStart = addDays(nextStart, cycle) // skip missed logs
    ovulation = addDays(nextStart, -14)
    fertileStart = addDays(ovulation, -5)
    fertileEnd = addDays(ovulation, 1)
    cycleDay = daysBetween(last.start, today) + 1
    const periodEnd = last.end || addDays(last.start, length - 1)
    if (today >= last.start && today <= periodEnd) phase = 'Period'
    else if (today >= fertileStart && today <= fertileEnd) phase = today === ovulation ? 'Ovulation' : 'Fertile window'
    else if (today < fertileStart) phase = 'Follicular'
    else phase = 'Luteal'
  }
  return { sorted, cycle, length, last, nextStart, ovulation, fertileStart, fertileEnd, cycleDay, phase, hasHistory: recentGaps.length > 0 }
}

// Map of date -> 'period' | 'predicted' | 'fertile' | 'ovulation' for calendars
export function periodDayMap(entries, stats, monthsAhead = 3) {
  const map = {}
  for (const e of stats.sorted) {
    const end = e.end || addDays(e.start, stats.length - 1)
    for (let d = e.start; d <= end; d = addDays(d, 1)) map[d] = 'period'
  }
  if (stats.nextStart) {
    let start = stats.nextStart
    for (let i = 0; i < monthsAhead; i++) {
      const ov = addDays(start, -14)
      for (let d = addDays(ov, -5); d <= addDays(ov, 1); d = addDays(d, 1)) if (!map[d]) map[d] = d === ov ? 'ovulation' : 'fertile'
      for (let j = 0; j < stats.length; j++) { const d = addDays(start, j); if (!map[d]) map[d] = 'predicted' }
      start = addDays(start, stats.cycle)
    }
  }
  return map
}
