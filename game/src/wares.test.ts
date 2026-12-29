import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KITCHENS } from './run.ts'
import { tally, within, type Listing } from './wares.ts'

const spot = { lon: -111, lat: 45 }
const store = (what: string, name = 'Store', up = 0): Listing => ({ name, kind: what, what, lon: spot.lon, lat: spot.lat + up })
const counts = (listings: Listing[]) => Object.fromEntries(tally(within(spot, listings)).map(({ label, count }) => [label, count]))

test('a place shows what it has and what it lacks', () => {
  const found = counts([{ ...store('pizza_restaurant'), kind: 'restaurant' }, store('gas_station'), store('gun_store', 'Far Guns', 0.02), store('dentist')])
  assert.deepEqual(found, { Guns: 0, Food: 1, Clothes: 0, Barricades: 0, Medicine: 0, Gas: 1 })
})

test('a big store counts for everything it sells', () => {
  const found = counts([store('department_store', 'Target')])
  assert.deepEqual([found.Food, found.Guns, found.Barricades, found.Clothes, found.Medicine], [1, 1, 1, 1, 0])
})

test('a pawn shop, a gun store and an army surplus each count once, and look the same', () => {
  const each = [store('pawn_shop'), store('gun_store'), store('military_surplus_store')].map((one) => counts([one]))
  assert.deepEqual(each, Array(3).fill({ Guns: 1, Food: 0, Clothes: 0, Barricades: 0, Medicine: 0, Gas: 0 }))
})

test('food only counts the places that will be open', () => {
  assert.equal(counts(Array.from({ length: 40 }, (_, i) => ({ ...store('pizza_restaurant', `Pizza ${i}`), kind: 'restaurant' }))).Food, KITCHENS)
})
