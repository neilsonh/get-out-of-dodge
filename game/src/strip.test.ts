import assert from 'node:assert/strict'
import { test } from 'node:test'
import { patch, reachOver, Shelves, skyline } from './strip.ts'

const view = { crown: null, length: 10, bottom: 100, tall: 6 }

test('a wall without a measured roofline has a flat top', () => {
  assert.deepEqual(skyline(view), [[0, 106], [10, 106]])
})

test('a measured roofline reaches both ends and stays inside the picture', () => {
  assert.deepEqual(skyline({ ...view, crown: [[2, 104], [5, 109], [9, 99]] }), [[0, 104], [2, 104], [5, 106], [9, 100], [10, 100]])
})

test('a picture reaches as high as its photo did at that part of the wall', () => {
  const photo = { span: [2, 10] as [number, number], reach: [60, 40, 20, 15] }
  assert.equal(reachOver(photo, 2, 3), 60)
  assert.equal(reachOver(photo, 8.5, 9.5), 15)
  assert.equal(reachOver(photo, 5, 7), 40)
  assert.equal(reachOver(photo, 0, 12), 60)
  assert.equal(reachOver({ span: [2, 10] }, 2, 3), Infinity)
})

test('the picture follows the roofline and faces away from the building', () => {
  const { places, spots, facing, order } = patch([[0, 104], [10, 106]], view, [[0, 0], [0, 10]], 0.5)
  assert.deepEqual(facing.slice(0, 3), [-1, 0, 0])
  assert.deepEqual(places.slice(0, 6), [-0.5, 100, 0, -0.5, 104, 0])
  assert.deepEqual(places.slice(6), [-0.5, 100, 10, -0.5, 106, 10])
  assert.deepEqual(spots.map((spot) => Math.round(spot * 100) / 100), [0, 0, 0, 0.67, 1, 0, 1, 1])
  assert.equal(order.length, 6)
})

test('pictures share a sheet without covering each other', () => {
  const shelves = new Shelves(100, 60)
  const placed: [number, number, number, number][] = []
  for (let i = 0; i < 40; i++) {
    const [wide, tall] = [8 + ((i * 7) % 25), 4 + ((i * 5) % 14)]
    const spot = shelves.place(wide, tall)
    if (!spot) continue
    const [x, y] = spot
    assert.ok(x + wide <= 100 && y + tall <= 60)
    for (const [left, low, broad, high] of placed) assert.ok(x >= left + broad || left >= x + wide || y >= low + high || low >= y + tall)
    placed.push([x, y, wide, tall])
  }
  assert.ok(placed.length > 15)
  assert.equal(shelves.place(101, 1), null)
})
