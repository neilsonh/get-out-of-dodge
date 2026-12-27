import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Pace } from './pace.ts'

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

test('slow frames shrink the picture, but never below sixty percent', () => {
  const pace = new Pace()
  run(pace, 33, 2)
  assert.ok(pace.scale < 1)
  run(pace, 33, 60)
  assert.equal(pace.scale, 0.6)
})

test('the full picture comes back once play is smooth again', () => {
  const pace = new Pace()
  run(pace, 33, 10)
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
