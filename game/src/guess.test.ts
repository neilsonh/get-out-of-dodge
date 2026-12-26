import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blanks, guessFront, lowest, usual } from './guess.ts'
import type { Building } from './town'

const block = (seed: number, length: number, height = 8) => ({ id: 'a', seed, height, floor: 0, points: [[0, 0], [length, 0], [length, 12], [0, 12]] }) as unknown as Building

test('shops side by side in one building are never painted the same', () => {
  for (let seed = 0; seed < 300; seed++) {
    const { bays } = guessFront(block(seed, 45), 0, undefined, null)
    assert.equal(bays.length, 5)
    bays.slice(1).forEach((bay, i) => assert.notEqual(bay.front, bays[i].front))
  }
})

test('a front comes out the same every time', () => {
  assert.deepEqual(guessFront(block(77, 30), 0, '#aa8866', 'Cafe'), guessFront(block(77, 30), 0, '#aa8866', 'Cafe'))
})

test('a measured wall color is kept and a low building gets no upstairs windows', () => {
  const front = guessFront(block(5, 20, 4), 0, '#123456', null)
  assert.equal(front.wall, '#123456')
  assert.deepEqual(front.upper, [])
})

test('the roof over a window is read at that window, not at the lowest end of the wall', () => {
  const outline: [number, number][] = [[0, 9], [20, 9], [22, 3], [30, 3]]
  assert.equal(usual(outline), 9)
  assert.equal(lowest(outline, 4, 6), 9)
  assert.equal(lowest(outline, 25, 26), 3)
  assert.ok(lowest(outline, 19, 21) < 9)
})

test('only the ends a photo misses are left to fill', () => {
  assert.deepEqual(blanks([0, 26], 30), [{ from: 26, to: 30 }])
  assert.deepEqual(blanks([1, 29], 30), [])
  assert.deepEqual(blanks([8, 20], 30), [{ from: 0, to: 8 }, { from: 20, to: 30 }])
})
