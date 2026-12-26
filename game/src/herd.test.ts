import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rings, sectors } from './herd.ts'

const places = [0, 0, 50, 0, 100, 0, 0, 300, -10, -10]

test('every item is close, in the shadow ring, or left for its sector', () => {
  const { near, middle } = rings(places, 0, 0, 80, 150)
  assert.deepEqual(near, [0, 1, 4])
  assert.deepEqual(middle, [2])
})

test('sectors hold every item exactly once', () => {
  const found = sectors(places, 200)
  assert.deepEqual(found.flat().sort(), [0, 1, 2, 3, 4])
  assert.equal(found.length, 3)
})
