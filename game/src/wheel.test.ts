import assert from 'node:assert/strict'
import { test } from 'node:test'
import { slotAt, steer, SLOTS } from './wheel.ts'

test('each direction picks its own slot, clockwise from the top', () => {
  const picked = SLOTS.map((_, i) => slotAt(Math.sin((i / SLOTS.length) * Math.PI * 2) * 60, -Math.cos((i / SLOTS.length) * Math.PI * 2) * 60))
  assert.deepEqual(picked, [...SLOTS])
  assert.equal(slotAt(5, 5), null)
})

test('the pointer stays close enough to swing back', () => {
  assert.ok(Math.hypot(...steer([60, 0], 500, 300)) < 71)
})
