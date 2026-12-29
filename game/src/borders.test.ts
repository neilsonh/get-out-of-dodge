import assert from 'node:assert/strict'
import { test } from 'node:test'
import { borderTown, CROSSINGS, isOpen, left, nearest, stageOf, startOf, toward } from './borders.ts'
import { milesApart, readRequest } from './places.ts'
import { chaseFor, pressure, CLOSED, covered, NEAR, NEEDED, ready, townsFor } from './run.ts'

const STARTS = {
  nogales: { lon: -110.94, lat: 31.34 },
  'san diego': { lon: -117.16, lat: 32.72 },
  'el paso': { lon: -106.49, lat: 31.76 },
  bellingham: { lon: -122.48, lat: 48.75 },
  'fort kent': { lon: -68.59, lat: 47.25 },
  miami: { lon: -80.2, lat: 25.78 },
  wichita: { lon: -97.34, lat: 37.69 },
  sonora: { lon: -120.38, lat: 37.985 },
  'new york': { lon: -73.98, lat: 40.75 },
}
const AWAY = { anchorage: { lon: -149.9, lat: 61.2 }, honolulu: { lon: -157.86, lat: 21.31 } }

test('no start is close to an open crossing, and every start has some in both countries', () => {
  for (const start of Object.values(STARTS)) {
    const ways = CROSSINGS.filter((crossing) => isOpen(start, crossing))
    assert.ok(left(start, start) > CLOSED)
    assert.deepEqual([...new Set(ways.map(({ country }) => country))].sort(), ['canada', 'mexico'])
    assert.ok(townsFor(left(start, start)) >= 5)
  }
})

test('a start beside one border still has to travel', () => {
  const near = CROSSINGS.find(({ name }) => name === 'Nogales')!
  assert.ok(milesApart(STARTS.nogales, near) < 1 && !isOpen(STARTS.nogales, near))
  assert.equal(borderTown(STARTS.nogales, near), null)
})

test('the closed circle stays put while the run moves', () => {
  const [start, end] = [STARTS.sonora, CROSSINGS.find(({ name }) => name === 'El Paso')!]
  assert.ok(isOpen(start, end))
  assert.equal(borderTown(start, end), end)
  assert.equal(nearest(start, end).crossing, end)
  assert.equal(borderTown(end, end), null)
})

test('the stage climbs from the first town to the border, and never from driving away', () => {
  for (const start of Object.values(STARTS)) {
    const { crossing } = nearest(start, start)
    const between = { lon: (start.lon + crossing.lon) / 2, lat: (start.lat + crossing.lat) / 2 }
    assert.deepEqual([stageOf(start, start), stageOf(start, crossing)], [1, 5])
    assert.ok(stageOf(start, between) > 2 && stageOf(start, between) < 5)
  }
  assert.equal(stageOf(STARTS.sonora, { lon: -122.41, lat: 37.8 }), 1)
})

test('a spot nearer an open crossing is on the way', () => {
  const [barstow, coast] = [{ lon: -117.02, lat: 34.9 }, { lon: -122.41, lat: 37.8 }]
  assert.ok(toward(STARTS.sonora, STARTS.sonora, barstow))
  assert.ok(!toward(STARTS.sonora, STARTS.sonora, coast))
})

test('every crossing can be landed on', () => {
  for (const { name, lon, lat } of CROSSINGS) assert.ok(readRequest({ label: name, lon, lat }), name)
})

test('places that cannot be picked still get an answer', () => {
  for (const spot of Object.values(AWAY)) {
    assert.equal(readRequest({ label: 'x', ...spot }), null)
    assert.ok(Number.isFinite(left(spot, spot)))
  }
})

test('the first town is kept, and a run saved without one starts where it is', () => {
  const [a, b] = [{ label: 'A', lon: -100, lat: 40 }, { label: 'B', lon: -101, lat: 40 }]
  assert.deepEqual([startOf({ start: a, from: b }), startOf({ from: b }), startOf(null, a), startOf({ from: null })], [a, b, a, null])
})

test('crossing takes a finished round beside the crossing', () => {
  assert.deepEqual([ready(NEEDED, NEAR), ready(NEEDED - 1, 0), ready(NEEDED, NEAR + 1)], [true, false, false])
})

test('progress never leaves the bar', () => {
  assert.deepEqual([covered(600, 600), covered(300, 600), covered(0, 600), covered(900, 600), covered(0, 0)], [0, 0.5, 1, 0, 0])
})

test('the chase grows with the stage and the rounds played in the town left', () => {
  const [easy, later, worst] = [pressure(1, 1), pressure(3, 4), pressure(5, 12)].map(chaseFor)
  for (const [a, b] of [[easy, later], [later, worst]]) assert.ok(a.hits <= b.hits && a.hurt < b.hurt && a.rest > b.rest && a.after > b.after)
  assert.deepEqual(chaseFor(99), worst)
})
