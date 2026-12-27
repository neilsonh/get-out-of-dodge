import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ahead, ease, nudge, room } from './steer.ts'

test('the view keeps turning at the edges of the window and rests in the middle', () => {
  assert.equal(Math.abs(nudge(500, 1000)), 0)
  assert.equal(nudge(0, 1000), 1)
  assert.equal(nudge(1000, 1000), -1)
  assert.ok(nudge(80, 1000) > 0 && nudge(80, 1000) < 1)
})

test('easing lands in the same place at any frame rate', () => {
  let slow = 0
  let quick = 0
  for (let i = 0; i < 30; i++) slow = ease(slow, 1, 8, 1 / 30)
  for (let i = 0; i < 120; i++) quick = ease(quick, 1, 8, 1 / 120)
  assert.ok(Math.abs(slow - quick) < 1e-9)
})

test('room stops at the first thing in the way', () => {
  assert.ok(Math.abs(room((along) => along < 1.02, 2) - 1) < 1e-9)
  assert.ok(Math.abs(room(() => true, 2) - 2) < 1e-9)
  assert.equal(room(() => false, 2), 0)
})

test('a corner swinging into view draws the camera in gradually', () => {
  const corner = (yaw: number) => ahead((turn) => (yaw + turn > 1 ? 0.4 : 2), 2)
  let last = corner(0)
  assert.equal(last, 2)
  for (let yaw = 0; yaw < 1.5; yaw += 0.026) {
    const now = corner(yaw)
    assert.ok(Math.abs(now - last) < 0.36)
    last = now
  }
  assert.equal(last, 0.4)
})
