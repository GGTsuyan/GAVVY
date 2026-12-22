import test from 'node:test'
import assert from 'node:assert/strict'
import { DELETES_KEY, DELETE_DELAY, FIRST_RETRY, MAX_RETRY, createDeletions } from '../src/lib/deletions.js'

// A phone's storage, a server, and a clock that's moved by hand. open() is a (re)launch
function setup() {
  const w = { saved: new Map(), used: new Set(), tried: [], gone: [], asked: 0, t: 1e6, timer: null, full: false, broken: false, down: false, bad: new Set(), onRemove: null }
  const storage = {
    getItem: (k) => { if (w.broken) throw new Error('no storage'); return w.saved.get(k) ?? null },
    setItem: (k, v) => { if (w.full || w.broken) throw new Error('full'); w.saved.set(k, v) },
    removeItem: (k) => { if (w.broken) throw new Error('no storage'); w.saved.delete(k) },
  }
  w.open = () => {
    w.timer = null
    w.d = createDeletions({
      storage,
      remove: async (path) => {
        w.tried.push(path)
        await w.onRemove?.(path)
        if (w.down || w.bad.has(path)) throw new Error('Load failed')
        w.gone.push(path)
      },
      now: () => w.t,
      setTimer: (fn, ms) => { w.timer = { fn, ms }; return w.timer },
      clearTimer: (t) => { if (w.timer === t) w.timer = null },
    })
    w.stop = w.d.onDue(() => { w.asked++ })
  }
  w.run = () => w.d.run((p) => w.used.has(p))
  w.fire = () => { const { fn, ms } = w.timer; w.t += ms; w.timer = null; fn() }
  w.list = () => JSON.parse(w.saved.get(DELETES_KEY) || '[]').map((x) => x.path)
  w.open()
  return w
}

test('saved at once, deleted after 12s, then forgotten', async () => {
  const w = setup()
  w.d.add('a')
  assert.deepEqual(w.list(), ['a'])
  assert.equal(w.timer.ms, DELETE_DELAY)
  w.t += DELETE_DELAY - 1
  await w.run()
  assert.deepEqual(w.tried, []) // a refresh within the 12s doesn't delete it
  w.fire()
  assert.equal(w.asked, 1)
  assert.deepEqual(w.tried, []) // only asks: nothing goes before the items are fresh
  await w.run()
  assert.deepEqual(w.gone, ['a'])
  assert.deepEqual(w.list(), [])
  assert.equal(w.timer, null)
})

test('survives closing the app, and waits for fresh items at the next launch', async () => {
  const w = setup()
  w.d.add('a')
  w.t += 5000
  w.open()
  assert.ok(w.timer.ms > 0)
  w.t += DELETE_DELAY
  assert.deepEqual(w.tried, [])
  await w.run()
  assert.deepEqual(w.gone, ['a'])
  w.open()
  assert.equal(w.timer, null)
})

test('reopened within the 12s: deleted once those are over', async () => {
  const w = setup()
  w.d.add('a')
  w.t += 1000
  w.open()
  await w.run()
  assert.deepEqual(w.tried, [])
  w.fire()
  await w.run()
  assert.deepEqual(w.gone, ['a'])
})

test('Undo removes the saved entry too', async () => {
  const w = setup()
  w.d.add('a'); w.d.add('b')
  w.d.cancel('a'); w.d.cancel('never added')
  assert.deepEqual(w.list(), ['b'])
  w.open()
  w.t += DELETE_DELAY
  await w.run()
  assert.deepEqual(w.gone, ['b'])
})

test('a photo still used is never deleted, and its entry is dropped', async () => {
  const w = setup()
  w.d.add('a'); w.d.add('b')
  w.used.add('a')
  w.open()
  w.t += DELETE_DELAY
  await w.run()
  assert.deepEqual(w.tried, ['b'])
  assert.deepEqual(w.list(), [])
  w.used.clear()
  await w.run()
  assert.deepEqual(w.tried, ['b'])
})

test('Undo or a new use while another photo is being deleted still counts', async () => {
  const w = setup()
  for (const p of ['a', 'b', 'c']) w.d.add(p)
  w.t += DELETE_DELAY
  w.onRemove = () => { w.d.cancel('b'); w.used.add('c') }
  await w.run()
  assert.deepEqual(w.tried, ['a'])
  assert.deepEqual(w.list(), [])
})

test('if the check itself fails, the photo is kept', async () => {
  const w = setup()
  w.d.add('a')
  w.t += DELETE_DELAY
  await w.d.run(() => { throw new Error('no items') })
  assert.deepEqual(w.tried, [])
  assert.deepEqual(w.list(), ['a'])
})

test('a failed delete is kept, also after closing, and done later', async () => {
  const w = setup()
  w.d.add('a')
  w.down = true
  w.fire()
  await w.run()
  assert.deepEqual(w.list(), ['a'])
  w.open()
  await w.run()
  assert.deepEqual(w.list(), ['a'])
  w.down = false
  await w.run()
  assert.deepEqual(w.gone, ['a'])
  assert.deepEqual(w.list(), [])
})

test('asks less and less often, whether the delete fails or no items come', async () => {
  for (const answers of [true, false]) {
    const w = setup()
    w.d.add('a')
    w.down = true
    const waits = []
    for (let i = 0; i < 9; i++) { w.fire(); if (answers) await w.run(); waits.push(w.timer.ms) }
    assert.ok(waits[0] >= FIRST_RETRY)
    waits.forEach((ms, i) => assert.ok(!i || ms >= waits[i - 1]))
    assert.equal(waits.at(-1), MAX_RETRY)
    w.d.add('b') // a new one still gets its normal 12s
    assert.ok(w.timer.ms <= DELETE_DELAY)
  }
})

test('one that keeps failing does not hold up the others', async () => {
  const w = setup()
  for (const p of ['bad', 'b', 'c']) w.d.add(p)
  w.bad.add('bad')
  w.t += DELETE_DELAY
  await w.run()
  await w.run()
  assert.deepEqual(w.gone, ['b', 'c'])
  assert.deepEqual(w.list(), ['bad'])
})

test('Undo while a delete is failing does not bring the entry back', async () => {
  const w = setup()
  w.d.add('a')
  w.t += DELETE_DELAY
  w.down = true
  w.onRemove = () => w.d.cancel('a')
  await w.run()
  assert.deepEqual(w.list(), [])
  assert.equal(w.timer, null)
})

test('two runs at once delete once', async () => {
  const w = setup()
  w.d.add('a')
  w.t += DELETE_DELAY
  await Promise.all([w.run(), w.run()])
  assert.deepEqual(w.tried, ['a'])
})

test('storage full or unusable: works while the app is open', async () => {
  for (const how of ['full', 'broken']) {
    const w = setup()
    w[how] = true
    w.open()
    w.d.add('a'); w.d.add('b')
    w.d.cancel('b')
    w.fire()
    await w.run()
    assert.deepEqual(w.gone, ['a'])
    assert.equal(w.timer, null)
  }
})

test('storage full: earlier entries stay saved, an undone one does not', () => {
  const w = setup()
  w.d.add('a')
  w.full = true
  w.d.add('b')
  assert.deepEqual(w.list(), ['a'])
  w.d.cancel('a')
  assert.deepEqual(w.list(), [])
})

test('damaged saved list, or a clock that was moved back', async () => {
  const w = setup()
  for (const bad of ['{', '{}', 'null', '[null]', '[{"at":1}]', '[{"path":5,"at":1}]']) {
    w.saved.set(DELETES_KEY, bad)
    w.open()
    assert.equal(w.timer, null)
  }
  w.saved.set(DELETES_KEY, JSON.stringify([{ path: 'a', at: w.t + 1e12 }]))
  w.open()
  w.t += DELETE_DELAY
  await w.run()
  assert.deepEqual(w.gone, ['a'])
})

test('nothing is asked when signed out', () => {
  const w = setup()
  w.d.add('a')
  w.stop()
  assert.equal(w.timer, null)
  w.d.add('b')
  assert.equal(w.timer, null)
  assert.deepEqual(w.list(), ['a', 'b'])
})
