import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, createZip } from '../src/lib/zip.js'
import { filesToSave, mb, splitParts, storedFiles } from '../src/lib/photoBackup.js'
import { makeZip } from '../src/lib/makeZip.js'

const text = (s) => new Blob([s])
const at = '2026-03-04T10:00:00.000Z'
const item = (kind, data) => ({ id: Math.random().toString(), kind, data, created_by: '1', created_at: at })
// opened with Python's own zip reader, which checks every file's checksum
const unzip = async (blob) => {
  const f = join(mkdtempSync(join(tmpdir(), 'gavvy-')), 'a.zip')
  writeFileSync(f, Buffer.from(await blob.arrayBuffer()))
  return JSON.parse(execFileSync('python3', ['-Ic', 'import zipfile,json,sys\nz=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None\nprint(json.dumps([[i.filename,z.read(i).decode("latin1"),list(i.date_time)] for i in z.infolist()]))', f], { encoding: 'utf8' }))
}
const hasPython = (() => { try { execFileSync('python3', ['-Ic', '']); return true } catch { return false } })()

test('crc32', () => assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926))

test('a zip other programs can open', { skip: !hasPython }, async () => {
  const z = createZip()
  await z.add('Memories/Café ñ 💗.jpg', text('one'), new Date(2026, 2, 4, 13, 7, 8))
  await z.add('empty', text(''))
  const got = await unzip(z.finish())
  assert.deepEqual(got[0], ['Memories/Café ñ 💗.jpg', 'one', [2026, 3, 4, 13, 7, 8]])
  assert.deepEqual(got[1].slice(0, 2), ['empty', ''])
  assert.deepEqual(await unzip(createZip().finish()), [])
})

test('every photo and shared video, with a name that says what it is', () => {
  const when = new Date(2026, 4, 6, 7, 8, 9).getTime()
  const files = filesToSave([
    item('memory', { title: 'First: ramen / date?', date: '2026-01-02', photo: '2026/a.jpg' }),
    item('memory', { title: 'First: ramen / date?', date: '2026-01-02', photo: '2026/b.jpg', more: [{ photo: '2026/c.jpg' }] }),
    item('snap', { photo: '2026/d.jpg', caption: '' }),
    item('cam', { photo: '2026/e.jpg', view: '2026/f.jpg', edits: { preset: '4s' }, date: when }),
    item('cam', { video: '2026/g.mp4', view: '2026/h.jpg', date: when }),
    item('trash', { row: { data: { photo: '2026/i.jpg' } } }),
    item('note', { title: 'no photo' }),
    item('doodle', { photo: 'data:image/jpeg;base64,AAAA' }),
  ])
  assert.deepEqual(files.map((f) => [f.name, f.path, Boolean(f.edits)]), [
    ['Memories/2026-01-02 First ramen date.jpg', '2026/a.jpg', false],
    ['Memories/2026-01-02 First ramen date (2).jpg', '2026/b.jpg', false],
    ['Memories/2026-01-02 First ramen date (3).jpg', '2026/c.jpg', false],
    ['Locket/2026-03-04.jpg', '2026/d.jpg', false],
    ['Gavvy Cam/2026-05-06 07.08.09.jpg', '2026/e.jpg', true],
    ['Gavvy Cam/Originals/2026-05-06 07.08.09.jpg', '2026/e.jpg', false],
    ['Gavvy Cam/2026-05-06 07.08.09.mp4', '2026/g.mp4', false],
    ['Doodles/2026-03-04.jpg', 'data:image/jpeg;base64,AAAA', false],
  ])
})

test('parts: in order, nothing lost, a big file on its own', () => {
  const files = ['a', 'b', 'c', 'd'].map((path) => ({ path })), sizes = new Map([['a', 60], ['b', 50], ['c', 300], ['d', 10]])
  const parts = splitParts(files, sizes, 100)
  assert.deepEqual(parts.map((p) => p.files.map((f) => f.path).join('')), ['a', 'b', 'c', 'd'])
  assert.deepEqual(splitParts(files, sizes, 120).map((p) => p.bytes), [110, 300, 10])
  assert.deepEqual(splitParts([], sizes), [])
})

test('storage: all pages of all folders', async () => {
  const f = (name, size) => ({ name, id: name, metadata: { size } })
  const tree = { '': [{ name: '2025', id: null }, { name: 'backups', id: null }], 2025: [f('1.jpg', 1), f('2.jpg', 2), f('3.jpg', 3), f('4.jpg', 4)], backups: [f('x.json', 100)] }
  const { sizes, bytes } = await storedFiles(async (p, { limit, offset }) => tree[p].slice(offset, offset + limit), 2)
  assert.equal(bytes, 110)
  assert.equal(sizes.get('2025/3.jpg'), 3)
  assert.deepEqual([0, 3e5, 31e7, 999e6, 1e9, 15e8].map(mb), ['0 MB', '1 MB', '310 MB', '1 GB', '1 GB', '1.5 GB'])
})

const files = (n) => Array.from({ length: n }, (_, i) => ({ name: `${i}.jpg`, path: `p${i}`, date: new Date(at) }))
const run = (o) => makeZip({ signal: new AbortController().signal, onProgress() {}, finished: async (b) => b, offline: () => false, wait: 0, ...o })

test('a file that fails once is still in there; one that is gone is named', { skip: !hasPython }, async () => {
  const tries = {}, seen = []
  const { zip, missed } = await run({ files: files(5), onProgress: (n) => seen.push(n), load: async (p) => {
    tries[p] = (tries[p] || 0) + 1
    if (p === 'p3') throw Object.assign(new Error('Object not found'), { status: 400 })
    if (p === 'p1' && tries[p] === 1) throw new Error('hiccup')
    return text(p)
  } })
  assert.deepEqual((await unzip(zip)).map((x) => x[1]), ['p0', 'p1', 'p2', 'p4'])
  assert.deepEqual(missed.map((f) => f.name), ['3.jpg'])
  assert.deepEqual(seen, [1, 2, 3, 4, 5])
})

test('no internet, signed out or a broken server: it stops and says so', async () => {
  const load = async () => { throw new Error('boom') }
  await assert.rejects(run({ files: files(3), load, offline: () => true }), /no internet/)
  await assert.rejects(run({ files: files(3), load, signedIn: async () => false }), /signed out/)
  await assert.rejects(run({ files: files(20), load }), /coming through/)
  const gone = await run({ files: files(20), load: async () => { throw new Error('Object not found') } })
  assert.equal(gone.missed.length, 20)
})

test('cancelled: nothing comes out', async () => {
  const c = new AbortController()
  await assert.rejects(run({ files: files(9), signal: c.signal, load: async (p) => { if (p === 'p4') c.abort(); return text(p) } }), { name: 'AbortError' })
})
