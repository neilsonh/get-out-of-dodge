import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LEVEL, QUIET, Trail } from './trail.ts'

const STEP = 1 / 60
const run = (trail: Trail, from: [number, number], seconds: number, { speed = 15, pan = 0 } = {}) => {
  let aim = from
  for (let i = 0; i < Math.round(seconds / STEP); i++) aim = trail.follow([aim[0] + pan * STEP, aim[1]], 0, speed, STEP)
  return aim
}

test('panning goes exactly as far as the hand moved', () => {
  const [yaw] = run(new Trail(), [0, LEVEL], 3, { pan: 0.5 })
  assert.ok(Math.abs(yaw - 1.5) < 0.03)
})

test('the view waits, then eases back behind a moving car', () => {
  const trail = new Trail()
  const from = run(trail, [0, 0.6], 1, { pan: 1 })
  const waited = run(trail, from, QUIET - 0.1)
  assert.deepEqual(waited, from)
  const [yaw, pitch] = run(trail, waited, 5)
  assert.ok(Math.abs(yaw) < 0.03)
  assert.ok(Math.abs(pitch - LEVEL) < 0.03)
})

test('the view stays put when stopped or backing up', () => {
  for (const speed of [0, -6]) {
    const trail = new Trail()
    const from = run(trail, [0, LEVEL], 1, { pan: 1, speed })
    assert.deepEqual(run(trail, from, 6, { speed }), from)
  }
})
