import test from 'node:test'
import assert from 'node:assert/strict'
import { CACHE_KEY, FULL_CLOUD, FULL_LOCAL, OUTBOX_KEY, SYNC_KEY, URLS_KEY, createPersist, replay } from '../src/lib/persist.js'

// Like localStorage: a full setItem throws and leaves the old value alone
function fakeStorage(limit, start = {}) {
  const m = new Map(Object.entries(start))
  const used = () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0)
  return {
    m, used, limit,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem(k, v) {
      if (used() - (m.has(k) ? k.length + m.get(k).length : 0) + k.length + v.length > this.limit) throw new DOMException('full', 'QuotaExceededError')
      m.set(k, v)
    },
    removeItem: (k) => { m.delete(k) },
  }
}
const row = (id, text = '') => ({ id, kind: 'list', data: { text } })
const ins = (id, text) => ({ op: 'insert', row: row(id, text) })
const json = JSON.stringify
const OTHER = { 'sb-x-auth-token': 'refresh_token', 'gavvy-me': '1' }
const keptOther = (s) => { for (const [k, v] of Object.entries(OTHER)) assert.equal(s.getItem(k), v) }
const warner = () => { const seen = []; return [seen, (m) => seen.push(m)] }

test('saves normally without touching anything else', () => {
  const s = fakeStorage(5000, { ...OTHER, [URLS_KEY]: '{}' })
  const [seen, warn] = warner()
  const p = createPersist(s, true)
  assert.ok(p.saveItems([row('a')], warn))
  assert.ok(p.saveOutbox([ins('a')], warn))
  p.saveSynced('now')
  assert.deepEqual(p.readItems(), [row('a')])
  assert.deepEqual(p.readOutbox(), [ins('a')])
  assert.equal(p.readSynced(), 'now')
  assert.equal(s.getItem(URLS_KEY), '{}')
  assert.deepEqual(seen, [])
  keptOther(s)
})

test('photo links make room first, in both modes', () => {
  for (const cloud of [false, true]) {
    const s = fakeStorage(1000, { ...OTHER, [SYNC_KEY]: 'now', [URLS_KEY]: 'x'.repeat(800) })
    const [seen, warn] = warner()
    assert.ok(createPersist(s, cloud).saveItems([row('a', 'y'.repeat(300))], warn))
    assert.equal(s.getItem(URLS_KEY), null)
    assert.equal(s.getItem(SYNC_KEY), 'now')
    assert.deepEqual(seen, [])
    keptOther(s)
  }
})

test('outbox keeps the item cache when dropping photo links is enough', () => {
  const s = fakeStorage(1000, { [CACHE_KEY]: json([row('a')]), [SYNC_KEY]: 'now', [URLS_KEY]: 'x'.repeat(800) })
  assert.ok(createPersist(s, true).saveOutbox([ins('b', 'y'.repeat(300))]))
  assert.equal(s.getItem(CACHE_KEY), json([row('a')]))
  assert.equal(s.getItem(SYNC_KEY), 'now')
})

test('local mode: a failed save keeps the old items and warns once until it recovers', () => {
  const s = fakeStorage(300, { ...OTHER, [CACHE_KEY]: json([row('a')]) })
  const [seen, warn] = warner()
  const p = createPersist(s, false)
  const big = [row('a'), row('b', 'y'.repeat(400))]
  assert.equal(p.saveItems(big, warn), false)
  assert.equal(p.saveItems(big, warn), false)
  assert.deepEqual(p.readItems(), [row('a')])
  assert.deepEqual(seen, [FULL_LOCAL])
  s.limit = 2000
  assert.ok(p.saveItems(big, warn))
  assert.deepEqual(p.readItems(), big)
  s.limit = 100
  p.saveItems([...big, row('c')], warn)
  assert.equal(seen.length, 2)
  keptOther(s)
})

test('cloud: outbox outranks the item cache, and the sync marker goes with it', () => {
  const s = fakeStorage(900, { ...OTHER, [CACHE_KEY]: json([row('a', 'x'.repeat(600))]), [SYNC_KEY]: 'now' })
  const [seen, warn] = warner()
  const p = createPersist(s, true)
  assert.ok(p.saveOutbox([ins('b', 'y'.repeat(300))], warn))
  assert.equal(s.getItem(CACHE_KEY), null)
  assert.equal(p.readSynced(), null)
  assert.ok(p.cacheLost())
  p.saveSynced('later')
  assert.equal(p.readSynced(), null)
  assert.deepEqual(seen, [])
  // sent: the items fit again and normal syncing resumes
  assert.ok(p.saveOutbox([], warn))
  assert.ok(p.saveItems([row('a')], warn))
  p.saveSynced('later')
  assert.equal(p.readSynced(), 'later')
  keptOther(s)
})

test('cloud: a failed cache write is quiet but forces a full fetch', () => {
  const s = fakeStorage(300, { ...OTHER, [CACHE_KEY]: json([row('a')]), [SYNC_KEY]: 'now' })
  const [seen, warn] = warner()
  const p = createPersist(s, true)
  assert.equal(p.saveItems([row('a', 'x'.repeat(400))], warn), false)
  p.saveSynced('later')
  assert.equal(p.readSynced(), null)
  assert.deepEqual(seen, [])
  keptOther(s)
})

test('cloud: outbox that cannot fit keeps the older one and the cache, and warns once', () => {
  const s = fakeStorage(400, { ...OTHER, [CACHE_KEY]: json([row('a')]), [OUTBOX_KEY]: json([ins('b')]) })
  const [seen, warn] = warner()
  const p = createPersist(s, true)
  const ops = [ins('b'), ins('c', 'y'.repeat(500))]
  assert.equal(p.saveOutbox(ops, warn), false)
  assert.equal(p.saveOutbox(ops, warn), false)
  assert.deepEqual(p.readOutbox(), [ins('b')])
  assert.deepEqual(p.readItems(), [row('a')])
  assert.deepEqual(seen, [FULL_CLOUD])
  // b was sent, c still doesn't fit: b must not be sent again next launch
  assert.equal(p.saveOutbox([ops[1]], warn), false)
  assert.deepEqual(p.readOutbox(), [])
  s.limit = 2000
  assert.ok(p.saveOutbox([ops[1]], warn))
  assert.deepEqual(p.readOutbox(), [ops[1]])
  assert.equal(seen.length, 1)
  keptOther(s)
})

test('an emptied outbox never stays on disk', () => {
  const s = fakeStorage(1000, { [OUTBOX_KEY]: json([ins('b')]), [CACHE_KEY]: '[]', [URLS_KEY]: '{}' })
  s.setItem = () => { throw new Error('full') }
  const [seen, warn] = warner()
  const p = createPersist(s, true)
  assert.ok(p.saveOutbox([], warn))
  assert.equal(s.getItem(OUTBOX_KEY), null)
  assert.equal(s.getItem(CACHE_KEY), '[]')
  assert.equal(s.getItem(URLS_KEY), '{}')
  assert.deepEqual(seen, [])
})

test('never throws, even when storage is blocked or holds junk', () => {
  const no = () => { throw new Error('blocked') }
  const p = createPersist({ getItem: no, setItem: no, removeItem: no }, true)
  assert.equal(p.saveItems([]), false)
  assert.equal(p.saveOutbox([]), false)
  assert.equal(p.saveOutbox([ins('a')]), false)
  p.saveSynced('now')
  assert.equal(p.readSynced(), null)
  assert.deepEqual(p.readItems(), [])
  assert.deepEqual(createPersist(fakeStorage(99, { [OUTBOX_KEY]: '{oops' }), true).readOutbox(), [])
})

test('replay puts unsent changes back on screen', () => {
  const ops = [ins('new', 'hi'), { op: 'patch', id: 'a', base: {}, patch: { done: true } }, { op: 'delete', id: 'b' }]
  const want = [row('new', 'hi'), { ...row('a', 'x'), data: { text: 'x', done: true } }]
  const once = replay([row('a', 'x'), row('b')], ops)
  assert.deepEqual(once, want)
  assert.deepEqual(replay(once, ops), want) // items that already have them don't change
  assert.deepEqual(replay([], ops), [row('new', 'hi')]) // the item cache was dropped
})

// ---------- items saved a moment later (cloud mode) ----------
const spy = (s) => { const writes = [], set = s.setItem.bind(s); s.setItem = (k, v) => { set(k, v); writes.push(k) }; return writes }

test('changes close together are written once, with the last one in it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const s = fakeStorage(5000), writes = spy(s), p = createPersist(s, true)
  p.saveItemsSoon([row('a')]); t.mock.timers.tick(200)
  p.saveItemsSoon([row('b'), row('a')])
  assert.deepEqual(writes, [])
  t.mock.timers.tick(100) // counted from the first change, so a busy moment can't put it off forever
  assert.deepEqual(writes, [CACHE_KEY])
  assert.deepEqual(p.readItems(), [row('b'), row('a')])
  t.mock.timers.tick(5000); p.flushItems()
  assert.deepEqual(writes, [CACHE_KEY])
})

test('local mode has no other copy: saved at once', () => {
  const s = fakeStorage(5000), p = createPersist(s, false)
  assert.ok(p.saveItemsSoon([row('a')]))
  assert.deepEqual(p.readItems(), [row('a')])
})

test('closed before the items were written: the change comes back from the outbox', () => {
  const s = fakeStorage(5000, { [CACHE_KEY]: json([row('a')]) }), p = createPersist(s, true)
  p.saveItemsSoon([row('b'), row('a')])
  p.saveOutbox([ins('b')])
  const next = createPersist(s, true)
  assert.deepEqual(replay(next.readItems(), next.readOutbox()), [row('b'), row('a')])
  p.flushItems()
})

test('the sync marker never gets ahead of the items', () => {
  const s = fakeStorage(5000), writes = spy(s), p = createPersist(s, true)
  p.saveItemsSoon([row('a')])
  p.saveSynced('now')
  assert.deepEqual(writes, [CACHE_KEY, SYNC_KEY])
  const full = fakeStorage(60, { [SYNC_KEY]: 'before' }), q = createPersist(full, true)
  q.saveItemsSoon([row('a', 'x'.repeat(200))])
  q.saveSynced('now')
  assert.equal(full.getItem(SYNC_KEY), null)
  assert.ok(q.cacheLost())
})

test('an outbox that doesn’t fit: the items are written right away, not later', () => {
  const s = fakeStorage(330, { [CACHE_KEY]: json([row('a')]), [OUTBOX_KEY]: '[]' }), p = createPersist(s, true), [seen, warn] = warner()
  p.saveItemsSoon([row('b', 'y'.repeat(180)), row('a')], warn)
  assert.ok(!p.saveOutbox([ins('b', 'y'.repeat(180)), ins('c', 'z'.repeat(120))], warn))
  assert.deepEqual(p.readItems().map((x) => x.id), ['b', 'a'])
  assert.deepEqual(seen, [FULL_CLOUD])
})
