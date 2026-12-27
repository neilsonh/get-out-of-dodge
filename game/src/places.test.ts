import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apart, circle, drive, milesApart, nameTown, nearestTown, outline, progress, readRequest } from './places.ts'

test('a town name is safe to use as a folder', () => {
  assert.equal(nameTown({ label: 'Coeur d’Alene', lon: -116.7805, lat: 47.6777 }), 'coeur-d-alene-47678-116781')
  assert.match(nameTown({ label: '../../etc', lon: -110, lat: 45 }), /^[a-z0-9-]+$/)
  assert.match(nameTown({ label: '???', lon: -110, lat: 45 }), /^place-/)
})

test('only spots in the country can be built', () => {
  assert.equal(readRequest({ label: 'Paris', lon: 2.35, lat: 48.85 }), null)
  assert.equal(readRequest({ label: 'Bozeman', lon: '-111', lat: 45.6 }), null)
  assert.equal(readRequest(null), null)
  assert.deepEqual(readRequest({ label: ' Bozeman ', lon: -111.0370061, lat: 45.6793 }), { label: 'Bozeman', lon: -111.03701, lat: 45.6793 })
})

test('the outline is as wide as the town', () => {
  const [a, b, c] = outline(-111, 45.7, 1600)
  assert.ok(Math.abs(apart({ lon: a[0], lat: a[1] }, { lon: b[0], lat: b[1] }) - 1600) < 2)
  assert.ok(Math.abs(apart({ lon: b[0], lat: b[1] }, { lon: c[0], lat: c[1] }) - 1600) < 2)
})

test('progress only moves forward and never finishes early', () => {
  assert.equal(progress({}, 0).share, 0)
  assert.ok(progress({}, 900).share < 0.05)
  assert.ok(progress({ 'pull elevation': 10, 'pull building': 16 }, 40).share > progress({}, 900).share)
  assert.equal(progress({ 'pull elevation': 10, 'pull building': 16, scan: 48, 'pull segment': 49, 'pull place': 50 }, 60).label, 'Aerial photo')
})

test('a slow step does not make the next one look nearly finished', () => {
  const started = progress({ 'pull elevation': 200, 'pull building': 300 }, 301)
  assert.ok(started.share < 0.1)
  assert.ok(progress({ 'pull elevation': 200, 'pull building': 300 }, 340).share > started.share)
})

test('a spot is named for the town it is in, not a tiny place next door', () => {
  const towns = [{ name: 'Bozeman', kind: 'city', lon: -111.037, lat: 45.679 }, { name: 'Hillside', kind: 'hamlet', lon: -111.02, lat: 45.67 }]
  assert.equal(nearestTown({ lon: -111.02, lat: 45.671 }, towns), 'Bozeman')
  assert.equal(nearestTown({ lon: -111.02, lat: 45.671 }, towns.slice(1)), 'Hillside')
  assert.equal(nearestTown({ lon: -105, lat: 40 }, towns), '40.000, -105.000')
})

test('gas decides how far you can go, and you have to leave', () => {
  const from = { lon: -120.38, lat: 37.98 }
  const near = { lon: -120.38, lat: 38.7 }
  assert.deepEqual(drive({ gas: 50, from, leaving: true }, near), { miles: 50, open: true })
  assert.equal(drive({ gas: 49, from, leaving: true }, near).open, false)
  assert.equal(drive({ gas: 50, from, leaving: true }, { ...from, lat: from.lat + 0.004 }).open, false)
  assert.deepEqual(drive({ gas: 50, from, leaving: true }, from), { miles: 0, open: true })
  assert.equal(drive({ gas: 0, from, leaving: false }, from).open, true)
  for (const [lon, lat] of circle(from, 100)) assert.ok(Math.abs(milesApart(from, { lon, lat }) - 100) < 2)
})
