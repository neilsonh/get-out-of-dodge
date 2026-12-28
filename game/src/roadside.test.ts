import assert from 'node:assert/strict'
import { test } from 'node:test'
import { roadside } from './roadside.ts'

const start = { x: 0, z: 0, dx: 0, dz: 5, road: { width: 8 } }

test('a town with no shops gets a table beside the road, facing it', () => {
  const { door: [x, z], out } = roadside(start, ([x]) => x > 0)
  assert.ok(x > 4 && Math.abs(z) < 0.01)
  assert.ok(out[0] < 0)
})

test('with walls everywhere the table still stands somewhere', () => {
  assert.deepEqual(roadside(start, () => false).door, [0, 0])
})
