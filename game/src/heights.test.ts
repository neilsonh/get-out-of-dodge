import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agreed, decoded, gathered, pixelAt, sampler, zoomFor } from './heights.ts'

const degree = 111320
const around = (lon: number, lat: number) => ([x, z]: [number, number]) => ({ lon: lon + x / degree / Math.cos((lat * Math.PI) / 180), lat: lat - z / degree })

test('heights come out of the colors of a tile', () => {
  assert.equal(decoded(128, 0, 0), 0)
  assert.equal(decoded(134, 10, 128), 1546.5)
  assert.equal(decoded(127, 170, 0), -86)
})

test('the zoom follows how fine the map has to be', () => {
  assert.deepEqual([zoomFor(45, 7), zoomFor(45, 40), zoomFor(45, 580), zoomFor(45, 0.1)], [14, 11, 8, 14])
})

test('a slope to the east and one to the south land the right way round', () => {
  const middle = pixelAt({ lon: -111, lat: 45 }, 14)
  const east = sampler(gathered(around(-111, 45), 3600, 64, 14, (column) => 1000 + column - middle.column), 3600)
  const south = sampler(gathered(around(-111, 45), 3600, 64, 14, (_, row) => 1000 + row - middle.row), 3600)
  assert.ok(east(1000, 0) > east(0, 0) + 100 && Math.abs(east(0, 1000) - east(0, 0)) < 1)
  assert.ok(south(0, 1000) > south(0, 0) + 100 && Math.abs(south(1000, 0) - south(0, 0)) < 1)
})

test('the sea stays at the shore, and the dry basins below it stay deep', () => {
  const deep = (lon: number, lat: number) => gathered(around(lon, lat), 3600, 4, 14, () => -70).values[0]
  assert.equal(deep(-122.6, 37.7), -4)
  assert.equal(deep(-115.8, 33.3), -70)
})

test('the three height maps never disagree when one of them is missing', () => {
  const [close, wide, whole, made] = [1, 2, 3, 4].map((height) => () => height)
  const heights = (...given: [typeof close | null, typeof close | null, typeof close | null]) => {
    const { wild, nearby, distant, surveyed } = agreed(...given, made)
    return [wild(), nearby(), distant(), surveyed]
  }
  assert.deepEqual(heights(close, wide, whole), [1, 2, 3, true])
  assert.deepEqual(heights(null, wide, whole), [2, 2, 3, true])
  assert.deepEqual(heights(null, null, whole), [3, 3, 3, true])
  assert.deepEqual(heights(close, wide, null), [4, 4, 0, false])
})
