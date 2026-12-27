import assert from 'node:assert/strict'
import { test } from 'node:test'
import { overlaps, uncrowded } from './crowd.ts'
import { crosses } from './inside.ts'
import { busiest } from './gates.ts'
import { spaced } from './porch.ts'
import { airy, drivable, pillars } from './roofs.ts'
import { stumps } from './stumps.ts'
import type { Trade } from './goods.ts'
import type { Point, Road } from './town.ts'

const square = (x: number, z: number, wide: number): Point[] => [[x, z], [x + wide, z], [x + wide, z + wide], [x, z + wide]]
const spot = (x: number, z: number, angle = 0) => ({ x, z, angle })
const shop = (trade: Trade, along = 5, long = 20) => ({ shop: { trade, door: [along, 1] as Point, out: [0, 1] as Point }, along, long })

test('neighboring stalls fit but two cars never share a spot', () => {
  assert.equal(uncrowded([spot(0, 0), spot(2.75, 0), spot(0.5, 1)], []).length, 2)
})

test('no car is parked in a wall', () => {
  assert.deepEqual(uncrowded([spot(0, 0), spot(20, 0)], [square(0.5, -5, 10)]), [spot(20, 0)])
})

test('turned cars overlap only when they touch', () => {
  const box = (x: number, z: number, angle: number) => ({ x, z, angle, long: 4.7, half: 0.95 })
  assert.ok(overlaps(box(0, 0, 0), box(2, 0, Math.PI / 2)))
  assert.ok(!overlaps(box(0, 0, 0), box(3.5, 0, Math.PI / 2)))
})

test('shops at one door spread along the wall', () => {
  const doors = spaced([shop('meals'), shop('guns'), shop('coffee')], () => true)
  assert.equal(doors.length, 3)
  assert.equal(doors[0].trade, 'guns')
  assert.deepEqual(doors[0].door, [5, 1])
  for (const one of doors) for (const other of doors) if (one !== other) assert.ok(Math.hypot(one.door[0] - other.door[0], one.door[1] - other.door[1]) > 2.5)
})

test('spread doors stay on their wall, and a short wall keeps the best shop', () => {
  assert.ok(spaced(Array.from({ length: 12 }, () => shop('meals')), () => true).every(({ door }) => door[0] > 0 && door[0] < 20))
  assert.deepEqual(spaced([shop('bar', 1, 2), shop('guns', 1, 2)], () => true).map(({ trade }) => trade), ['guns'])
})

test('an open roof stands on posts under its edge', () => {
  const posts = pillars({ points: square(0, 0, 12) }, [])
  assert.ok(posts.length >= 4)
  for (const [x, z] of posts) assert.ok(x > 0 && x < 12 && z > 0 && z < 12)
  assert.ok(pillars({ points: square(0, 0, 12) }, [{ points: square(-1, -1, 5) }]).length < posts.length)
})

test('only low open roofs count as open', () => {
  assert.deepEqual([airy({ use: 'roof', height: 5 }), airy({ use: 'roof', height: 30 }), airy({ use: 'house', height: 5 }), airy({ height: 5 })], [true, false, false, false])
})

test('a step across a wall is noticed and one along it is not', () => {
  assert.ok(crosses([0, 0], [0, 2], [-1, 1], [1, 1]))
  assert.ok(!crosses([0, 0], [2, 0], [-1, 1], [1, 1]))
  assert.ok(!crosses([0, 0], [0, 2], [1, 1], [3, 1]))
})

test('rails are not streets', () => {
  assert.deepEqual([drivable({ kind: 'tram', width: 5 }), drivable({ kind: 'residential', width: 7 }), drivable({ kind: 'footway', width: 2 })], [false, true, false])
})

test('a trunk blocks the way unless a car is parked over it', () => {
  const tree = [[0, 0, 10, 3, 0]] as [number, number, number, number, number][]
  assert.equal(stumps(tree, new Map(), [], [], []).length, 1)
  assert.equal(stumps(tree, new Map(), [], [], [{ x: 0.5, z: 0, angle: 0, long: 4.7, half: 0.95 }]).length, 0)
})

test('a quiet start moves to the shops and a busy one stays', () => {
  const road = { points: [[0, 0], [200, 0]], name: null, kind: 'primary', width: 11 } as Road
  const start = { road, x: 0, z: 0, distance: 0, dx: 200, dz: 0 }
  const doors = Array.from({ length: 5 }, (_, i): Point => [150 + i * 3, 8])
  assert.ok(busiest(start, [road], doors, () => true).x > 90)
  assert.equal(busiest(start, [road], doors.map(([x, z]): Point => [x - 150, z]), () => true), start)
})
