import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bestStreet, fills, seen, streets, type Wall } from './view.ts'

type Spot = [number, number]
const cross = [{ points: [[-100, 0], [100, 0]] as Spot[] }, { points: [[0, -100], [0, 100]] as Spot[] }]
const near = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.01

test('a crossing has four ways to face and a road end has one', () => {
  assert.equal(streets(cross, [0, 0]).length, 4)
  assert.equal(streets([cross[0]], [100, 0]).length, 1)
  assert.equal(streets(cross, [50, 50]).length, 0)
})

test('the start faces the street with the photos', () => {
  const east: Wall[] = [[[15, -8], [45, -8]]]
  assert.ok(near(bestStreet(0, streets(cross, [0, 0]), east, [0, 0]), -Math.PI / 2))
  assert.equal(bestStreet(0, streets(cross, [0, 0]), [], [0, 0]), 0)
})

test('a wall behind the player or behind a building does not count', () => {
  const wall: Wall = [[-10, -30], [10, -30]]
  assert.ok(fills([wall], [0, 0], 0) > 0.6)
  assert.equal(fills([wall], [0, 0], Math.PI), 0)
  assert.equal(seen([wall], [0, 0], () => false).length, 1)
  assert.equal(seen([wall], [0, 0], (_, z) => z < -10 && z > -20).length, 0)
})
