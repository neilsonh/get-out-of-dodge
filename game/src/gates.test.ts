import assert from 'node:assert/strict'
import { test } from 'node:test'
import { armLength, AWAY, entrances, postSpots, standOff } from './gates.ts'
import { gateSpots } from './stations.ts'

type Point = [number, number]
const road = (kind: string, width: number, points: Point[]) => ({ kind, width, points, name: null })
const base = { at: [0, 0] as Point, name: 'Fort Example', kind: null, what: 'military_base' }

test('a gate moves from the middle of the base to the edge of a road', () => {
  const [{ spot }] = gateSpots([base], (x) => Math.abs(40 - x) > 4, (x) => Math.abs(40 - x))
  assert.ok(Math.abs(40 - spot[0]) < 9)
})

test('a base with no road in range still gets a gate', () => {
  assert.equal(gateSpots([base], () => true, () => Infinity).length, 1)
})

test('only quiet roads are gated, never rails or highways', () => {
  const kinds = ['service', 'residential', 'standard_gauge', 'primary', 'motorway', 'footway']
  assert.deepEqual(entrances(kinds.map((kind) => road(kind, 5, []))).map(({ kind }) => kind), ['service', 'residential'])
})

test('the arm spans a narrow road, half of a wide one, and is left out when the road is far', () => {
  assert.equal(armLength(6, 5), 7)
  assert.equal(armLength(8, 9), 6.5)
  assert.equal(armLength(30, 5), 0)
})

test('landing beside a gate moves back along the roads', () => {
  const street = road('residential', 7, [[-300, 0], [300, 0]])
  const start = { road: street, x: 20, z: 0, distance: 0, dx: 1, dz: 0 }
  const moved = standOff(start, [[0, 5]], [street], () => true)
  assert.ok(moved.x > 0 && Math.hypot(moved.x, moved.z - 5) >= AWAY && moved.x < AWAY + 6)
  assert.equal(standOff(start, [], [street], () => true), start)
  assert.equal(standOff(start, [[0, 5]], [street], () => false), start)
})

test('three guards stand apart on open ground and leave the door clear', () => {
  const spots = postSpots([0, 0], [0, 1], (x) => x > -4)
  assert.equal(spots.length, 3)
  for (const [x, z] of spots) assert.ok(x > -4 && Math.hypot(x, z) > 3)
  assert.equal(postSpots([0, 0], [0, 1], () => false).length, 0)
})
