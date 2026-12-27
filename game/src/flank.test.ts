import assert from 'node:assert/strict'
import { test } from 'node:test'
import { around, clearance, edge, longest, opening, outrun, parted, Side } from './flank.ts'

test('opposite lanes come at the player from opposite sides', () => {
  const [left, right] = [around([0, 0], [0, 20], -1), around([0, 0], [0, 20], 1)]
  assert.ok(left[0] < -5 && right[0] > 5)
  assert.deepEqual(around([0, 0], [0, 20], 0), [0, 20])
})

test('up close everyone goes straight for the player', () => {
  assert.deepEqual(around([0, 0], [0, 2], 1), [0, 2])
})

test('a spot behind the player is far from cops in front', () => {
  assert.ok(clearance([0, 0], [0, -10], [[0, 10], [2, 10]]) > 2.5)
  assert.ok(clearance([0, 0], [1, 10], [[0, 10]]) < 0.2)
  assert.equal(clearance([0, 0], [1, 10], []), Math.PI)
})

const anywhere = () => true

test('a cop goes straight in when nobody is there and to the nearest gap when somebody is', () => {
  assert.equal(opening(1, [], 0.7, anywhere), 0)
  assert.equal(opening(0, [3], 0.7, anywhere), 0)
  const off = opening(0, [0.1], 0.7, anywhere)!
  assert.ok(off < -0.5 && off > -0.9)
})

test('a full circle leaves no room, and a wall never counts as room', () => {
  const full = Array.from({ length: 9 }, (_, i) => (i * Math.PI * 2) / 9)
  assert.equal(opening(0.3, full, 0.7, anywhere), null)
  assert.ok(opening(0, [0.1], 0.7, (at) => at > 0)! > 0.7)
})

test('cops standing in the same place are pushed apart, but never faster than they can step', () => {
  const [x, z] = parted([0, 0], [{ x: 0.5, z: 0, room: 1, share: 0.5 }], 1)
  assert.ok(Math.abs(x + 0.25) < 1e-9 && z === 0)
  assert.equal(Math.hypot(...parted([0, 0], [{ x: 0.1, z: 0, room: 1, share: 1 }], 0.05)), 0.05)
  assert.deepEqual(parted([0, 0], [{ x: 2, z: 0, room: 1, share: 1 }], 1), [0, 0])
})

test('only a cop left far behind and out of view is sent around to the front', () => {
  assert.ok(outrun([0, 1.2], [0, 1], [2, -30]))
  assert.ok(!outrun([0, 1.2], [0, -1], [2, -30]))
  assert.ok(!outrun([0, 1.2], [0, 1], [2, -10]))
  assert.ok(!outrun([0, 1.2], [0, 1], [2, 30]))
  assert.ok(!outrun([0, 0.1], [0, 1], [2, -30]))
})

test('cops surround the outside of a car, not its middle', () => {
  assert.deepEqual(edge([10, 10], 0, 2, 0.7, [10, 20]), [10, 12])
  assert.deepEqual(edge([10, 10], 0, 2, 0.7, [20, 10]), [10.7, 10])
  const [x, z] = edge([0, 0], Math.PI / 2, 2, 0.7, [9, 0])
  assert.ok(Math.abs(x - 2) < 1e-9 && Math.abs(z) < 1e-9)
})

test('a cop keeps to the side it chose instead of flipping between two', () => {
  const side = new Side()
  let flips = 0
  let last = side.pick(1, 0.1)
  for (let i = 0; i < 100; i++) {
    const now = side.pick(i % 2 ? 1 : -1, 0.1)
    if (now !== last) flips++
    last = now
  }
  assert.ok(flips > 0 && flips <= 13)
})

test('a cop gives up its place to whoever waited longest, and only while enough others wait', () => {
  assert.equal(longest([0, 3, 5], 0, 2), 2)
  assert.equal(longest([0, 3, 5], 1, 2), -1)
  assert.equal(longest([3, 3, 5], 1, 2), 2)
  assert.equal(longest([0, 0.5], 0, 2), -1)
  assert.equal(longest([], 0, 2), -1)
})
