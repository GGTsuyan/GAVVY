import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_LAYOUT, LAYOUT_KEY, fitLayout, isDefault, moveSection, readLayout, saveLayout, toggleSection } from '../src/lib/homeLayout.js'

const store = (o = {}) => ({ o, getItem: (k) => o[k] ?? null, setItem: (k, v) => { o[k] = v }, removeItem: (k) => { delete o[k] } })
const D = DEFAULT_LAYOUT

test('nothing saved, or something broken: the normal Home', () => {
  for (const v of [undefined, 'null', '{', '[]', '"x"', '{"order":7,"hidden":{}}']) assert.deepEqual(readLayout(store(v && { [LAYOUT_KEY]: v })), D)
  assert.deepEqual(readLayout({ getItem() { throw new Error('blocked') } }), D)
})

test('move, hide and show', () => {
  let l = moveSection(D, 'question', -1)
  assert.deepEqual(l.order.slice(0, 3), ['special', 'recap', 'question'])
  assert.ok(isDefault(moveSection(l, 'question', 1)))
  assert.equal(moveSection(D, D.order[0], -1), D)
  assert.equal(moveSection(D, D.order.at(-1), 1), D)
  l = toggleSection(l, 'extras')
  assert.deepEqual(l.hidden, ['extras'])
  assert.deepEqual(toggleSection(l, 'extras').hidden, [])
  assert.equal(new Set(l.order).size, D.order.length)
})

test('it comes back the same, and the normal Home leaves nothing saved', () => {
  const s = store(), l = toggleSection(moveSection(D, 'coming', 2), 'here')
  assert.ok(saveLayout(l, s))
  assert.deepEqual(readLayout(s), l)
  assert.ok(saveLayout(D, s))
  assert.deepEqual(s.o, {})
  assert.equal(saveLayout(l, { setItem() { throw new Error('full') } }), false)
})

test('a section added later goes after the one it normally follows; removed ones are forgotten', () => {
  const order = ['onthisday', 'locket', 'gone', 'question', 'special', 'here', 'extras', 'extras']
  const l = fitLayout({ order, hidden: ['gone', 'here'] })
  assert.deepEqual(l, { order: ['onthisday', 'locket', 'question', 'coming', 'special', 'recap', 'here', 'extras'], hidden: ['here'] })
  assert.equal(fitLayout({ order: ['question'] }).order[0], 'special')
})
