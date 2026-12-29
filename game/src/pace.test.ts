import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Pace, sharpness } from './pace.ts'

const run = (pace: Pace, gap: number, seconds: number) => {
  for (let passed = 0; passed < seconds * 1000; passed += gap) pace.update(gap)
}

test('smooth play keeps the full picture, and one hitch changes nothing', () => {
  const pace = new Pace()
  run(pace, 16.7, 5)
  pace.update(120)
  run(pace, 16.7, 5)
  assert.equal(pace.scale, 1)
})

test('slow frames shrink the picture within a second, but never below sixty percent', () => {
  const pace = new Pace()
  run(pace, 33, 1.1)
  assert.equal(pace.scale, 0.8)
  const heavy = new Pace()
  for (let i = 0; i < 2000; i++) heavy.update(20 + 30 * heavy.scale)
  assert.equal(heavy.scale, 0.6)
})

test('a computer that draws three frames a second gets a smaller picture too', () => {
  const pace = new Pace()
  run(pace, 333, 8)
  assert.equal(pace.scale, 0.6)
})

test('coming back from another window changes nothing', () => {
  const pace = new Pace()
  for (let time = 0; time < 10; time++) {
    pace.update(60_000)
    run(pace, 16.7, 1)
  }
  assert.deepEqual([pace.scale, pace.easy], [1, false])
})

test('some late frames thin out the shadows first and keep the picture sharp', () => {
  const pace = new Pace()
  for (let i = 0; i < 30; i++) pace.update(i % 4 ? 16.7 : 30)
  assert.deepEqual([pace.scale, pace.easy], [1, true])
  run(pace, 16.7, 20)
  assert.equal(pace.easy, false)
})

test('a screen that is slow at every size keeps the full picture', () => {
  const pace = new Pace()
  let full = 0
  for (let i = 0; i < 3000; i++) {
    pace.update(33)
    full += Number(pace.scale === 1)
  }
  assert.ok(full > 2500)
})

test('a smaller picture that is a little faster is kept when something else slows the game down', () => {
  const pace = new Pace()
  run(pace, 25, 5)
  let small = 0
  for (let i = 0; i < 3000; i++) {
    pace.update(30 + 15 * pace.scale)
    small += Number(pace.scale === 0.6)
  }
  assert.ok(small > 2600)
})

test('a zoomed out page draws no more dots than a full screen at normal zoom', () => {
  assert.equal(sharpness(1920, 992, 2), 1.5)
  assert.equal(sharpness(1200, 800, 1), 1)
  const zoomed = sharpness(2258, 1109, 1.7)
  assert.ok(Math.abs(2258 * 1109 * zoomed ** 2 - 1920 * 992 * 1.5 ** 2) < 1)
})

test('the full picture comes back once play is smooth again', () => {
  const pace = new Pace()
  run(pace, 33, 1.1)
  run(pace, 16.7, 40)
  assert.equal(pace.scale, 1)
})

test('a size that keeps failing is tried less and less often', () => {
  const pace = new Pace()
  let changes = 0
  let last = pace.scale
  for (let passed = 0; passed < 120000; passed += 16.7) {
    pace.update(pace.scale === 1 ? 33 : 16.7)
    if (pace.scale !== last) changes++
    last = pace.scale
  }
  assert.ok(changes < 14)
})

test('time spent in another tab does not count', () => {
  const pace = new Pace()
  for (let i = 0; i < 200; i++) pace.update(1000)
  assert.equal(pace.scale, 1)
})

test('a slow computer gets lighter shadows and edges, then lighter still, and all of it back once play is smooth', () => {
  const pace = new Pace()
  run(pace, 16.7, 5)
  assert.equal(pace.lean, 0)
  run(pace, 33, 2.1)
  assert.equal(pace.lean, 1)
  run(pace, 33, 5)
  assert.deepEqual([pace.lean, pace.scale], [2, 0.6])
  run(pace, 16.7, 300)
  assert.deepEqual([pace.lean, pace.scale, pace.easy], [0, 1, false])
})
