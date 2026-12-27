import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Slide, travel } from './slide.ts'

const moved = (movementX: number, movementY = 0) => ({ movementX, movementY })

function play(moves: [number, number][], slide = new Slide()) {
  return moves.reduce((sum, [x, y], i) => sum + slide.read(x, y, i * 8)[0], 0)
}

test('movement the browser bundled into one event is all counted', () => {
  assert.deepEqual(travel({ ...moved(5), getCoalescedEvents: () => [moved(5, 1), moved(5, 1), moved(5)] }), [15, 2])
  assert.deepEqual(travel({ ...moved(7, 2), getCoalescedEvents: () => [] }), [7, 2])
  assert.deepEqual(travel(moved(7, 2)), [7, 2])
})

test('a second finger on the trackpad keeps the view turning', () => {
  const finger = Array.from({ length: 60 }, (_, i): [number, number] => [6 + (i % 3), 1])
  assert.ok(play(finger) > 400)
})

test('a swipe up or down does not turn the view', () => {
  assert.equal(play(Array.from({ length: 30 }, (): [number, number] => [1, 9])), 0)
})

test('the view stops soon after the fingers lift', () => {
  const slide = new Slide()
  const finger = Array.from({ length: 20 }, (_, i): [number, number] => [20 + (i % 2), 0])
  const glide = Array.from({ length: 90 }, (_, i): [number, number] => [20 * 0.95 ** i, 0])
  const all = play([...finger, ...glide], slide)
  assert.ok(all < 510, String(all))
})
