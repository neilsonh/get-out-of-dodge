import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearance, around } from './flank.ts'

test('opposite lanes come at the player from opposite sides', () => {
  const [left, right] = [around([0, 0], [0, 20], -1), around([0, 0], [0, 20], 1)]
  assert.ok(left[0] < -5 && right[0] > 5)
  assert.deepEqual(around([0, 0], [0, 20], 0), [0, 20])
})

test('up close everyone goes straight for the player', () => {
  assert.deepEqual(around([0, 0], [0, 2], 1), [0, 2])
})

test('a spot behind the player is far from cops in front', () => {
  assert.ok(clearance([0, 0], [0, -10], [[0, 10], [2, 10]]) > 2.5)
  assert.ok(clearance([0, 0], [1, 10], [[0, 10]]) < 0.2)
  assert.equal(clearance([0, 0], [1, 10], []), Math.PI)
})
