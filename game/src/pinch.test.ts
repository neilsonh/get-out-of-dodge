import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pinched, scrolled, spread } from './pinch.ts'

const pixels = (deltaY: number) => ({ deltaY, deltaMode: 0 })

test('scrolling up zooms in and scrolling down zooms out by the same amount', () => {
  assert.ok(scrolled(pixels(-100)) > 0)
  assert.equal(scrolled(pixels(-100)), -scrolled(pixels(100)))
  assert.equal(scrolled(pixels(0)), 0)
})

test('one notch of a mouse wheel is about half a level, however the browser counts it', () => {
  for (const notch of [pixels(-100), pixels(-120), { deltaY: -3, deltaMode: 1 }]) {
    assert.ok(scrolled(notch) >= 0.4 && scrolled(notch) <= 0.7)
  }
})

test('one event never zooms more than a level', () => {
  assert.equal(scrolled(pixels(-5000)), 1)
  assert.equal(scrolled({ deltaY: 1, deltaMode: 2 }), -1)
  assert.ok(pinched(pixels(-5000)) < 1)
})

test('fingers moving twice as far apart double the map', () => {
  const steps = 40
  const doubled = Array.from({ length: steps }, () => pinched(pixels((-100 * Math.LN2) / steps))).reduce((sum, one) => sum + one, 0)
  assert.ok(Math.abs(doubled - 1) < 1e-9)
  assert.equal(spread(2, 1), 1)
  assert.equal(spread(1.5, 3), -1)
})

test('a broken pinch reading does nothing', () => {
  assert.equal(spread(0, 1), 0)
  assert.equal(spread(2, 0), 0)
})
