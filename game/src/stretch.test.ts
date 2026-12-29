import assert from 'node:assert/strict'
import { test } from 'node:test'
import { laneMarks } from './lanes.ts'
import { laneCenters, measure, network } from './routes.ts'
import { bare, candidates, flat, smooth, SPAN, spotsIn, stretch, Track, written, type Line } from './stretch.ts'
import type { Point, Road } from './town'

const line = (points: Point[], more: Partial<Line> = {}): Line => ({ points, kind: 'motorway', oneway: true, ramp: false, bridge: false, ...more })
const north = (x: number, from: number, to: number): Point[] => Array.from({ length: 9 }, (_, i): Point => [x, from + ((to - from) * i) / 8])

test('two places survive being written in an address', () => {
  assert.deepEqual(spotsIn(written({ lon: -110.56, lat: 45.66 }, { lon: -111.04, lat: 45.68 })), [{ lon: -110.56, lat: 45.66 }, { lon: -111.04, lat: 45.68 }])
  for (const text of [null, '', '1,2', 'a,b;c,d', '1,2;3']) assert.equal(spotsIn(text), null)
})

test('meters and map places turn into each other', () => {
  const { place, back } = flat({ lon: -110, lat: 45 })
  const [x, z] = place([-110.01, 45.01])
  assert.ok(x < -780 && x > -795 && z < -1110 && z > -1116)
  const spot = back([x, z])
  assert.ok(Math.abs(spot.lon + 110.01) < 1e-9 && Math.abs(spot.lat - 45.01) < 1e-9)
})

test('a road cut at tile edges is joined, followed the way of travel, with its other side', () => {
  const lines = [line(north(0, 1900, 200)), line(north(0, 230, -1900)), line(north(-30, -1900, 1900)), line(north(300, 1900, -1900), { kind: 'minor' })]
  const found = stretch(lines, Math.PI)!
  assert.ok(found.points[0][1] > 1500 && found.points.at(-1)![1] < -1500)
  assert.ok(found.points.every(([x]) => Math.abs(x) < 0.01))
  assert.ok(found.other!.every(([x]) => Math.abs(x + 30) < 0.01))
  assert.ok(found.other![0][1] < 0)
  assert.ok(found.from >= 200 && found.to <= found.marks.at(-1)! - 400 && found.to - found.from > 1500)
})

test('a road that stops short or runs across is not used', () => {
  assert.equal(stretch([line(north(0, 400, -400))], Math.PI), null)
  assert.equal(stretch([line(north(0, -1900, 1900))], Math.PI), null)
})

test('big roads heading the right way come first', () => {
  const across = line([[-6000, 2000], [6000, 2000]])
  const small = line(north(500, -6000, 6000), { kind: 'secondary' })
  const right = line(north(4000, 6000, -6000))
  assert.ok(Math.abs(candidates([across, small, right], Math.PI)[0][0] - 4000) < 1)
})

test('with no map there is still a road that fits', () => {
  for (const heading of [0, 0.8, 2, -2.5]) {
    const { points, from, to } = bare(heading)
    assert.ok(points.every(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < SPAN / 2))
    assert.ok(to - from > 1500)
  }
})

test('smoothing keeps the ends and rounds corners', () => {
  const round = smooth([[0, 0], [0, 200], [200, 200]])
  assert.deepEqual(round[0], [0, 0])
  assert.deepEqual(round.at(-1), [200, 200])
  assert.ok(round.every(([x, z]) => Math.hypot(x, z - 200) > 3))
})

test('a spot beside the road knows how far along and to which side it is', () => {
  const track = new Track([[0, 0], [0, 100], [0, 200]], 50)
  const right = track.near(-12, 130)!
  assert.ok(Math.abs(right.far - 130) < 1e-6 && Math.abs(right.off - 12) < 1e-6)
  assert.ok(track.near(12, 130)!.off < 0)
  assert.equal(track.near(80, 100), null)
})

test('highway lanes sit between the painted lines and lead on', () => {
  const road: Road = { points: north(0, 1500, -1500), name: 'I 1', kind: 'trunk', width: 11.4, oneway: true, highway: { pace: 31, shoulders: [1.2, 2.8] } }
  const marks = laneMarks(road, false)
  assert.deepEqual(marks.map(({ yellow, dashed }) => [yellow, dashed]), [[true, false], [false, true], [false, false]])
  const lanes = laneCenters(road, false)
  assert.equal(lanes.length, 2)
  assert.ok(lanes[0] > marks[0].at && lanes[0] < marks[1].at && lanes[1] > marks[1].at && lanes[1] < marks[2].at)
  const { ways } = network([road], null, SPAN)
  assert.equal(ways.length, 2)
  assert.ok(ways.every(({ exit, pace }) => exit && pace === 31))
  assert.equal(laneCenters({ ...road, width: 11, oneway: false, highway: { pace: 26, shoulders: [1.8, 1.8] } }, false).length, 1)
  assert.ok(measure(ways[0].points).at(-1)! > 2990)
})
