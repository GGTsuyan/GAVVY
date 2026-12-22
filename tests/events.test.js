import test from 'node:test'
import assert from 'node:assert/strict'
import { occurrence, occursOn, upcoming } from '../src/lib/events.js'
import { addDays, monthsAndDays } from '../src/lib/dates.js'

const ev = (date, repeat) => ({ date, repeat })
// Every day in a range that the calendar marks
const marked = (e, from, to) => {
  const out = []
  for (let d = from; d <= to; d = addDays(d, 1)) if (occursOn(e, d)) out.push(d)
  return out
}
// upcoming() as seen on a given day
const on = (t, iso, settings, events = []) => {
  const [y, m, d] = iso.split('-').map(Number)
  t.mock.timers.enable({ apis: ['Date'], now: new Date(y, m - 1, d, 9) })
  try { return upcoming(settings, events, 20) } finally { t.mock.timers.reset() }
}

test('monthly on the 31st falls on the last day of shorter months, then goes back', () => {
  const e = ev('2026-01-31', 'monthly')
  assert.deepEqual(marked(e, '2026-01-01', '2027-01-31'), [
    '2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30', '2026-07-31',
    '2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31'
  ])
  assert.equal(occurrence(e, '2026-04-01'), '2026-04-30')
  assert.equal(occurrence(e, '2026-03-01'), '2026-03-31')
  assert.equal(occurrence(e, '2028-02-01'), '2028-02-29')
})

test('yearly on Feb 29 falls on Feb 28 in ordinary years', () => {
  const e = ev('2024-02-29', 'yearly')
  assert.deepEqual(marked(e, '2024-01-01', '2028-12-31'), ['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29'])
  assert.equal(occurrence(e, '2025-03-01'), '2026-02-28')
  assert.equal(occurrence(e, '2028-02-28'), '2028-02-29')
})

test('repeats never come before the first date', () => {
  for (const repeat of ['monthly', 'yearly']) {
    assert.equal(occurrence(ev('2027-03-15', repeat), '2026-12-22'), '2027-03-15')
    assert.equal(occurrence(ev('2028-02-29', repeat), '2026-12-22'), '2028-02-29')
    assert.equal(occursOn(ev('2027-03-15', repeat), '2027-01-15'), false)
  }
})

test('month and year ends', () => {
  assert.equal(occurrence(ev('2026-01-30', 'monthly'), '2026-12-31'), '2027-01-30')
  assert.equal(occurrence(ev('2026-01-31', 'monthly'), '2026-12-31'), '2026-12-31')
  assert.equal(occurrence(ev('2025-12-31', 'yearly'), '2026-12-31'), '2026-12-31')
  assert.equal(occurrence(ev('2026-01-01', 'yearly'), '2026-12-31'), '2027-01-01')
})

// The rule written out on its own, to check the app against
const falls = ({ date, repeat }, d) => {
  if (d <= date || !['monthly', 'yearly'].includes(repeat)) return d === date
  if (repeat === 'yearly' && d.slice(5, 7) !== date.slice(5, 7)) return false
  const monthEnd = addDays(d, 1).slice(8) === '01'
  return d.slice(8) === date.slice(8) || (monthEnd && d.slice(8) < date.slice(8))
}

test('the calendar and the countdown agree on every day', () => {
  const starts = ['2026-01-28', '2026-01-29', '2026-01-30', '2026-01-31', '2024-02-29', '2025-02-28', '2025-12-31', '2026-01-01', '2027-03-15', '2027-08-31', '2028-02-29']
  for (const date of starts) for (const repeat of ['monthly', 'yearly', 'none', undefined]) {
    const e = ev(date, repeat)
    assert.equal(occursOn(e, date), true, `${date} ${repeat} counts itself`)
    // Walk back from the end, remembering the next day it falls on
    let next = null
    for (let d = '2031-12-31'; d >= '2025-06-01'; d = addDays(d, -1)) {
      const at = `${date} ${repeat} on ${d}`
      if (falls(e, d)) next = d
      assert.equal(occursOn(e, d), falls(e, d), at)
      assert.equal(occursOn(e, d), occurrence(e, d) === d, at)
      if (next && d <= '2030-12-31') assert.equal(occurrence(e, d), next, at)
    }
  }
})

test('missing or bad dates do not throw', () => {
  for (const repeat of ['monthly', 'yearly', 'none']) {
    for (const date of [undefined, '', 'soon']) assert.equal(occursOn(ev(date, repeat), '2026-04-30'), false)
    assert.doesNotThrow(() => occurrence(ev('soon', repeat), '2026-04-30'))
  }
  assert.equal(occurrence(ev(undefined, 'none')), undefined)
})

test('whole months count a shorter month as complete', () => {
  assert.deepEqual(monthsAndDays('2026-01-31', '2026-02-27'), { months: 0, days: 27 })
  assert.deepEqual(monthsAndDays('2026-01-31', '2026-02-28'), { months: 1, days: 0 })
  assert.deepEqual(monthsAndDays('2026-01-31', '2026-03-01'), { months: 1, days: 1 })
  assert.deepEqual(monthsAndDays('2026-01-31', '2026-03-31'), { months: 2, days: 0 })
  assert.deepEqual(monthsAndDays('2024-02-29', '2025-02-28'), { months: 12, days: 0 })
  assert.deepEqual(monthsAndDays('2025-07-09', '2026-12-22'), { months: 17, days: 13 })
})

test('monthsary and anniversary say the right number', (t) => {
  const seen = (iso, startDate) => on(t, iso, { startDate }).map((e) => `${e.title} ${e.date} ${e.days}`)
  assert.deepEqual(seen('2026-04-29', '2025-08-31'), ['8 months together 2026-04-30 1', '1st anniversary 2026-08-31 124'])
  assert.deepEqual(seen('2026-05-01', '2025-08-31'), ['9 months together 2026-05-31 30', '1st anniversary 2026-08-31 122'])
  assert.deepEqual(seen('2025-02-27', '2024-02-29'), ['1st anniversary 2025-02-28 1'])
  assert.deepEqual(seen('2026-12-22', '2025-07-09'), ['18 months together 2027-01-09 18', '2nd anniversary 2027-07-09 199'])
  assert.deepEqual(seen('2026-12-22', '2027-03-15'), [])
})

test('countdown list uses the same days', (t) => {
  const item = { id: 'a', data: { title: 'Rent', ...ev('2026-01-31', 'monthly') } }
  const [e] = on(t, '2026-04-30', {}, [item])
  assert.equal(e.date, '2026-04-30')
  assert.equal(e.days, 0)
})
