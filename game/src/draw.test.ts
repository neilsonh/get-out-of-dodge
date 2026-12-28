import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BACK, dipped, drawing, DRAWN, returned, STOWED, stowing } from './draw.ts'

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

test('the gun drops before a swing and the blade is up well before it lands', () => {
  const frames = [0, 1, 2, 3, 4].map((frame) => stowing(frame * STEP))
  frames.slice(1).forEach((shown, i) => assert.ok(shown < frames[i]))
  assert.deepEqual([frames[0], Math.abs(Number(frames[4].toFixed(6)))], [1, 0])
  assert.ok(dipped(STOWED, 1) > 0.6)
  assert.equal(dipped(0.14, 1), 0)
  assert.equal(dipped(0.5, 0), 1)
  assert.equal(dipped(0.4, 0.15), 0)
})

test('the gun starts back up as the blade leaves and is up as soon as before', () => {
  assert.ok(dipped(0.5, BACK) > 0.35)
  assert.deepEqual([returned(BACK, DRAWN), returned(0, 1)], [0, 1])
  assert.ok(returned(0, DRAWN) > 0.1)
})

test('seen from behind the weapon starts and ends at the hip', () => {
  assert.deepEqual([dipped(STOWED, 1, 0, 0), dipped(0.14, 1, 0, 0), dipped(0.5, BACK, 0, 0)], [1, 0, 1])
})
