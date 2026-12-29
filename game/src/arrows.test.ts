import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PAN_SPEED, Arrows, TAP, ZOOM_SPEED } from './arrows.ts'

const run = (steer: Arrows, seconds: number, frame = 1 / 60) => {
  const total = { x: 0, y: 0, zoom: 0 }
  for (let at = 0; at < seconds; at += frame) {
    const step = steer.read(frame)
    total.x += step.x
    total.y += step.y
    total.zoom += step.zoom
  }
  return total
}
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${a} is not ${b}`)

test('a short tap always moves the same distance, whatever the frame rate', () => {
  for (const frame of [1 / 30, 1 / 60, 1 / 144]) {
    const steer = new Arrows()
    steer.press('ArrowRight')
    steer.lift('ArrowRight')
    near(run(steer, 1, frame).x, TAP * PAN_SPEED)
    assert.equal(steer.busy, false)
  }
})

test('a held key keeps moving until it is let go', () => {
  const steer = new Arrows()
  steer.press('Minus')
  const { zoom } = run(steer, 0.5)
  assert.ok(zoom < -0.45 * ZOOM_SPEED)
  steer.lift('Minus')
  assert.equal(run(steer, 0.5).zoom, 0)
})

test('opposite keys cancel out and other keys are left alone', () => {
  const steer = new Arrows()
  steer.press('ArrowUp')
  steer.press('ArrowDown')
  assert.equal(steer.read(0.1).y, 0)
  assert.equal(steer.press('KeyW'), false)
  steer.drop()
  assert.equal(steer.busy, false)
})
