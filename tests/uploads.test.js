import test from 'node:test'
import assert from 'node:assert/strict'
import { StorageApiError, StorageUnknownError } from '@supabase/storage-js'
import { FIRST_RETRY, MAX_RETRY, REFUSED_RETRY, createUploads, isRefusal, isStored, refusedMessage } from '../src/lib/uploads.js'

const api = (status, body = `${status}`, message = 'no', code) => new StorageApiError(message, status, body, 'storage', code)
const offline = () => new StorageUnknownError('Load failed', new TypeError('Load failed'))
const RLS = 'new row violates row-level security policy'
const thumbOf = (p) => p.replace('.jpg', '.th.jpg')
const settle = () => new Promise((r) => setImmediate(r))

// A phone with photos waiting, a server, and a clock that's moved by hand
function setup(...paths) {
  const add = (p) => rows.set(p, { path: p, blob: `full ${p}`, thumb: `small ${p}` })
  const rows = new Map()
  paths.forEach(add)
  const w = { rows, add, bad: new Map(), tried: [], sent: [], seen: [], t: 0, timer: null, onPut: null }
  w.q = createUploads({
    list: async () => { if (w.listFails) throw new Error('db'); return [...rows.values()] },
    put: async (path) => {
      w.tried.push(path)
      await w.onPut?.(path)
      const e = w.down || w.bad.get(path)
      if (e) throw e
      w.sent.push(path)
    },
    remove: async (path) => { if (w.removeFails === path) throw new Error('db'); rows.delete(path) },
    thumbOf,
    now: () => w.t,
    setTimer: (fn, ms) => { w.timer = { fn, ms }; return w.timer },
    clearTimer: (t) => { if (w.timer === t) w.timer = null },
  })
  w.fire = () => { const { fn, ms } = w.timer; w.timer = null; w.t += ms; w.tried = []; return fn() }
  w.left = () => [...rows.keys()]
  w.listen = () => w.q.onRefused((m) => w.seen.push(m))
  return w
}

test('sends previews first, then the photos, and empties the list', async () => {
  const w = setup('a.jpg', 'b.jpg')
  await w.q.run()
  assert.deepEqual(w.sent, ['a.th.jpg', 'a.jpg', 'b.th.jpg', 'b.jpg'])
  assert.deepEqual(w.left(), [])
  assert.equal(w.timer, null)
})

test('tells refusals from signal, server and sign-in trouble', () => {
  for (const e of [api(400), api(403), api(413), api(415), api(422), api(400, '403', RLS), api(400, '413'), api(400, 'InvalidKey')]) assert.ok(isRefusal(e), `${e.status}/${e.statusCode}`)
  for (const e of [offline(), new TypeError('Failed to fetch'), undefined, api(500), api(503), api(408), api(429), api(401), api(400, '401'), api(400, '429'), api(400, '500'), api(500, '400'),
    api(400, '403', 'jwt expired'), api(400, '403', '"exp" claim timestamp check failed'), api(400, '403', 'bad', 'InvalidJWT')]) assert.ok(!isRefusal(e), `${e?.status}/${e?.statusCode} ${e?.message}`)
})

test('only a photo that is really there counts as sent', () => {
  for (const e of [api(409), api(400, '409', 'The resource already exists'), api(400, '400', 'x', 'ResourceAlreadyExists')]) assert.ok(isStored(e))
  for (const e of [api(404, '404', 'The related resource does not exist'), api(400, '403', RLS), offline()]) assert.ok(!isStored(e))
})

test('no signal, server trouble or an expired sign-in stops the pass and backs off', async () => {
  for (const e of [offline(), api(500), api(408), api(429), api(401)]) {
    const w = setup('a.jpg', 'b.jpg')
    w.listen()
    w.down = e
    await w.q.run()
    assert.deepEqual(w.tried, ['a.th.jpg'])
    const waits = [w.timer.ms]
    while (waits.length < 7) { await w.fire(); waits.push(w.timer.ms) }
    assert.deepEqual(waits, [FIRST_RETRY, 4000, 8000, 16000, 32000, MAX_RETRY, MAX_RETRY])
    assert.deepEqual(w.left(), ['a.jpg', 'b.jpg'])
    w.down = null
    await w.fire()
    assert.deepEqual(w.left(), [])
    w.add('c.jpg'); w.down = e
    await w.q.run()
    assert.equal(w.timer.ms, FIRST_RETRY) // a good pass resets the wait
    assert.deepEqual(w.seen, [])
  }
})

test('a refused photo stays on the phone and the others go through', async () => {
  const w = setup('a.jpg', 'b.jpg', 'c.jpg')
  w.listen()
  w.bad.set('a.jpg', api(400, '413', 'The object exceeded the maximum allowed size'))
  await w.q.run()
  assert.deepEqual(w.left(), ['a.jpg'])
  assert.deepEqual(w.seen, ['A photo couldn’t be sent: it’s too big. It’s still on this phone'])
  assert.equal(w.timer.ms, REFUSED_RETRY)

  // a new photo goes straight away, without trying the refused one again
  w.t += 1000; w.tried = []; w.add('d.jpg')
  await w.q.run()
  assert.deepEqual(w.tried, ['d.th.jpg', 'd.jpg'])
  assert.equal(w.timer.ms, REFUSED_RETRY - 1000)

  // no signal next to it: the usual short wait, still leaving the refused one alone
  w.add('e.jpg'); w.down = offline(); await w.q.run()
  assert.equal(w.timer.ms, FIRST_RETRY)
  w.down = null; await w.fire()
  assert.deepEqual(w.tried, ['e.th.jpg', 'e.jpg'])

  // an hour later it's tried again, without a second message
  await w.fire()
  assert.deepEqual(w.tried, ['a.th.jpg', 'a.jpg'])
  assert.equal(w.timer.ms, REFUSED_RETRY)
  assert.equal(w.seen.length, 1)

  // back online: tried right away, and accepted this time
  w.bad.clear()
  await w.q.retryAll()
  assert.deepEqual(w.left(), [])
  assert.equal(w.timer, null)
})

test('a refused preview does not hold back its photo', async () => {
  const w = setup('a.jpg')
  w.listen()
  w.bad.set('a.th.jpg', api(400, '415'))
  await w.q.run()
  assert.deepEqual(w.sent, ['a.jpg'])
  assert.deepEqual(w.left(), [])
  assert.deepEqual(w.seen, [])
})

test('one message per refused photo, also for refusals from before anyone listened', async () => {
  const w = setup('a.jpg', 'b.jpg')
  w.bad.set('a.jpg', api(413)); w.bad.set('b.jpg', api(403))
  await w.q.run()
  w.listen()() // React may subscribe, stop and subscribe again
  const stop = w.listen()
  assert.deepEqual(w.seen, []) // not before the toasts are ready
  await settle()
  assert.equal(w.seen.length, 2)
  stop(); w.listen(); await settle(); await w.q.retryAll()
  assert.equal(w.seen.length, 2)
})

test('messages give a short reason', () => {
  assert.match(refusedMessage(api(413)), /too big/)
  assert.match(refusedMessage(api(400, '415', 'mime type image/x is not supported')), /type of picture/)
  assert.match(refusedMessage(api(400, '403', RLS)), /allow it/)
  assert.match(refusedMessage(api(422)), /accept it/)
})

test('a list that cannot be read is tried again, never thrown', async () => {
  const w = setup('a.jpg')
  w.listFails = true
  await w.q.run()
  assert.equal(w.timer.ms, FIRST_RETRY)
  w.listFails = false
  await w.fire()
  assert.deepEqual(w.left(), [])
})

test('a photo that cannot be taken off the list does not block the next', async () => {
  const w = setup('a.jpg', 'b.jpg')
  w.removeFails = 'a.jpg'
  await w.q.run()
  assert.deepEqual(w.left(), ['a.jpg'])
  assert.equal(w.timer.ms, FIRST_RETRY)
})

test('photos deleted during a pass are skipped quietly', async () => {
  const w = setup('a.jpg', 'b.jpg', 'c.jpg')
  w.listen()
  w.bad.set('a.jpg', api(403))
  const del = (p) => { w.q.forget(p); w.rows.delete(p) }
  w.onPut = (p) => { if (p === 'a.jpg') { del('a.jpg'); del('b.jpg') } }
  await w.q.run()
  assert.deepEqual(w.sent, ['a.th.jpg', 'c.th.jpg', 'c.jpg'])
  assert.deepEqual(w.seen, [])
  assert.equal(w.timer, null)
})

test('a photo added during a pass goes out in it, and passes never overlap', async () => {
  const w = setup('a.jpg')
  w.onPut = (p) => { if (p === 'a.jpg') { w.add('b.jpg'); w.q.run() } }
  await w.q.run()
  assert.deepEqual(w.tried, ['a.th.jpg', 'a.jpg', 'b.th.jpg', 'b.jpg'])
  assert.deepEqual(w.left(), [])
})

test('knows which photo is being sent now', async () => {
  const w = setup('a.jpg', 'b.jpg')
  const seen = []
  w.onPut = () => seen.push(['a.jpg', 'b.jpg'].filter(w.q.isSending).join())
  w.bad.set('b.jpg', offline())
  await w.q.run()
  assert.deepEqual(seen, ['a.jpg', 'a.jpg', 'b.jpg', 'b.jpg'])
  assert.ok(!w.q.isSending('a.jpg') && !w.q.isSending('b.jpg'))
})
