import assert from 'node:assert/strict'
import { test } from 'node:test'
import { merge, numbered, readAddresses, readPlaces } from './search.ts'

const feature = (properties: Record<string, unknown>) => ({ properties: { countrycode: 'US', state: 'California', ...properties }, geometry: { coordinates: [-120.38, 37.98] as [number, number] } })

test('towns come before streets, and other countries are left out', () => {
  const found = readPlaces([
    feature({ name: 'Via Sonrosa', city: 'Menifee', type: 'street' }),
    feature({ name: 'Sonora', county: 'Tuolumne', type: 'city', extent: [-120.4, 38, -120.36, 37.96] }),
    feature({ name: 'Sonora', countrycode: 'MX', type: 'city' }),
  ])
  assert.deepEqual(found.map(({ name, where, kind }) => [name, where, kind]), [['Sonora', 'Tuolumne, California', 'town'], ['Via Sonrosa', 'Menifee, California', 'street']])
  assert.deepEqual(found[0].box, [-120.4, 37.96, -120.36, 38])
})

test('a building with no name is shown by its address', () => {
  assert.equal(readPlaces([feature({ housenumber: '100', street: '800 South', city: 'Orem', type: 'house' })])[0].name, '100 800 South')
})

test('census addresses read like normal ones', () => {
  assert.deepEqual(readAddresses([{ matchedAddress: '100 S STATE ST, OREM, UT, 84058', coordinates: { x: -111.69, y: 40.29 } }]), [{ name: '100 S State St', where: 'Orem, UT', lon: -111.69, lat: 40.29, kind: 'spot' }])
})

test('only text that starts with a house number is an address', () => {
  assert.deepEqual(['100 s state st', 'sonora ca', '95370'].map(numbered), [true, false, false])
})

test('the same place is listed once and the list stays short', () => {
  const place = readPlaces([feature({ name: 'Wall Street', type: 'street' })])
  assert.equal(merge(place, place).length, 1)
  assert.equal(merge(Array.from({ length: 20 }, (_, i) => ({ ...place[0], name: `Street ${i}` }))).length, 6)
})
