import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rings, sectors, within } from './herd.ts'

const places = [0, 0, 50, 0, 100, 0, 0, 300, -10, -10]

test('every item in reach is close, in the shadow ring, or past the shadows, and the rest stay with their sector', () => {
  const inside = within(places, 0, 0, 220)
  assert.deepEqual(inside, [0, 1, 2, 4])
  assert.deepEqual(rings(places, inside, 0, 0, 20, 80), { near: [0, 4], middle: [1], outer: [2] })
})

test('without a last ring nothing is left between the shadows and the sectors', () => {
  const { near, middle, outer } = rings(places, within(places, 0, 0, 150), 0, 0, 80, 150)
  assert.deepEqual([near, middle, outer], [[0, 1, 4], [2], []])
})

test('sectors hold every item exactly once', () => {
  const found = sectors(places, 200)
  assert.deepEqual(found.flat().sort(), [0, 1, 2, 3, 4])
  assert.equal(found.length, 3)
})
