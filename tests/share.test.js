// Shared Gavvy Cam videos: their size, their files in items, and the daily clean-up
import test from 'node:test'
import assert from 'node:assert/strict'
import { MOST_BYTES, MOST_SECONDS, sameEdits, shareBytes, shareRate } from '../src/lib/camshare.js'
import { filesIn } from '../src/lib/deletions.js'

test('the copy always fits, and never gets compressed too much', () => {
  for (let s = 1; s <= MOST_SECONDS; s++) {
    assert.ok(shareBytes(s) < MOST_BYTES * 0.9, `${s} s`)
    assert.ok(shareRate(s) >= 1.5e6 && shareRate(s) <= 4e6, `${s} s`)
  }
  assert.ok(shareRate(30) > shareRate(170))
})

test('a changed look is noticed, another order of the fields is not', () => {
  const a = { preset: 'gold', dev: { light: { exp: 0.5, con: 3 }, curve: [[0, 0], [1, 1]] } }
  assert.ok(sameEdits(a, { dev: { curve: [[0, 0], [1, 1]], light: { con: 3, exp: 0.5 } }, preset: 'gold' }))
  assert.ok(!sameEdits(a, { ...a, preset: 'none' }))
  assert.ok(!sameEdits(a, { ...a, dev: { ...a.dev, curve: [[1, 1], [0, 0]] } }))
})

const cam = (n) => ({ video: `2026/${n}.mp4`, view: `2026/${n}.jpg`, local: 'e7a1', bytes: 5 })

test('photos and videos inside an item', () => {
  assert.deepEqual(filesIn({ ...cam('a-1'), note: 'x.mp4 2026/b.txt' }), ['2026/a-1.mp4', '2026/a-1.jpg'])
  assert.deepEqual(filesIn({ photo: '2026/a.jpg', frame: null }), ['2026/a.jpg'])
  assert.deepEqual([filesIn(undefined), filesIn(null), filesIn({})], [[], [], []])
})

test('the daily job removes old deleted videos with their picture, but none that are still used', async () => {
  process.env.VITE_SUPABASE_URL = 'https://stub.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'x'
  const { purgeTrash } = await import('../api/_lib.js')
  const now = Date.parse('2026-06-01'), ago = (days) => new Date(now - days * 864e5).toISOString()
  const trash = [
    { id: 't1', data: { at: ago(31), row: { kind: 'cam', data: cam('old') } } },
    { id: 't2', data: { at: ago(31), row: { kind: 'cam', data: cam('back') } } }, // put back, or shared again
    { id: 't3', data: { at: ago(3), row: { kind: 'cam', data: cam('new') } } },
    { id: 't4', data: { at: ago(40), row: { kind: 'memory', data: { photo: '2026/p.jpg' } } } },
  ]
  const calls = [], was = globalThis.fetch
  globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
    if (method === 'DELETE') { calls.push(body ? JSON.parse(body).prefixes : decodeURIComponent(url.split('id=')[1])); return new Response(null, { status: 204 }) }
    return Response.json(url.includes('kind=eq.trash') ? trash : [...trash, { id: 'i', data: cam('back') }])
  }
  try { assert.deepEqual(await purgeTrash(now), { purged: 3, photos: 3 }) } finally { globalThis.fetch = was }
  assert.deepEqual(calls, [['2026/old.mp4', '2026/old.jpg', '2026/old.th.jpg', '2026/p.jpg', '2026/p.th.jpg'], 'in.(t1,t2,t4)'])
})
