import { addDays, todayISO } from './dates.js'

// Days in a row on which both of you answered the daily question
export function answerStreak(answers, today = todayISO()) {
  const both = {}
  for (const a of answers) (both[a.data.date] ||= new Set()).add(a.created_by)
  const done = (d) => both[d]?.size >= 2
  let d = done(today) ? today : addDays(today, -1)
  let n = 0
  while (done(d)) { n++; d = addDays(d, -1) }
  let best = 0, run = 0
  for (const day of Object.keys(both).sort()) {
    run = done(day) && done(addDays(day, -1)) ? run + 1 : done(day) ? 1 : 0
    best = Math.max(best, run)
  }
  return { current: n, best, todayDone: done(today) }
}
