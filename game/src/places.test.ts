import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apart, circle, drive, milesApart, nameTown, nearestTown, outline, progress, readRequest, STEPS } from './places.ts'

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

function walk(took: (step: string, usual: number) => number, failing: string[] = []) {
  const ends: Record<string, number> = {}
  for (const [step, [usual, , ...after]] of Object.entries(STEPS)) ends[step] = Math.max(0, ...after.map((need) => ends[need])) + (failing.includes(step) ? 0.1 : took(step, usual))
  const total = Math.max(...Object.values(ends))
  const at = (seconds: number) => progress(Object.fromEntries(Object.entries(ends).filter(([, end]) => end <= seconds)), seconds)
  return Array.from({ length: Math.floor(total * 2) }, (_, i) => at(i / 2).share)
}

const longest = (shares: number[]) => {
  let [run, most] = [0, 0]
  shares.forEach((share, i) => (most = Math.max(most, (run = Math.round(share * 100) === Math.round(shares[i - 1] * 100) ? run + 0.5 : 0))))
  return most
}

test('progress always moves forward and never finishes early', () => {
  const runs = [
    walk((_, usual) => usual),
    walk((_, usual) => usual / 4),
    walk((step, usual) => (step === 'pull aerial' ? 150 : usual)),
    walk((step, usual) => (step === 'photos' ? 2 : step === 'sweep' ? 0.1 : usual / 2)),
    walk((_, usual) => usual, ['pull far', 'features', 'sweep', 'landmarks']),
  ]
  for (const shares of runs) {
    assert.equal(shares[0], 0)
    for (let i = 1; i < shares.length; i++) assert.ok(shares[i] > shares[i - 1])
    assert.ok(shares.at(-1)! < 1 && shares.at(-1)! > 0.75)
    assert.ok(longest(shares) < 8)
  }
  assert.ok(progress({}, 900).share < 0.95)
})

test('the step shown is the one the rest is waiting for', () => {
  const pulls = Object.fromEntries(Object.keys(STEPS).filter((step) => step.startsWith('pull ') && step !== 'pull far').map((step) => [step, 4]))
  assert.equal(progress({}, 1).label, 'Aerial photo')
  assert.equal(progress(pulls, 5).label, '3D scan')
  assert.equal(progress(Object.fromEntries(Object.keys(STEPS).map((step) => [step, 50])), 50).label, 'Ready')
})

test('the storefronts are counted, and the bar goes by the count', () => {
  const done = Object.fromEntries(Object.keys(STEPS).filter((step) => !['sweep', 'distant'].includes(step)).map((step) => [step, 100]))
  assert.equal(progress(done, 130).label, 'Storefronts')
  assert.equal(progress(done, 130, [0, 58]).label, 'Storefronts 0 of 58')
  assert.equal(progress(done, 130, [34, 58]).label, 'Storefronts 34 of 58')
  assert.ok(progress(done, 130, [5, 58]).share < progress(done, 130, [50, 58]).share)
})

test('a place with few street photos is expected to be ready sooner', () => {
  const pulled = { 'pull elevation': 2, 'pull building': 2 }
  assert.ok(progress({ ...pulled, photos: 7 }, 10).share > progress(pulled, 10).share)
  assert.equal(progress({ ...pulled, photos: 40 }, 45).share, progress({ ...pulled, photos: 44 }, 45).share)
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
