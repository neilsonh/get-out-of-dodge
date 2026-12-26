import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pools } from './lamplight.ts'

test('a lamp lights the ground under it and nothing past its reach', () => {
  const { side, data } = pools([{ x: 0, z: 0, reach: 12, bright: 1 }], 100, () => 7)
  const at = (x: number, z: number) => (Math.floor((z + 50) / 2) * side + Math.floor((x + 50) / 2)) * 2
  assert.ok(data[at(1, 1)] > 0.8)
  assert.ok(data[at(8, 0)] > 0 && data[at(8, 0)] < data[at(1, 1)])
  assert.equal(data[at(14, 0)], 0)
  assert.equal(data[at(1, 1) + 1], 7)
})
