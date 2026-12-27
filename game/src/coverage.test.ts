import assert from 'node:assert/strict'
import { test } from 'node:test'
import { closest, photoLines, tileOf } from '../coverage.ts'

const field = (number: number, bytes: number[]) => [number * 8 + 2, bytes.length, ...bytes]
const text = (word: string) => [...new TextEncoder().encode(word)]
const layer = (name: string) => field(3, [...field(1, text(name)), ...field(2, field(4, [9, 20, 40, 10, 20, 0])), 5 * 8, 100])

test('photo routes are read from a map tile and other layers are ignored', () => {
  assert.deepEqual(photoLines(new Uint8Array([...layer('image'), ...layer('sequence')])), [[[0.1, 0.2], [0.2, 0.2]]])
  assert.deepEqual(photoLines(new Uint8Array()), [])
})

test('distance is measured to the route, not just its ends', () => {
  assert.ok(Math.abs(closest([0.15, 0.3], [[[0.1, 0.2], [0.2, 0.2]]]) - 0.1) < 1e-9)
  assert.equal(closest([0, 0], []), Infinity)
})

test('a place lands in its map tile', () => {
  const { x, y, meters } = tileOf({ lon: -120.3822, lat: 37.985 })
  assert.deepEqual([x, y], [2713, 6320])
  assert.ok(meters > 1900 && meters < 1950)
})
