import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apart, nameTown, nearestTown, outline, progress, readRequest } from './places.ts'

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
  assert.equal(progress([], 0).share, 0)
  assert.ok(progress([], 900).share < 15 / 104)
  assert.ok(progress(['pull elevation', 'pull building'], 40).share > progress([], 900).share)
  assert.equal(progress(['pull elevation', 'pull building', 'scan', 'pull segment', 'pull place'], 60).label, 'Aerial photo')
})

test('a spot is named for the town it is in, not a tiny place next door', () => {
  const towns = [{ name: 'Bozeman', kind: 'city', lon: -111.037, lat: 45.679 }, { name: 'Hillside', kind: 'hamlet', lon: -111.02, lat: 45.67 }]
  assert.equal(nearestTown({ lon: -111.02, lat: 45.671 }, towns), 'Bozeman')
  assert.equal(nearestTown({ lon: -105, lat: 40 }, towns), '40.000, -105.000')
})
