import { addDays, daysBetween, todayISO } from './dates.js'

// Cycle model (like Flo): each day can have a log { date, flow, symptoms, moods, ... }.
// Periods are derived from consecutive days with light/medium/heavy flow.

export const FLOWS = [
  { k: '', label: 'None' },
  { k: 'spotting', label: 'Spotting' },
  { k: 'light', label: 'Light' },
  { k: 'medium', label: 'Medium' },
  { k: 'heavy', label: 'Heavy' },
]
const BLEEDING = new Set(['light', 'medium', 'heavy'])

const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length

export function derivePeriods(days) {
  const dates = [...new Set(days.filter((d) => BLEEDING.has(d.flow)).map((d) => d.date))].sort()
  const out = []
  for (const d of dates) {
    const cur = out[out.length - 1]
    if (cur && daysBetween(cur.end, d) <= 2) cur.end = d // allow one missed day
    else out.push({ start: d, end: d })
  }
  return out
}

export function cycleStats(days, settings = {}) {
  const fallbackCycle = settings.cycleLength || 28
  const fallbackLength = settings.periodLength || 5
  const luteal = settings.lutealLength || 14
  const today = todayISO()
  const periods = derivePeriods(days)

  const cycles = []
  for (let i = 0; i < periods.length - 1; i++) {
    const length = daysBetween(periods[i].start, periods[i + 1].start)
    cycles.push({ start: periods[i].start, length, periodLength: daysBetween(periods[i].start, periods[i].end) + 1, valid: length >= 15 && length <= 60 })
  }
  const recent = cycles.filter((c) => c.valid).slice(-6)
  const cycle = recent.length ? Math.round(avg(recent.map((c) => c.length))) : fallbackCycle
  const finished = periods.slice(0, -1).map((p) => daysBetween(p.start, p.end) + 1).filter((n) => n < 15).slice(-6)
  const length = finished.length ? Math.round(avg(finished)) : fallbackLength
  const variation = recent.length >= 2 ? Math.max(...recent.map((c) => c.length)) - Math.min(...recent.map((c) => c.length)) : null
  const regular = recent.length >= 3 ? variation <= 7 : null

  const last = periods[periods.length - 1] || null
  const base = { periods, cycles, cycle, length, luteal, variation, regular, last, hasHistory: recent.length > 0 }
  if (!last) return { ...base, ongoing: false }

  const ongoing = daysBetween(last.end, today) <= 1 && daysBetween(last.start, today) < 10
  const nextStart = addDays(last.start, cycle)
  const late = !ongoing && today > nextStart ? daysBetween(nextStart, today) : 0
  // When late, predictions start from today
  const predStart = late ? today : nextStart
  const ovulation = addDays(nextStart, -luteal)
  const cycleDay = daysBetween(last.start, today) + 1
  return {
    ...base, ongoing, nextStart, predStart, late, cycleDay,
    ovulation, fertileStart: addDays(ovulation, -5), fertileEnd: addDays(ovulation, 1),
    pmsStart: addDays(nextStart, -5), pmsEnd: addDays(nextStart, -1),
    periodDay: ongoing ? cycleDay : null,
  }
}

// Status of any date: period | predicted | fertile | ovulation | pms | null
export function dayMap(stats, monthsAhead = 4) {
  const map = {}
  for (const p of stats.periods) for (let d = p.start; d <= p.end; d = addDays(d, 1)) map[d] = 'period'
  if (!stats.last) return map
  // the ongoing period's expected remaining days
  if (stats.ongoing) {
    const expectedEnd = addDays(stats.last.start, stats.length - 1)
    for (let d = addDays(stats.last.end, 1); d <= expectedEnd; d = addDays(d, 1)) if (!map[d]) map[d] = 'predicted'
  }
  // current cycle's fertile window (if still ahead), then future cycles
  let start = stats.predStart
  const cycleStarts = [stats.nextStart]
  for (let i = 1; i < monthsAhead; i++) cycleStarts.push(addDays(start, stats.cycle * i))
  cycleStarts.forEach((s, i) => {
    const pStart = i === 0 ? stats.predStart : s
    const ov = addDays(s, -stats.luteal)
    for (let d = addDays(ov, -5); d <= addDays(ov, 1); d = addDays(d, 1)) if (!map[d] && d > (stats.last?.end || '')) map[d] = d === ov ? 'ovulation' : 'fertile'
    for (let j = 0; j < stats.length; j++) { const d = addDays(pStart, j); if (!map[d]) map[d] = 'predicted' }
  })
  return map
}

export function phaseOf(stats, date = todayISO()) {
  if (!stats.last) return null
  const m = dayMap(stats)[date]
  if (m === 'period') return 'Period'
  if (stats.late && date === todayISO()) return 'Late'
  if (m === 'predicted') return 'Period expected'
  if (m === 'ovulation') return 'Ovulation'
  if (m === 'fertile') return 'Fertile window'
  if (date >= stats.pmsStart && date <= stats.pmsEnd) return 'PMS'
  if (date < stats.fertileStart) return 'Follicular'
  return 'Luteal'
}

export function pregnancyChance(phase) {
  if (phase === 'Ovulation') return 'High'
  if (phase === 'Fertile window') return 'Medium'
  return 'Low'
}

// Which symptoms show up most, and around which cycle day
export function symptomPatterns(days, stats, top = 5) {
  const counts = {}
  for (const d of days) {
    const p = [...stats.periods].reverse().find((x) => x.start <= d.date)
    const cd = p ? daysBetween(p.start, d.date) + 1 : null
    for (const s of [...(d.symptoms || []), ...(d.moods || [])]) {
      (counts[s] ||= { name: s, n: 0, days: [] }).n++
      if (cd && cd <= 60) counts[s].days.push(cd)
    }
  }
  return Object.values(counts).sort((a, b) => b.n - a.n).slice(0, top).map((s) => {
    const sorted = [...s.days].sort((a, b) => a - b)
    const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : null
    return { ...s, median }
  })
}
