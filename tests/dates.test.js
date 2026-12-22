import test from 'node:test'
import assert from 'node:assert/strict'
import { fmt, parseISO } from '../src/lib/dates.js'

const FORMATS = [undefined, { month: 'short', day: 'numeric' }, { weekday: 'long', month: 'long', day: 'numeric' }, { weekday: 'short' }]
const DATES = ['2025-07-09', '2024-02-29', '2026-03-29', '2026-10-25', '2026-12-31', '2027-01-01', '1998-01-05', '2026-02-31', '2026-12-22T23:30:00.000Z']

test('dates read the same as toLocaleDateString, in any time zone', () => {
  const was = process.env.TZ
  for (const tz of ['Asia/Manila', 'Europe/Madrid', 'America/Los_Angeles', 'Pacific/Kiritimati']) { // also after a flight: the formats made before it are used
    process.env.TZ = tz
    for (const d of DATES) for (const f of FORMATS) assert.equal(fmt(d, f), parseISO(d).toLocaleDateString(undefined, f || { month: 'short', day: 'numeric', year: 'numeric' }), `${tz} ${d}`)
  }
  if (was === undefined) delete process.env.TZ; else process.env.TZ = was
})

test('no date and a broken date', () => {
  assert.equal(fmt(''), '')
  assert.equal(fmt(undefined), '')
  assert.equal(fmt('soon'), 'Invalid Date')
})
