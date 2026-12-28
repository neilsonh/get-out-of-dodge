import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tally, within, type Listing } from './wares.ts'

const spot = { lon: -111, lat: 45 }
const store = (what: string, name = 'Store', up = 0): Listing => ({ name, kind: what, what, lon: spot.lon, lat: spot.lat + up })
const counts = (listings: Listing[]) => Object.fromEntries(tally(within(spot, listings)).map(({ label, count }) => [label, count]))

test('a place shows what it has and what it lacks', () => {
  const found = counts([{ ...store('pizza_restaurant'), kind: 'restaurant' }, store('gas_station'), store('gun_store', 'Far Guns', 0.02), store('dentist')])
  assert.deepEqual(found, { Food: 1, Guns: 0, Outdoors: 0, Barricades: 0, Pharmacy: 0, Clothes: 0, 'Pawn shop': 0, 'Gas station': 1, 'Big store': 0 })
})

test('a big store counts for everything it sells', () => {
  const found = counts([store('department_store', 'Target')])
  assert.deepEqual([found.Food, found.Guns, found.Barricades, found.Clothes, found['Big store'], found.Pharmacy], [1, 1, 1, 1, 1, 0])
})
