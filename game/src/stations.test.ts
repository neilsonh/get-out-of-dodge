import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pumpSpots } from './stations.ts'

const station = (x: number, z: number) => ({ at: [x, z] as [number, number], name: 'Shell', kind: 'gas_station', what: 'gas_station' })

test('a pump stands clear of the building, on the side facing the road', () => {
  const [[x, z]] = pumpSpots([station(0, 0)], (px, pz) => Math.abs(px) > 6 || Math.abs(pz) > 6, (px) => Math.abs(30 - px))
  assert.ok(x > 8 && Math.abs(z) < 12)
})

test('one station listed twice gets one pump, and other stores get none', () => {
  assert.equal(pumpSpots([station(0, 0), station(10, 0), { ...station(200, 0), kind: 'cafe', what: 'cafe' }], () => true, () => 0).length, 1)
})

test('a station with no open ground gets no pump', () => {
  assert.equal(pumpSpots([station(0, 0)], () => false, () => 0).length, 0)
})
