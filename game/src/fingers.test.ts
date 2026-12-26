import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apart } from './fingers.ts'

const stock = { y: 0.02, wide: 0.02, tall: 0.03 }

test('a point on the side of the stock touches it', () => {
  assert.ok(Math.abs(apart(0.02, 0.02, stock)) < 1e-9)
  assert.ok(Math.abs(apart(0, -0.01, stock)) < 1e-9)
})

test('points outside are apart and points inside are not', () => {
  assert.ok(Math.abs(apart(0.03, 0.02, stock) - 0.01) < 1e-9)
  assert.ok(apart(0.005, 0.02, stock) < 0)
  assert.ok(apart(0, 0.02, stock) < 0)
})
