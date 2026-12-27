import assert from 'node:assert/strict'
import { test } from 'node:test'
import { onward, pavement, raised, strolls } from './strolls.ts'
import type { Point, Road } from './town.ts'

const road = (points: Point[], width = 10): Road => ({ points, name: 'Main', kind: 'residential', width })
const cross = [road([[-100, 0], [0, 0], [100, 0]]), road([[0, -100], [0, 0], [0, 100]])]

test('people walk beside the street, not in it', () => {
  const stops = strolls(cross, 300, () => false, () => true)
  assert.ok(stops.length > 200)
  for (const { x, z } of stops) assert.ok(Math.abs(x) > 5 && Math.abs(z) > 5)
})

test('every corner connects so a walk can reach the whole crossing', () => {
  const stops = strolls(cross, 300, () => false, () => true)
  const seen = new Set([0])
  const queue = [0]
  while (queue.length) for (const next of stops[queue.pop()!].next) if (!seen.has(next)) (seen.add(next), queue.push(next))
  assert.equal(seen.size, stops.length)
})

test('no walk goes through a wall', () => {
  const wall = (x: number, z: number) => z > 5 && z < 12 && x > 40 && x < 50
  const stops = strolls(cross, 300, wall, () => true)
  for (const { x, z, next } of stops) for (const i of next) for (let t = 0; t <= 1; t += 0.05) assert.ok(!wall(x + (stops[i].x - x) * t, z + (stops[i].z - z) * t))
})

test('pavement covers its triangles and nothing else', () => {
  const paved = pavement([{ points: [0, 0, 10, 0, 0, 10], corners: [0, 1, 2] }], 100)
  assert.ok(paved(2, 2) && !paved(9, 9) && !paved(-3, 2))
})

test('someone scared runs away from the trouble', () => {
  const stops = [{ x: 0, z: 0, next: [1, 2] }, { x: 5, z: 0, next: [0] }, { x: -5, z: 0, next: [0] }]
  assert.equal(onward(stops, 0, 2, 0, [10, 0]), 2)
  assert.equal(onward(stops, 0, 2, 0), 1)
})

test('someone at a dead end still finds the way out', () => {
  const stops = [{ x: 10, z: 0, next: [1] }, { x: 8, z: 3, next: [0, 2] }, { x: 9, z: 9, next: [1, 3] }, { x: 40, z: 9, next: [2] }]
  assert.equal(onward(stops, 0, 1, 0, [0, 0]), 1)
})

test('feet stand higher on the sidewalk than beside it', () => {
  const high = raised([{ points: [0, 0, 10, 0, 10, 10, 0, 10], corners: [0, 1, 2, 0, 2, 3] }], 40)
  assert.equal(high(5, 5), 1)
  assert.equal(high(-5, 5), 0)
  assert.ok(high(0, 5) > 0.2 && high(0, 5) < 0.8)
})
