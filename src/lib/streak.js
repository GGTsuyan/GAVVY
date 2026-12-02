import { addDays, todayISO } from './dates.js'

// Days in a row on which both of you did something. dateOf(item) gives its YYYY-MM-DD day.
export function pairStreak(items, dateOf, today = todayISO()) {
  const both = {}
  for (const a of items) { const d = dateOf(a); if (d) (both[d] ||= new Set()).add(a.created_by) }
  const done = (d) => both[d]?.size >= 2
  let d = done(today) ? today : addDays(today, -1)
  let n = 0
  while (done(d)) { n++; d = addDays(d, -1) }
  let best = 0, run = 0
  for (const day of Object.keys(both).sort()) {
    run = done(day) && done(addDays(day, -1)) ? run + 1 : done(day) ? 1 : 0
    best = Math.max(best, run)
  }
  const mine = (slot) => !!both[today]?.has(slot)
  return { current: n, best, todayDone: done(today), mine }
}

// Days in a row on which both of you answered the daily question
export const answerStreak = (answers, today) => pairStreak(answers, (a) => a.data.date, today)

// Days in a row on which both of you sent a photo (Locket or photo of the day)
const localDay = (iso) => new Date(iso).toLocaleDateString('en-CA')
export const photoStreak = (photos, today) => pairStreak(photos, (p) => localDay(p.created_at), today)
