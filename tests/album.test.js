import test from 'node:test'
import assert from 'node:assert/strict'
import { albumData, albumOf, albumText, memoriesWith, moveEntry, slidesOf } from '../src/lib/album.js'
import { filesIn } from '../src/lib/deletions.js'
import { filesToSave } from '../src/lib/photoBackup.js'

const P = (n) => ({ photo: `2026/${n}.jpg` }), V = (n) => ({ video: `2026/${n}.mp4`, view: `2026/${n}v.jpg`, dur: 4, w: 540, h: 960 })

test('a memory from before albums is an album of one', () => {
  assert.deepEqual(albumOf({ title: 'x', ...P('a') }), [P('a')])
  assert.deepEqual(albumOf({ title: 'x', photo: null }), [])
  assert.deepEqual(albumOf(undefined), [])
  assert.deepEqual(albumOf({ ...P('a'), more: 'broken' }), [P('a')])
})

test('there and back again', () => {
  for (const e of [[], [P('a')], [P('a'), P('b'), V('c')], [V('c')], [V('c'), V('d')]]) assert.deepEqual(albumOf(albumData(e)), e)
  assert.deepEqual(albumData([V('c'), P('a'), P('b')]), { ...P('a'), more: [V('c'), P('b')] }) // a photo is the cover
  assert.deepEqual(albumData([V('c')]).photo, V('c').view)
  assert.deepEqual(albumData([{ ...P('a'), file: {}, key: 1 }, { ...V('b'), key: 2 }]), { ...P('a'), more: [V('b')] }) // nothing of the form is saved
})

test('the same photo twice shows once', () => assert.deepEqual(albumOf({ ...P('a'), more: [P('b'), P('a'), P('b')] }), [P('a'), P('b')]))

test('every file is found, so none is cleaned up while a memory has it', () => {
  assert.deepEqual(filesIn(albumData([P('a'), V('b'), P('c')])).sort(), ['2026/a.jpg', '2026/b.mp4', '2026/bv.jpg', '2026/c.jpg'])
})

test('moving', () => {
  assert.deepEqual(moveEntry([1, 2, 3], 2, 0), [3, 1, 2])
  assert.deepEqual(moveEntry([1, 2, 3], 0, 1), [2, 1, 3])
  const x = [1, 2]
  assert.equal(moveEntry(x, 0, -1), x)
  assert.equal(moveEntry(x, 1, 2), x)
})

test('slides: through the album, then on to the next memory', () => {
  const m = [{ id: 'a', data: { title: 'A', ...albumData([P('1'), V('2')]) } }, { id: 'b', data: { title: 'B', photo: null } }, { id: 'c', data: { title: 'C', ...P('3') } }]
  const s = slidesOf(m)
  assert.deepEqual(s.map((x) => [x.id, x.data.photo, x.data.video, x.nth, x.outOf, x.k, x.of]), [
    ['a', '2026/1.jpg', undefined, 0, 2, 0, 2], ['a#1', '2026/2v.jpg', '2026/2.mp4', 0, 2, 1, 2], ['c', '2026/3.jpg', undefined, 1, 2, 0, 1]])
  assert.equal(s[1].memory, m[0])
})

test('words, and which memories have a video', () => {
  assert.equal(albumText([P('a'), P('b'), V('c')]), '2 photos and 1 video')
  assert.equal(albumText([V('c')]), '1 video')
  const m = { id: 'a', data: albumData([P('1'), V('2')]) }
  assert.deepEqual(memoriesWith([m, { id: 'b', data: P('1') }], '2026/2.mp4'), [m])
})

test('the photo download has each file once, without the pictures of videos', () => {
  const at = '2026-03-04T10:00:00.000Z', it = (kind, data) => ({ kind, data, created_at: at })
  const f = filesToSave([it('memory', { title: 'A', date: '2026-01-02', ...albumData([P('1'), V('2')]) }), it('memory', { title: 'B', date: '2026-01-02', ...albumData([V('3')]) }), it('tattoo', { title: 'T', ...P('1') }), it('cam', { ...V('2'), date: 1 })])
  assert.deepEqual(f.map((x) => x.path), ['2026/1.jpg', '2026/2.mp4', '2026/3.mp4'])
})
