import assert from 'node:assert/strict'
import { test } from 'node:test'
import { levels, opened, squeeze, type Kind, type Level } from './arsenal/squeeze.ts'

const drawn = (side: number, at: (x: number, y: number) => number[]): Level => {
  const data = new Uint8Array(side * side * 4)
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) data.set([...at(x, y), 255], (y * side + x) * 4)
  return { data, width: side, height: side }
}

const worst = (level: Level, kind: Kind) => {
  const { data } = squeeze(level, kind)
  let most = 0
  for (let block = 0; block < data.length / 16; block++) {
    const [left, top] = [(block % (level.width / 4)) * 4, Math.floor(block / (level.width / 4)) * 4]
    opened(data, block * 16, kind).forEach((spot, i) => spot.forEach((value, k) => {
      most = Math.max(most, Math.abs(value - level.data[((top + (i >> 2)) * level.width + left + (i & 3)) * 4 + k]))
    }))
  }
  return most
}

test('a squeezed picture keeps its colors', () => {
  assert.ok(worst(drawn(32, (x, y) => [40 + x * 3, 60 + x * 2, 20 + y]), 'color') <= 4)
  assert.ok(worst(drawn(8, () => [201, 33, 90]), 'color') <= 1)
  assert.ok(worst(drawn(8, (x) => (x % 4 < 2 ? [250, 240, 230] : [10, 12, 9])), 'color') <= 2)
})

test('a squeezed bump map keeps its slopes', () => {
  assert.ok(worst(drawn(32, (x, y) => [100 + x, 90 + y * 2, 230]), 'normal') <= 2)
})

test('a picture shrinks down to one spot and takes a byte a spot', () => {
  const all = levels(drawn(64, (x) => [x * 4, 128, 255]), true)
  assert.deepEqual(all.map(({ width }) => width), [64, 32, 16, 8, 4, 2, 1])
  assert.equal(squeeze(all[0], 'color').data.length, 64 * 64)
  assert.equal(squeeze(all.at(-1)!, 'normal').data.length, 16)
})
