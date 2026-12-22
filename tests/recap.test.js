import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { addMonths, bestPhotos, dayOf, isMonth, monthRange, monthToShow, recapOf, recapText, yearNow, yearRange } from '../src/lib/recap.js'

let n = 0
const it = (kind, day, data = {}, by = '1') => ({ id: `${++n}`, kind, data, created_by: by, created_at: new Date(`${day}T12:00:00`).toISOString(), updated_at: new Date(`${day}T12:00:00`).toISOString() })
const nov = monthRange('2026-11')

test('months: lengths, leap years, over the new year', () => {
  assert.deepEqual(monthRange('2026-02'), { from: '2026-02-01', to: '2026-02-28' })
  assert.deepEqual(monthRange('2028-02'), { from: '2028-02-01', to: '2028-02-29' })
  assert.deepEqual(monthRange('2026-12'), { from: '2026-12-01', to: '2026-12-31' })
  assert.equal(addMonths('2026-01', -1), '2025-12')
  assert.equal(addMonths('2026-12', 1), '2027-01')
  assert.deepEqual(['2026-11', '2026-13', '2026-1', null, 'x'].map(isMonth), [true, false, false, false, false])
})

test('years: also when it started on 29 February', () => {
  assert.deepEqual(yearRange('2025-07-09', 1), { from: '2025-07-09', to: '2026-07-08' })
  assert.deepEqual(yearRange('2024-02-29', 1), { from: '2024-02-29', to: '2025-02-27' })
  assert.deepEqual(yearRange('2024-02-29', 2), { from: '2025-02-28', to: '2026-02-27' })
  assert.deepEqual(yearRange('2024-02-29', 5), { from: '2028-02-29', to: '2029-02-27' })
  assert.deepEqual(['2025-07-08', '2025-07-09', '2026-07-08', '2026-07-09', '2027-07-09'].map((d) => yearNow('2025-07-09', d)), [0, 1, 1, 2, 3])
  assert.deepEqual(['2025-02-27', '2025-02-28', '2028-02-28', '2028-02-29'].map((d) => yearNow('2024-02-29', d)), [1, 2, 4, 5])
  assert.equal(yearNow('', '2026-01-01'), 0)
})

test('the first week shows last month, but not from before you two', () => {
  assert.equal(monthToShow('2027-01-01', '2025-07-09'), '2026-12')
  assert.equal(monthToShow('2027-01-07', '2025-07-09'), '2026-12')
  assert.equal(monthToShow('2027-01-08', '2025-07-09'), null)
  assert.equal(monthToShow('2025-08-02', '2025-07-09'), '2025-07')
  assert.equal(monthToShow('2025-07-02', '2025-07-01'), null)
})

test('what counts, and only from that month', () => {
  const r = recapOf([
    it('memory', '2026-12-05', { title: 'late', date: '2026-11-30', photo: 'a', location: 'Beach ' }), it('memory', '2026-11-05', { title: 'old', date: '2026-10-31', photo: 'b' }),
    it('memory', '2026-11-05', { title: 'x', date: '2026-11-01', location: 'Beach' }),
    it('snap', '2026-11-03', { photo: 'c' }), it('cam', '2026-12-01', { photo: 'd', view: 'dv', date: new Date(2026, 10, 9).getTime() }), it('cam', '2026-11-09', { video: 'v', view: 'w' }),
    it('mood', '2026-11-03', { k: 'Calm' }), it('mood', '2026-11-04', { k: 'Calm' }), it('mood', '2026-11-04', { k: 'Loved' }),
    it('list', '2026-11-04', { list: 'dates', done: true, text: 'picnic' }), it('list', '2026-11-04', { list: 'dates', done: false }), it('list', '2026-11-04', { list: 'movies', done: true }),
    it('letter', '2026-11-04', {}, '2'),
  ], nov)
  assert.equal(r.memories, 2); assert.equal(r.taken, 2); assert.equal(r.first.data.title, 'x')
  assert.deepEqual(r.places, [['Beach', 2]]); assert.deepEqual(r.mood, ['Calm', 2]); assert.equal(r.dates.length, 1); assert.deepEqual(r.letters, { 1: 0, 2: 1 })
  assert.deepEqual(r.photos.map((p) => p.photo), ['c', 'dv', 'a'])
  assert.equal(recapText(r), '2 memories, 2 photos and 1 date idea done')
})

test('nothing from the cycle tracker or wellness', () => {
  const secret = [it('cycle-day', '2026-11-03', { date: '2026-11-03', flow: 'heavy', moods: ['Sad'], note: 'SECRET' }), it('wellness', '2026-11-03', { date: '2026-11-03', note: 'SECRET' }), it('push-sub', '2026-11-03', { k: 'SECRET' })]
  const r = recapOf(secret, nov)
  assert.equal(r.any, false)
  assert.ok(!JSON.stringify(r).includes('SECRET'))
})

test('an answer from each, only to a question you both answered', () => {
  const a = (day, by, text) => it('answer', day, { date: day, q: `q${day}`, text }, by)
  assert.equal(recapOf([a('2026-11-02', '1', 'only me')], nov).answer, null)
  const r = recapOf([a('2026-11-02', '1', 'only me and very long indeed'), a('2026-11-03', '1', 'hi'), a('2026-11-03', '2', 'hey'), a('2026-11-04', '1', 'longer'), a('2026-11-04', '2', 'longer too'), a('2026-11-05', '1', 'x'.repeat(900)), a('2026-11-05', '2', 'y')], nov)
  assert.deepEqual(r.answer, { q: 'q2026-11-04', 1: 'longer', 2: 'longer too' })
  assert.equal(r.answers, 4)
})

test('best photos: liked ones, different days, in order', () => {
  const same = Array.from({ length: 12 }, (_, i) => it('snap', '2026-11-20', { photo: `s${i}` }))
  const liked = it('cam', '2026-11-20', { photo: 'L', react: { 2: '❤️' }, replies: [{ by: '2', at: 'x', text: 'y' }] })
  const got = bestPhotos([...same, liked, it('snap', '2026-11-02', { photo: 'other' })])
  assert.equal(got.length, 9)
  assert.equal(got[0].photo, 'other')
  assert.ok(got.some((p) => p.photo === 'L'))
})

test('the day is the one where you are, not the one in London', () => {
  const code = "const { dayOf } = await import('./src/lib/recap.js'); console.log(dayOf({ kind: 'mood', data: {}, created_at: '2026-10-31T17:00:00.000Z' }))"
  const day = (TZ) => execFileSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, TZ }, encoding: 'utf8' }).trim()
  assert.equal(day('Asia/Manila'), '2026-11-01')
  assert.equal(day('Europe/Madrid'), '2026-10-31')
  assert.equal(dayOf({ kind: 'mood', data: {}, created_at: 'broken' }), '')
})
