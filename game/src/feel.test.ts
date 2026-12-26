import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Feel, Spring } from './feel.ts'

const still = { yaw: 0, pitch: 0, speed: 0, side: 0, grounded: true, fall: 0 }

function peak(kick: number, long: boolean, part: 'back' | 'rise' | 'shove', step = 1 / 60) {
  const feel = new Feel()
  feel.fire(kick, long, () => 0.5)
  let most = 0
  for (let t = 0; t < 0.5; t += step) {
    feel.update(step, still)
    most = Math.max(most, feel[part])
  }
  return most
}

test('a shotgun kicks far harder than a carbine', () => {
  assert.ok(peak(0.055, true, 'back') > peak(0.007, true, 'back') * 2)
  assert.ok(peak(0.055, true, 'rise') > peak(0.007, true, 'rise') * 3)
  assert.ok(peak(0.055, true, 'shove') > peak(0.007, true, 'shove') * 5)
})

test('a pistol flips up more than a rifle of the same kick', () => {
  assert.ok(peak(0.02, false, 'rise') > peak(0.02, true, 'rise') * 2)
})

test('the gun settles back to where it was', () => {
  const feel = new Feel()
  feel.fire(0.075, true)
  for (let i = 0; i < 90; i++) feel.update(1 / 60, still)
  for (const part of ['back', 'rise', 'twist', 'roll', 'shove', 'view'] as const) assert.ok(Math.abs(feel[part]) < 0.002, part)
})

test('kick feels the same at any frame rate', () => {
  const [slow, fast] = [1 / 30, 1 / 120].map((step) => peak(0.055, true, 'rise', step))
  assert.ok(Math.abs(slow - fast) / fast < 0.12)
})

test('holding the trigger climbs but never runs away', () => {
  const feel = new Feel()
  let most = 0
  for (let i = 0; i < 600; i++) {
    if (i % 5 === 0) feel.fire(0.012, true)
    feel.update(1 / 60, still)
    if (i > 60) most = Math.max(most, Math.abs(feel.rise), feel.back)
  }
  assert.ok(most > 0.02 && most < 0.25)
})

test('a push lands near the asked height', () => {
  for (const calm of [0.5, 0.65, 0.85, 1]) {
    const spring = new Spring(16, calm)
    spring.push(1)
    let most = 0
    for (let i = 0; i < 60; i++) most = Math.max(most, spring.step(1 / 120))
    assert.ok(most > 0.75 && most < 1.35, `${calm}: ${most}`)
  }
})

test('the gun trails behind a fast turn', () => {
  const feel = new Feel()
  for (let i = 0; i < 12; i++) feel.update(1 / 60, { ...still, yaw: i * 0.08 })
  assert.ok(feel.across > 0.04)
  for (let i = 0; i < 90; i++) feel.update(1 / 60, { ...still, yaw: 11 * 0.08 })
  assert.ok(Math.abs(feel.across) < 0.002)
})
