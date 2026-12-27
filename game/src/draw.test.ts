import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drawing } from './draw.ts'

const STEP = 1 / 60

test('the old gun drops out of view before the new one comes up', () => {
  let [raise, frames, next] = [1, 0, false]
  while (!next) {
    const last = raise
    ;[next, raise] = drawing({ raise, change: true, busy: false, delta: STEP })
    assert.ok(last - raise < 0.2)
    frames++
  }
  assert.ok(raise === 0 && frames <= 8)
  for (let i = 0; i < 24; i++) raise = drawing({ raise, change: false, busy: false, delta: STEP })[1]
  assert.equal(raise, 1)
})

test('eating lowers the gun and keeps it down', () => {
  let raise = 1
  for (let i = 0; i < 30; i++) raise = drawing({ raise, change: false, busy: true, delta: STEP })[1]
  assert.equal(raise, 0)
})

test('nothing moves while the game is paused', () => {
  assert.deepEqual(drawing({ raise: 0.5, change: true, busy: false, delta: 0 }), [false, 0.5])
})
