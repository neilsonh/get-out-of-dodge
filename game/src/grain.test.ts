import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cells, noise } from './grain.ts'

const rolled = () => {
  let state = 7
  return () => (state = (state * 16807) % 2147483647) / 2147483647
}

test('surface patterns carry on across the seam', () => {
  for (const pattern of [noise(7, 5, rolled()), cells(9, rolled())]) for (const at of [0.03, 0.31, 0.77]) {
    assert.ok(Math.abs(pattern(0, at) - pattern(1, at)) < 1e-6)
    assert.ok(Math.abs(pattern(at, 0) - pattern(at, 1)) < 1e-6)
  }
})
