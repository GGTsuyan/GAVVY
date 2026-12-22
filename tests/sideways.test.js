import test from 'node:test'
import assert from 'node:assert/strict'
import { SLACK, sideways } from '../src/lib/sideways.js'

test('a finger that lies still, wobbles or scrolls does not drag', () => {
  for (const [dx, dy] of [[0, 0], [3, 0], [-3, 1], [3, 7], [12, -90], [15, 20]]) assert.equal(sideways(dx, dy), null)
})

test('a quick first move counts, except for the wobble', () => {
  assert.equal(sideways(30, 4), 30 - SLACK)
  assert.equal(sideways(-30, 4), SLACK - 30)
  assert.equal(Math.abs(sideways(SLACK, 0)), 0)
})

test('holding the thumb, a steeper move still drags', () => {
  assert.equal(sideways(20, 30), null)
  assert.equal(sideways(20, 30, true), 20 - SLACK)
  assert.equal(sideways(12, -90, true), null)
})

test('it can still become a drag after going down a little', () => {
  assert.equal(sideways(3, 7), null)
  assert.equal(sideways(12, 7), 12 - SLACK)
})
