import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { mergeData } from '../src/lib/merge.js'
registerHooks({ resolve: (s, c, next) => (s === './store' ? { url: 'data:text/javascript,export const useStore=()=>{}', shortCircuit: true } : next(s, c)) })
const { byTime, lastFrom, talkOf } = await import('../src/lib/camtalk.js')

const R = (by, text, at) => ({ by, text, at })
const a = R('1', 'hi', '2026-01-01T10:00:00.000Z'), b = R('2', 'hey', '2026-01-01T10:00:00.000Z'), c = R('2', 'later', '2026-01-02T10:00:00.000Z')

test('two replies at the same moment are both kept, the first ones too', () => {
  assert.deepEqual(mergeData({ replies: [b] }, {}, { replies: [a] }).replies, [b, a])
  assert.deepEqual(mergeData({ replies: [b] }, { replies: undefined }, { replies: [a] }).replies, [b, a])
  assert.deepEqual(mergeData({ replies: [c, b] }, { replies: [c] }, { replies: [c, a] }).replies, [c, b, a])
  assert.deepEqual(mergeData({ replies: [a] }, {}, { replies: [a] }).replies, [a]) // sent twice
})
test('two hearts at the same moment, and one taken back', () => {
  assert.deepEqual(mergeData({ react: { 2: '😂' } }, {}, { react: { 1: '❤️' } }).react, { 1: '❤️', 2: '😂' })
  assert.deepEqual(mergeData({ react: { 1: '❤️', 2: '😂' } }, { react: { 1: '❤️' } }, { react: { 1: undefined } }).react, { 2: '😂' })
})
test('a list that was emptied on purpose stays empty', () => assert.deepEqual(mergeData({ more: [a] }, { more: [a] }, { more: [] }).more, []))

const item = (data) => ({ id: 'x', data }), name = (s) => (s === '1' ? 'Gab' : 'Avi')
test('what a tile shows', () => {
  assert.equal(talkOf(item({}), '1', {}, name), null)
  assert.equal(talkOf(item({ react: { 2: undefined }, replies: [] }), '1', {}, name), null)
  assert.deepEqual(talkOf(item({ react: { 2: '❤️' }, reactAt: { 2: c.at }, replies: [a] }), '1', { since: a.at }, name), { replies: 1, emoji: '❤️', isNew: true, text: 'Avi reacted ❤️, 1 reply, new' })
})
test('new: only what the other one did, until it was seen', () => {
  assert.equal(talkOf(item({ replies: [a] }), '1', { since: '2025' }, name).isNew, false)
  assert.equal(talkOf(item({ replies: [c, a] }), '1', { since: '2025' }, name).isNew, true)
  assert.equal(talkOf(item({ replies: [a, c] }), '1', { since: '2025', x: c.at }, name).isNew, false)
  assert.equal(lastFrom({ react: {}, reactAt: { 2: c.at } }, '1'), '') // taken back
  assert.deepEqual(byTime([c, a]), [a, c])
})
