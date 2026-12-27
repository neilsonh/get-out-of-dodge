import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Point } from './town.ts'
import { exits, gasIn, Roads, rough, SEARCH, STAY, warmed } from './trip.ts'

test('parked cars hold anything from an empty tank to most of one', () => {
  const tanks = Array.from({ length: 200 }, (_, i) => gasIn(i / 200))
  assert.ok(tanks.filter((gas) => gas === 0).length > 10)
  assert.ok(tanks.every((gas) => gas === 0 || (gas >= 4 && gas <= 90)))
  assert.ok(tanks.filter((gas) => gas > 40).length < tanks.length / 2)
})

test('leaving early makes the next town harder, staying clears it', () => {
  assert.deepEqual([warmed(0, 0), warmed(1, STAY - 1), warmed(3, STAY), warmed(5, 0)], [1, 2, 0, 5])
})

test('a car can only start where the road reaches the edge', () => {
  const wall = (x: number) => Math.abs(x - 10) < 1
  const roads = new Roads(100, wall, [[-45, 0]])
  assert.ok(roads.leads([0, 20]))
  assert.ok(!roads.leads([30, 0]))
  assert.ok(!roads.leads([8.6, 0]))
})

test('exits sit where roads meet the edge', () => {
  assert.deepEqual(exits([{ points: [[0, 0], [50, 0]] }, { points: [[0, 0], [0, 20]] }], 100).length, 1)
})

test('a search area always holds the store but never sits right on it', () => {
  for (let i = 0; i < 40; i++) {
    const [x, z] = rough([300, -200], 1600, () => (i * 0.137) % 1)
    const off = Math.hypot(x - 300, z + 200)
    assert.ok(off < SEARCH && off > SEARCH * 0.3)
  }
})
