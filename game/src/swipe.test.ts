import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Swipe } from './swipe.ts'

const glide = (from: number) => Array.from({ length: 70 }, (_, i) => from * Math.min(1, (i + 1) / 5) * 0.94 ** i)

function play(swipe: Swipe, amounts: number[], start = 0, rows = false, gap = 16) {
  return amounts.map((amount, i) => swipe.read(amount, start + i * gap, rows)).filter(Boolean)
}

test('one trackpad swipe changes the gun once, however long it glides', () => {
  for (const strength of [15, 40, 120]) assert.deepEqual(play(new Swipe(), glide(strength)), [1])
})

test('a second swipe during the glide counts, and so does one the other way', () => {
  const swipe = new Swipe()
  assert.deepEqual(play(swipe, glide(40).slice(0, 30)), [1])
  assert.deepEqual(play(swipe, glide(40).slice(0, 30), 30 * 16), [1])
  assert.deepEqual(play(swipe, glide(-40), 60 * 16), [-1])
})

test('resting fingers do nothing', () => {
  assert.deepEqual(play(new Swipe(), [0, 1, 1, 0, -1, 1, 1]), [])
})

test('every notch of a mouse wheel counts', () => {
  assert.deepEqual(play(new Swipe(), [120, 120, 120], 0, false, 100), [1, 1, 1])
})

test('a shop list keeps moving with the swipe', () => {
  const steps = play(new Swipe(), glide(40), 0, true)
  assert.ok(steps.length > 3 && steps.length < 12, String(steps.length))
})
